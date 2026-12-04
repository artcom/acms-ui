import { describe, expect, it } from "vitest"
import { configureStore } from "@reduxjs/toolkit"
import * as reducer from "./reducers"
import { getMergeDialog, getNotice, selectCanApply, selectConflictRows } from "./selectors"

function createStore() {
  return configureStore({
    reducer,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware({ serializableCheck: false }),
  })
}

const loaded = {
  config: { contentPath: "content", templatesPath: "templates" },
  originalContent: { template: "root", title: "A" },
  changedContent: { template: "root", title: "A" },
  templates: { root: { fields: [{ id: "title", type: "string" }] } },
  contentFiles: { root: {} },
  version: "hash1",
}

const merged = {
  originalContent: { template: "root", title: "Theirs" },
  changedContent: { template: "root", title: "Mine" },
  templates: { root: { fields: [{ id: "title", type: "string" }] }, other: {} },
  contentFiles: { root: {}, other: {} },
  version: "hash2",
}

const conflicts = [
  { path: ["players", "alice", "name"], mine: "Mine", theirs: "Theirs" },
  { path: ["title"], mine: undefined, theirs: "T" },
]

function loadedStore() {
  const store = createStore()
  store.dispatch({ type: "UPDATE_DATA", payload: loaded })
  store.dispatch({ type: "UPDATE_PATH", payload: { path: ["players"] } })
  store.dispatch({ type: "SET_SEARCH", payload: { search: "x" } })
  store.dispatch({ type: "UPDATE_USER", payload: { user: "admin" } })
  return store
}

describe("MERGE_DATA", () => {
  it("sets content, version, templates and content files", () => {
    const store = loadedStore()

    store.dispatch({ type: "MERGE_DATA", payload: merged })

    const state = store.getState()
    expect(state.originalContent).toBe(merged.originalContent)
    expect(state.changedContent).toBe(merged.changedContent)
    expect(state.version).toBe("hash2")
    expect(state.templates).toBe(merged.templates)
    expect(state.contentFiles).toBe(merged.contentFiles)
  })

  it("leaves config, path, search, user and the saving flag alone", () => {
    const store = loadedStore()
    store.dispatch({ type: "START_SAVING" })
    const before = store.getState()

    store.dispatch({ type: "MERGE_DATA", payload: merged })

    const state = store.getState()
    expect(state.config).toBe(before.config)
    expect(state.path).toBe(before.path)
    expect(state.search).toBe("x")
    expect(state.user).toBe("admin")
    expect(state.isSaving).toBe(true)
  })
})

describe("mergeDialog", () => {
  it("is null initially", () => {
    expect(getMergeDialog(createStore().getState())).toBeNull()
  })

  it("opens the conflict dialog with all choices null", () => {
    const store = createStore()
    const pending = { head: "hash2", theirs: {}, changes: [] }

    store.dispatch({ type: "OPEN_CONFLICT_DIALOG", payload: { conflicts, pending } })

    expect(getMergeDialog(store.getState())).toEqual({
      type: "conflict",
      conflicts,
      choices: [null, null],
      pending,
    })
  })

  it("sets a choice by index", () => {
    const store = createStore()
    store.dispatch({ type: "OPEN_CONFLICT_DIALOG", payload: { conflicts, pending: {} } })

    store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 1, choice: "theirs" } })
    store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 0, choice: "mine" } })
    store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 0, choice: "theirs" } })

    expect(getMergeDialog(store.getState()).choices).toEqual(["theirs", "theirs"])
  })

  it("ignores an invalid index or choice", () => {
    const store = createStore()
    store.dispatch({ type: "OPEN_CONFLICT_DIALOG", payload: { conflicts, pending: {} } })
    const before = getMergeDialog(store.getState())

    store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 2, choice: "mine" } })
    store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: -1, choice: "mine" } })
    store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: "0", choice: "mine" } })
    store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 0, choice: "both" } })

    expect(getMergeDialog(store.getState())).toBe(before)
  })

  it("ignores a choice without a conflict dialog", () => {
    const store = createStore()

    store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 0, choice: "mine" } })

    expect(getMergeDialog(store.getState())).toBeNull()
  })

  it("opens the fallback dialog", () => {
    const store = createStore()
    const changes = [{ path: ["title"], before: "A", after: "B" }]

    store.dispatch({
      type: "OPEN_FALLBACK_DIALOG",
      payload: { changes, json: "{}", stored: false },
    })

    expect(getMergeDialog(store.getState())).toEqual({
      type: "fallback",
      changes,
      json: "{}",
      stored: false,
    })
  })

  it("closes", () => {
    const store = createStore()
    store.dispatch({ type: "OPEN_CONFLICT_DIALOG", payload: { conflicts, pending: {} } })

    store.dispatch({ type: "CLOSE_MERGE_DIALOG" })

    expect(getMergeDialog(store.getState())).toBeNull()
  })
})

describe("isSaving", () => {
  it.each(["OPEN_CONFLICT_DIALOG", "OPEN_FALLBACK_DIALOG"])("turns off on %s", (type) => {
    const store = createStore()
    store.dispatch({ type: "START_SAVING" })

    store.dispatch({ type, payload: { conflicts, pending: {}, changes: [], json: "{}" } })

    expect(store.getState().isSaving).toBe(false)
  })
})

describe("notice", () => {
  it("shows and survives UPDATE_DATA", () => {
    const store = createStore()

    store.dispatch({ type: "SHOW_NOTICE", payload: { message: "Merged" } })
    store.dispatch({ type: "UPDATE_DATA", payload: loaded })

    expect(getNotice(store.getState())).toBe("Merged")
  })

  it.each(["HIDE_NOTICE", "START_SAVING"])("clears on %s", (type) => {
    const store = createStore()
    store.dispatch({ type: "SHOW_NOTICE", payload: { message: "Merged" } })

    store.dispatch({ type })

    expect(getNotice(store.getState())).toBeNull()
  })
})

describe("conflict selectors", () => {
  it("return no rows and cannot apply without a conflict dialog", () => {
    const state = createStore().getState()

    expect(selectConflictRows(state)).toEqual([])
    expect(selectCanApply(state)).toBe(false)
  })

  it("return one row per conflict with its choice", () => {
    const store = createStore()
    store.dispatch({
      type: "OPEN_CONFLICT_DIALOG",
      payload: { conflicts, labels: [["Players", "Alice", "Full name"]], pending: {} },
    })
    store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 1, choice: "mine" } })

    expect(selectConflictRows(store.getState())).toEqual([
      {
        index: 0,
        path: ["players", "alice", "name"],
        labels: ["Players", "Alice", "Full name"],
        mine: "Mine",
        theirs: "Theirs",
        choice: null,
      },
      // no labels given: the ids in words
      {
        index: 1,
        path: ["title"],
        labels: ["Title"],
        mine: undefined,
        theirs: "T",
        choice: "mine",
      },
    ])
  })

  it("can apply only once every row has a choice", () => {
    const store = createStore()
    store.dispatch({ type: "OPEN_CONFLICT_DIALOG", payload: { conflicts, pending: {} } })
    expect(selectCanApply(store.getState())).toBe(false)

    store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 0, choice: "mine" } })
    expect(selectCanApply(store.getState())).toBe(false)

    store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 1, choice: "theirs" } })
    expect(selectCanApply(store.getState())).toBe(true)
  })

  it("cannot apply in the fallback dialog", () => {
    const store = createStore()
    store.dispatch({
      type: "OPEN_FALLBACK_DIALOG",
      payload: { changes: [], json: "{}", stored: true },
    })

    expect(selectCanApply(store.getState())).toBe(false)
  })
})
