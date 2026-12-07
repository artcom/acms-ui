import { beforeEach, describe, expect, it, vi } from "vitest"
import { configureStore } from "@reduxjs/toolkit"
import axios from "axios"
import omit from "lodash/omit"
import AcmsApi from "../apis/acmsApi"
import * as reducer from "../reducers"
import { setValue } from "./value"
import { MERGE_NOTICE, applyMerge, cancelMerge, loadData, saveData } from "./data"

vi.mock("axios", () => ({ default: { create: vi.fn() } }))

const BRANCH = "main"
const config = { templatesPath: "templates", contentPath: "content" }
const DEFAULT_COMMIT = {
  templates: { root: {} },
  content: { template: "root" },
  files: { root: {} },
}

/*
  Serves every commit by hash, `main` resolves to the head (`server.commit`). A commit without data
  serves DEFAULT_COMMIT. A successful PUT adds the next commit as head. `onPut` runs before each
  PUT and may move the head or throw.
*/
function createServer() {
  let lastHash = 1
  const server = {
    commit: "hash1",
    commits: {},
    sendHeader: true,
    putError: null,
    onPut: null,
    // adds a commit made by someone else and makes it the head
    pushCommit: (data) => {
      lastHash += 1
      server.commit = `hash${lastHash}`
      server.commits[server.commit] = { ...DEFAULT_COMMIT, ...data }
      return server.commit
    },
    get: vi.fn(async (url) => {
      const [ref, ...rest] = url.split("?")[0].split("/")
      const path = rest.join("/")
      const commit = server.commits[ref === BRANCH ? server.commit : ref] ?? DEFAULT_COMMIT
      const listFiles = url.includes("listFiles=true")
      const commitConfig = commit.config ?? config
      const data =
        path === "config"
          ? commitConfig
          : path === (commitConfig.templatesPath ?? config.templatesPath)
            ? commit.templates
            : listFiles
              ? commit.files
              : commit.content
      return {
        data,
        headers: server.sendHeader ? { "git-commit-hash": server.commit } : {},
      }
    }),
    put: vi.fn(async (url, body) => {
      if (server.onPut) {
        await server.onPut(url, body)
      }
      if (server.putError) {
        throw server.putError
      }
      server.pushCommit(server.commits[server.commit])
    }),
  }
  return server
}

// an axios-like error with a response
function httpError(status, data) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data },
  })
}

function createStorage() {
  const items = new Map()
  return {
    items,
    setItem: vi.fn((key, value) => {
      events.push("localStorage.setItem")
      items.set(key, String(value))
    }),
    getItem: vi.fn((key) => (items.has(key) ? items.get(key) : null)),
  }
}

// dispatched action types and localStorage writes in order
let events = []

function setup(server) {
  axios.create.mockReturnValue(server)
  vi.spyOn(console, "log").mockImplementation(() => {})
  const acmsApi = new AcmsApi("http://acms", BRANCH)
  const recordActions = () => (next) => (action) => {
    if (typeof action === "object") {
      events.push(action)
    }
    return next(action)
  }
  const store = configureStore({
    reducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }).concat(recordActions),
  })
  return { acmsApi, store }
}

beforeEach(() => {
  events = []
  vi.stubGlobal("window", {
    scrollTo: vi.fn(),
    localStorage: createStorage(),
    location: { reload: vi.fn() },
  })
})

describe("save flow with the real AcmsApi", () => {
  it("stores the hash, PUTs to <hash>/<contentPath> with updateBranch and reloads", async () => {
    const server = createServer()
    const { acmsApi, store } = setup(server)
    await store.dispatch(loadData(acmsApi, "config"))
    expect(store.getState().version).toBe("hash1")

    await store.dispatch(saveData(acmsApi, "config"))

    expect(server.put).toHaveBeenCalledTimes(1)
    const [url, body] = server.put.mock.calls[0]
    expect(url).toBe("hash1/content")
    expect(body.updateBranch).toBe(BRANCH)
    await vi.waitFor(() => expect(store.getState().version).toBe("hash2"))
    expect(store.getState().isSaving).toBe(false)
  })

  it("loads templates and content from the hash", async () => {
    const server = createServer()
    const { acmsApi, store } = setup(server)

    await store.dispatch(loadData(acmsApi, "config"))

    const urls = server.get.mock.calls.map(([url]) => url)
    expect(urls).toContain("hash1/templates?listFiles=true")
    expect(urls).toContain("hash1/content")
    expect(urls).toContain("hash1/content?listFiles=true")
  })

  it("loads read-only and refuses to save without the header, sending no request", async () => {
    const server = createServer()
    server.sendHeader = false
    const { acmsApi, store } = setup(server)
    await store.dispatch(loadData(acmsApi, "config"))
    expect(store.getState().version).toBeNull()
    expect(store.getState().changedContent).toEqual({ template: "root" })

    await store.dispatch(saveData(acmsApi, "config"))

    expect(server.put).not.toHaveBeenCalled()
    expect(store.getState().isSaving).toBe(false)
    expect(store.getState().flash).toMatchObject({ title: "Failed to save Data" })
  })

  it("keeps edits and the hash and shows an error when the PUT fails", async () => {
    const server = createServer()
    const { acmsApi, store } = setup(server)
    await store.dispatch(loadData(acmsApi, "config"))
    const changedContent = store.getState().changedContent
    server.putError = new Error("HTTP 409")

    await store.dispatch(saveData(acmsApi, "config"))

    expect(server.put).toHaveBeenCalledTimes(1)
    expect(store.getState().version).toBe("hash1")
    expect(store.getState().changedContent).toBe(changedContent)
    expect(store.getState().isSaving).toBe(false)
    expect(store.getState().flash.title).toBe("Failed to save Data")
  })

  it("resets the version to null when a reload no longer gets the header", async () => {
    const server = createServer()
    const { acmsApi, store } = setup(server)
    await store.dispatch(loadData(acmsApi, "config"))
    expect(store.getState().version).toBe("hash1")

    server.sendHeader = false
    await store.dispatch(loadData(acmsApi, "config"))

    expect(store.getState().version).toBeNull()
  })

  it("never PUTs to the branch name", async () => {
    const server = createServer()
    const { acmsApi, store } = setup(server)
    await store.dispatch(loadData(acmsApi, "config"))
    await store.dispatch(saveData(acmsApi, "config"))

    expect(server.put.mock.calls.map(([url]) => url)).not.toContain(`${BRANCH}/content`)
  })
})

const TEMPLATES = {
  root: {
    fields: [
      { id: "title", type: "string" },
      { id: "subtitle", type: "string" },
    ],
    children: ["item"],
  },
  item: { fields: [{ id: "name", type: "string" }] },
}

function content(overrides = {}) {
  return {
    template: "root",
    title: "Title",
    subtitle: "Sub",
    a: { template: "item", name: "A" },
    ...overrides,
  }
}

function commitData(overrides) {
  return { templates: TEMPLATES, content: content(overrides), files: { root: {} } }
}

// loaded at hash1, requests and events of the load are cleared
async function setupLoaded() {
  const server = createServer()
  server.commits.hash1 = commitData()
  const { acmsApi, store } = setup(server)
  await store.dispatch(loadData(acmsApi, "config"))
  server.get.mockClear()
  events = []
  return { server, acmsApi, store }
}

const mergeConflict = (data = "Merge conflict: content changed") => httpError(409, data)
const actionTypes = () =>
  events.filter((event) => typeof event === "object").map(({ type }) => type)
const actionOf = (type) => events.find((event) => event.type === type)
const putUrls = (server) => server.put.mock.calls.map(([url]) => url)
const getUrls = (server) => server.get.mock.calls.map(([url]) => url)
const putFiles = (server, index) => server.put.mock.calls[index][1].files

function getUrlsBeforeFirstPut(server) {
  const [putOrder] = server.put.mock.invocationCallOrder
  return getUrls(server).filter(
    (url, index) => server.get.mock.invocationCallOrder[index] < putOrder,
  )
}

describe("merge before saving with the real AcmsApi", () => {
  it("only reads the head before saving on top of an unchanged head", async () => {
    const { server, acmsApi, store } = await setupLoaded()
    await store.dispatch(setValue(["subtitle"], "Mine"))

    await store.dispatch(saveData(acmsApi, "config"))

    expect(getUrlsBeforeFirstPut(server)).toEqual([`${BRANCH}/config`])
    expect(putUrls(server)).toEqual(["hash1/content"])
  })

  it("merges a moved head without asking and saves on top of it", async () => {
    const { server, acmsApi, store } = await setupLoaded()
    await store.dispatch(setValue(["subtitle"], "Mine"))
    server.pushCommit(commitData({ title: "Theirs" }))

    await store.dispatch(saveData(acmsApi, "config"))

    expect(actionTypes()).toContain("MERGE_DATA")
    expect(actionTypes()).not.toContain("OPEN_CONFLICT_DIALOG")
    expect(store.getState().mergeDialog).toBeNull()
    expect(putUrls(server)).toEqual(["hash2/content"])
    expect(putFiles(server, 0).index).toMatchObject({ title: "Theirs", subtitle: "Mine" })
  })

  it("keeps an edit made while the head commit loads", async () => {
    const { server, acmsApi, store } = await setupLoaded()
    await store.dispatch(setValue(["subtitle"], "Mine"))
    server.pushCommit(commitData({ title: "Theirs" }))
    const serve = server.get.getMockImplementation()
    server.get.mockImplementation(async (url) => {
      if (url === "hash2/content") {
        store.dispatch(setValue(["a", "name"], "Typed"))
      }
      return serve(url)
    })

    await store.dispatch(saveData(acmsApi, "config"))

    expect(actionOf("MERGE_DATA").payload.changedContent.a.name).toBe("Typed")
    expect(putUrls(server)).toEqual(["hash2/content"])
    expect(putFiles(server, 0)).toMatchObject({
      index: { title: "Theirs", subtitle: "Mine" },
      "a/index": { name: "Typed" },
    })
  })

  it("shows the merge notice and keeps it after the post-save reload", async () => {
    const { server, acmsApi, store } = await setupLoaded()
    await store.dispatch(setValue(["subtitle"], "Mine"))
    server.pushCommit(commitData({ title: "Theirs" }))

    await store.dispatch(saveData(acmsApi, "config"))

    await vi.waitFor(() => expect(store.getState().version).toBe("hash3"))
    expect(actionTypes().indexOf("SHOW_NOTICE")).toBeLessThan(actionTypes().indexOf("UPDATE_DATA"))
    expect(store.getState().notice).toBe(MERGE_NOTICE)
  })

  describe("with a same-field clash", () => {
    async function saveWithClash() {
      const loaded = await setupLoaded()
      await loaded.store.dispatch(setValue(["title"], "Mine"))
      loaded.server.pushCommit(commitData({ title: "Theirs" }))
      await loaded.store.dispatch(saveData(loaded.acmsApi, "config"))
      return loaded
    }

    it("opens the conflict dialog with one unchosen row per conflict and sends nothing", async () => {
      const { server, store } = await saveWithClash()

      const { mergeDialog, isSaving } = store.getState()
      expect(mergeDialog).toMatchObject({
        type: "conflict",
        conflicts: [{ path: ["title"], mine: "Mine", theirs: "Theirs" }],
        choices: [null],
      })
      expect(isSaving).toBe(false)
      expect(server.put).not.toHaveBeenCalled()
    })

    it("labels each conflict with the name the newest template gives the field", async () => {
      const { acmsApi, store, server } = await setupLoaded()
      await store.dispatch(setValue(["title"], "Mine"))
      const fields = [
        { id: "title", type: "string", name: "Headline" },
        { id: "subtitle", type: "string" },
      ]
      server.pushCommit({
        ...commitData({ title: "Theirs" }),
        templates: { ...TEMPLATES, root: { ...TEMPLATES.root, fields } },
      })

      await store.dispatch(saveData(acmsApi, "config"))

      expect(store.getState().mergeDialog.labels).toEqual([["Headline"]])
      expect(store.getState().mergeDialog.fields).toMatchObject([{ id: "title", name: "Headline" }])
    })

    it.each([
      ["mine", "Mine"],
      ["theirs", "Theirs"],
    ])("applies the choice %s and saves on top of the head", async (choice, title) => {
      const { server, acmsApi, store } = await saveWithClash()
      store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 0, choice } })
      events = []

      await store.dispatch(applyMerge(acmsApi, "config"))

      expect(actionOf("MERGE_DATA").payload.changedContent.title).toBe(title)
      expect(actionTypes().indexOf("MERGE_DATA")).toBeLessThan(actionTypes().indexOf("SHOW_NOTICE"))
      expect(store.getState().mergeDialog).toBeNull()
      expect(putUrls(server)).toEqual(["hash2/content"])
      expect(putFiles(server, 0).index.title).toBe(title)
    })

    it("sends and dispatches nothing when a choice is missing", async () => {
      const { server, acmsApi, store } = await saveWithClash()
      const before = store.getState()
      events = []

      await store.dispatch(applyMerge(acmsApi, "config"))

      expect(events).toEqual([])
      expect(store.getState()).toBe(before)
      expect(server.put).not.toHaveBeenCalled()
    })

    it("merges again and saves on top of a head that moved since the dialog opened", async () => {
      const { server, acmsApi, store } = await saveWithClash()
      store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 0, choice: "mine" } })
      server.pushCommit(commitData({ title: "Theirs", a: { template: "item", name: "B" } }))

      await store.dispatch(applyMerge(acmsApi, "config"))

      expect(putUrls(server)).toEqual(["hash3/content"])
      expect(putFiles(server, 0)).toMatchObject({
        index: { title: "Mine" },
        "a/index": { name: "B" },
      })
      expect(store.getState().mergeDialog).toBeNull()
      expect(store.getState().flash).toBeNull()
    })

    it("shows an error and sends nothing when applying the choices fails", async () => {
      const { server, acmsApi, store } = await saveWithClash()
      const { conflicts, pending } = store.getState().mergeDialog
      store.dispatch({
        type: "OPEN_CONFLICT_DIALOG",
        payload: { conflicts, pending: { ...pending, theirs: null } },
      })
      store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 0, choice: "mine" } })

      await store.dispatch(applyMerge(acmsApi, "config"))

      expect(store.getState().flash.title).toBe("Failed to save Data")
      expect(store.getState().isSaving).toBe(false)
      expect(server.put).not.toHaveBeenCalled()
    })

    it("keeps the state unchanged and sends nothing on cancel", async () => {
      const { server, store } = await saveWithClash()
      const before = store.getState()
      expect(before.mergeDialog).not.toBeNull()

      store.dispatch(cancelMerge())

      const state = store.getState()
      expect(state.mergeDialog).toBeNull()
      expect(state.originalContent).toBe(before.originalContent)
      expect(state.changedContent).toBe(before.changedContent)
      expect(state.version).toBe("hash1")
      expect(state.isSaving).toBe(false)
      expect(server.put).not.toHaveBeenCalled()
    })
  })

  it("explains why my changes could not be saved when the content moved", async () => {
    const { server, acmsApi, store } = await setupLoaded()
    await store.dispatch(setValue(["subtitle"], "Mine"))
    server.pushCommit({ ...commitData(), config: { ...config, contentPath: "pages" } })

    await store.dispatch(saveData(acmsApi, "config"))

    expect(store.getState().mergeDialog.reasons).toEqual(["The content was moved to another place"])
  })

  it.each([
    ["contentPath", { contentPath: "pages" }],
    ["templatesPath", { templatesPath: "types" }],
  ])("opens the fallback dialog when the head changed the %s", async (name, headConfig) => {
    const { server, acmsApi, store } = await setupLoaded()
    await store.dispatch(setValue(["subtitle"], "Mine"))
    server.pushCommit({ ...commitData(), config: { ...config, ...headConfig } })

    await store.dispatch(saveData(acmsApi, "config"))

    expect(store.getState().mergeDialog).toMatchObject({
      type: "fallback",
      changes: [{ path: ["subtitle"], before: "Sub", after: "Mine" }],
      stored: true,
    })
    expect(window.localStorage.items.get("acms-ui:unsaved-changes:content")).toBeDefined()
    expect(actionTypes()).not.toContain("MERGE_DATA")
    expect(server.put).not.toHaveBeenCalled()
  })

  it.each([
    ["an unrelated key", { ...config, title: "New" }],
    ["the default paths restated", { templatesPath: "templates", contentPath: "content" }],
    ["no paths so the defaults apply", { title: "New" }],
  ])("still merges and saves when the head config has %s", async (name, headConfig) => {
    const { server, acmsApi, store } = await setupLoaded()
    await store.dispatch(setValue(["subtitle"], "Mine"))
    server.pushCommit({ ...commitData({ title: "Theirs" }), config: headConfig })

    await store.dispatch(saveData(acmsApi, "config"))

    expect(actionTypes()).toContain("MERGE_DATA")
    expect(actionTypes()).not.toContain("OPEN_FALLBACK_DIALOG")
    expect(store.getState().mergeDialog).toBeNull()
    expect(server.put).toHaveBeenCalledTimes(1)
    expect(putUrls(server)).toEqual(["hash2/content"])
    expect(actionOf("MERGE_DATA").payload.changedContent).toMatchObject({
      title: "Theirs",
      subtitle: "Mine",
    })
    expect(putFiles(server, 0).index).toMatchObject({ title: "Theirs", subtitle: "Mine" })
  })

  it.each([
    ["contentPath", { contentPath: "pages" }],
    ["templatesPath", { templatesPath: "types" }],
  ])(
    "reloads the head without a dialog when it changed the %s and I have no edits",
    async (name, headConfig) => {
      const { server, acmsApi, store } = await setupLoaded()
      const newConfig = { ...config, ...headConfig }
      const head = server.pushCommit({ ...commitData(), config: newConfig })

      await store.dispatch(saveData(acmsApi, "config"))

      const state = store.getState()
      expect(state.mergeDialog).toBeNull()
      expect(actionTypes()).not.toContain("OPEN_FALLBACK_DIALOG")
      expect(actionTypes()).not.toContain("SHOW_ERROR")
      expect(server.put).not.toHaveBeenCalled()
      expect(state.version).toBe(head)
      expect(state.config).toMatchObject(headConfig)
      expect(state.isSaving).toBe(false)
    },
  )

  it("keeps an edit made while the head loads after it moved the content path", async () => {
    const { server, acmsApi, store } = await setupLoaded()
    server.pushCommit({ ...commitData(), config: { ...config, contentPath: "pages" } })
    const serve = server.get.getMockImplementation()
    server.get.mockImplementation(async (url) => {
      if (url === "hash2/pages") {
        store.dispatch(setValue(["a", "name"], "Typed"))
      }
      return serve(url)
    })

    await store.dispatch(saveData(acmsApi, "config"))

    expect(store.getState().mergeDialog).toMatchObject({
      type: "fallback",
      changes: [{ path: ["a", "name"], before: "A", after: "Typed" }],
    })
    expect(store.getState().changedContent.a.name).toBe("Typed")
    expect(actionTypes()).not.toContain("UPDATE_DATA")
    expect(server.put).not.toHaveBeenCalled()
  })

  describe("with an unmergeable change", () => {
    const expectedChanges = [{ path: ["a", "name"], before: "A", after: "Mine" }]

    async function saveUnmergeable() {
      const loaded = await setupLoaded()
      await loaded.store.dispatch(setValue(["a", "name"], "Mine"))
      loaded.server.pushCommit({ ...commitData(), content: omit(content(), "a") })
      const before = loaded.store.getState()
      await loaded.store.dispatch(saveData(loaded.acmsApi, "config"))
      return { ...loaded, before }
    }

    it("names the reason per change in the fallback dialog", async () => {
      const { store } = await saveUnmergeable()

      expect(store.getState().mergeDialog.reasons).toEqual(
        store
          .getState()
          .mergeDialog.changes.map(() => "Someone else deleted this, and you edited it"),
      )
    })

    it("labels each change in the fallback dialog the way the page does", async () => {
      const { store } = await saveUnmergeable()

      expect(store.getState().mergeDialog.labels).toEqual([["A", "Name"]])
      expect(store.getState().mergeDialog.fields).toMatchObject([{ id: "name", type: "string" }])
    })

    it("opens the fallback dialog with my changes and keeps the state", async () => {
      const { server, store, before } = await saveUnmergeable()

      const state = store.getState()
      expect(state.mergeDialog).toMatchObject({ type: "fallback", changes: expectedChanges })
      expect(state.originalContent).toBe(before.originalContent)
      expect(state.changedContent).toBe(before.changedContent)
      expect(state.version).toBe("hash1")
      expect(state.isSaving).toBe(false)
      expect(actionTypes()).not.toContain("MERGE_DATA")
      expect(server.put).not.toHaveBeenCalled()
    })

    it("writes the localStorage copy before the dialog opens", async () => {
      const { store } = await saveUnmergeable()

      const writeIndex = events.indexOf("localStorage.setItem")
      const openIndex = events.findIndex(({ type }) => type === "OPEN_FALLBACK_DIALOG")
      expect(writeIndex).toBeGreaterThanOrEqual(0)
      expect(writeIndex).toBeLessThan(openIndex)
      const { json, stored } = store.getState().mergeDialog
      expect(stored).toBe(true)
      expect(window.localStorage.items.get("acms-ui:unsaved-changes:content")).toBe(json)
      expect(JSON.parse(json)).toEqual({
        contentPath: "content",
        version: "hash1",
        changes: expectedChanges,
      })
    })

    it.each([
      [
        "throws on write",
        () => ({
          setItem: () => {
            throw new Error("QuotaExceededError")
          },
        }),
      ],
      ["is missing", () => undefined],
    ])("still opens the dialog when localStorage %s", async (name, createLocalStorage) => {
      vi.stubGlobal("window", { scrollTo: vi.fn(), localStorage: createLocalStorage() })

      const { store } = await saveUnmergeable()

      expect(store.getState().mergeDialog).toMatchObject({
        type: "fallback",
        changes: expectedChanges,
        stored: false,
      })
    })

    it("still opens the dialog when reading localStorage throws", async () => {
      const blockedWindow = { scrollTo: vi.fn() }
      Object.defineProperty(blockedWindow, "localStorage", {
        get: () => {
          throw new Error("SecurityError")
        },
      })
      vi.stubGlobal("window", blockedWindow)

      const { store } = await saveUnmergeable()

      expect(store.getState().mergeDialog).toMatchObject({ type: "fallback", stored: false })
    })

    it("does not reload the page on its own", async () => {
      const { store } = await saveUnmergeable()

      expect(store.getState().mergeDialog.type).toBe("fallback")
      expect(window.location.reload).not.toHaveBeenCalled()
    })
  })

  describe("when someone else deleted a field I edited", () => {
    async function saveDeletedField() {
      const loaded = await setupLoaded()
      await loaded.store.dispatch(setValue(["a", "name"], "Mine"))
      loaded.server.pushCommit({
        ...commitData(),
        content: content({ a: { template: "item" } }),
      })
      const before = loaded.store.getState()
      await loaded.store.dispatch(saveData(loaded.acmsApi, "config"))
      return { ...loaded, before }
    }

    it("opens the fallback dialog with the reason and does not save", async () => {
      const { server, store, before } = await saveDeletedField()

      const state = store.getState()
      expect(state.mergeDialog).toMatchObject({
        type: "fallback",
        changes: [{ path: ["a", "name"], before: "A", after: "Mine" }],
      })
      expect(state.mergeDialog.reasons).toEqual(["Someone else deleted this, and you edited it"])
      expect(state.originalContent).toBe(before.originalContent)
      expect(state.changedContent).toBe(before.changedContent)
      expect(state.version).toBe("hash1")
      expect(server.put).not.toHaveBeenCalled()
    })
  })

  describe("when their templates would drop my change", () => {
    const newChild = { template: "item", name: "New" }
    const withoutItemChildren = () => ({
      ...commitData({ title: "Theirs" }),
      templates: { ...TEMPLATES, root: { ...TEMPLATES.root, children: [] } },
    })

    function expectFallbackWithoutSaving(server, store, before) {
      const state = store.getState()
      expect(state.mergeDialog).toMatchObject({
        type: "fallback",
        changes: expect.arrayContaining([{ path: ["b"], before: undefined, after: newChild }]),
      })
      expect(state.changedContent).toBe(before.changedContent)
      expect(state.version).toBe("hash1")
      expect(state.isSaving).toBe(false)
      expect(actionTypes()).not.toContain("MERGE_DATA")
      expect(server.put).not.toHaveBeenCalled()
    }

    it("opens the fallback dialog instead of saving a clean merge", async () => {
      const { server, acmsApi, store } = await setupLoaded()
      await store.dispatch(setValue(["b"], newChild))
      server.pushCommit(withoutItemChildren())
      const before = store.getState()

      await store.dispatch(saveData(acmsApi, "config"))

      expect(actionTypes()).not.toContain("OPEN_CONFLICT_DIALOG")
      expectFallbackWithoutSaving(server, store, before)
    })

    it("opens the fallback dialog instead of saving the applied choices", async () => {
      const { server, acmsApi, store } = await setupLoaded()
      await store.dispatch(setValue(["title"], "Mine"))
      await store.dispatch(setValue(["b"], newChild))
      server.pushCommit(withoutItemChildren())
      const before = store.getState()
      await store.dispatch(saveData(acmsApi, "config"))
      expect(store.getState().mergeDialog.type).toBe("conflict")
      store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 0, choice: "mine" } })

      await store.dispatch(applyMerge(acmsApi, "config"))

      expectFallbackWithoutSaving(server, store, before)
    })

    it("names the dropped change as the reason when the template no longer allows it", async () => {
      const { server, acmsApi, store } = await setupLoaded()
      await store.dispatch(setValue(["title"], "Mine"))
      await store.dispatch(setValue(["b"], newChild))
      server.pushCommit(withoutItemChildren())
      await store.dispatch(saveData(acmsApi, "config"))
      store.dispatch({ type: "SET_CONFLICT_CHOICE", payload: { index: 0, choice: "mine" } })
      await store.dispatch(applyMerge(acmsApi, "config"))

      const { changes, reasons } = store.getState().mergeDialog
      expect(reasons[changes.findIndex(({ path }) => path[0] === "b")]).toBe(
        "This value is no longer allowed",
      )
    })
  })

  describe("when the PUT answers with a merge conflict", () => {
    it.each([
      ["the conflict dialog", ["title"], () => commitData({ title: "Theirs" }), "conflict"],
      [
        "the fallback dialog",
        ["a", "name"],
        () => ({ ...commitData(), content: omit(content(), "a") }),
        "fallback",
      ],
    ])("stops saving when the next attempt opens %s", async (name, path, theirs, type) => {
      const { server, acmsApi, store } = await setupLoaded()
      await store.dispatch(setValue(path, "Mine"))
      server.onPut = vi.fn().mockImplementationOnce(() => {
        server.pushCommit(theirs())
        throw mergeConflict()
      })

      await store.dispatch(saveData(acmsApi, "config"))

      expect(putUrls(server)).toEqual(["hash1/content"])
      const state = store.getState()
      expect(state.mergeDialog.type).toBe(type)
      expect(state.isSaving).toBe(false)
      expect(state.flash).toBeNull()
      expect(actionTypes()).not.toContain("UPDATE_DATA")
    })

    it.each([
      ["a string", "Merge conflict: content changed"],
      ["a message object", { message: "Merge conflict: content changed" }],
      ["an acms-api error body", { error: "Merge conflict\n\ncontent/a.json" }],
    ])("merges again from the new head (body is %s)", async (name, data) => {
      const { server, acmsApi, store } = await setupLoaded()
      await store.dispatch(setValue(["subtitle"], "Mine"))
      server.pushCommit(commitData({ title: "Theirs" }))
      server.onPut = vi.fn().mockImplementationOnce(() => {
        server.pushCommit(commitData({ title: "Theirs", a: { template: "item", name: "B" } }))
        throw mergeConflict(data)
      })

      await store.dispatch(saveData(acmsApi, "config"))

      expect(putUrls(server)).toEqual(["hash2/content", "hash3/content"])
      const [firstPutOrder] = server.put.mock.invocationCallOrder
      const getsAfterConflict = getUrls(server).filter(
        (url, index) => server.get.mock.invocationCallOrder[index] > firstPutOrder,
      )
      expect(getsAfterConflict.slice(0, 4)).toEqual([
        `${BRANCH}/config`,
        "hash3/templates?listFiles=true",
        "hash3/content",
        "hash3/content?listFiles=true",
      ])
      expect(putFiles(server, 1)).toMatchObject({
        index: { title: "Theirs", subtitle: "Mine" },
        "a/index": { name: "B" },
      })
      expect(store.getState().flash).toBeNull()
    })

    it("saves after a 409 Merge conflict and a merge from the new head", async () => {
      const { server, acmsApi, store } = await setupLoaded()
      await store.dispatch(setValue(["subtitle"], "Mine"))
      server.onPut = vi.fn().mockImplementationOnce(() => {
        server.pushCommit(commitData({ title: "Theirs" }))
        throw httpError(409, "Merge conflict: content changed")
      })

      await store.dispatch(saveData(acmsApi, "config"))

      expect(putUrls(server)).toEqual(["hash1/content", "hash2/content"])
      expect(putFiles(server, 1)).toMatchObject({ index: { title: "Theirs", subtitle: "Mine" } })
      expect(actionTypes()).toContain("MERGE_DATA")
      const secondPutOrder = server.put.mock.invocationCallOrder[1]
      const getsAfterSecondPut = getUrls(server).filter(
        (url, index) => server.get.mock.invocationCallOrder[index] > secondPutOrder,
      )
      expect(getsAfterSecondPut).toContain(`${BRANCH}/config`)
      expect(store.getState().flash).toBeNull()
    })

    it("gives up after 3 PUTs and keeps the state", async () => {
      const { server, acmsApi, store } = await setupLoaded()
      await store.dispatch(setValue(["subtitle"], "Mine"))
      const before = store.getState()
      server.putError = mergeConflict()

      await store.dispatch(saveData(acmsApi, "config"))

      expect(putUrls(server)).toEqual(["hash1/content", "hash1/content", "hash1/content"])
      const state = store.getState()
      expect(state.flash.title).toBe("Failed to save Data")
      expect(state.version).toBe("hash1")
      expect(state.changedContent).toBe(before.changedContent)
      expect(state.isSaving).toBe(false)
    })

    it("loads at most one head and one commit per attempt, for at most 3 attempts", async () => {
      const { server, acmsApi, store } = await setupLoaded()
      await store.dispatch(setValue(["subtitle"], "Mine"))
      let theirTitle = 0
      const moveHead = () => {
        theirTitle += 1
        server.pushCommit(commitData({ title: `Theirs ${theirTitle}` }))
      }
      moveHead()
      server.onPut = vi.fn(() => {
        moveHead()
        throw mergeConflict()
      })

      await store.dispatch(saveData(acmsApi, "config"))

      expect(putUrls(server)).toEqual(["hash2/content", "hash3/content", "hash4/content"])
      expect(server.get).toHaveBeenCalledTimes(3 * 4)
      expect(getUrls(server).filter((url) => url === `${BRANCH}/config`)).toHaveLength(3)
      expect(store.getState().flash.title).toBe("Failed to save Data")
    })
  })

  it.each([
    ["500 with another message", httpError(500, "Internal Server Error")],
    ["500 with another message object", httpError(500, { message: "Disk full" })],
    ["409 Outdated client", httpError(409, "Outdated client: reload the page")],
    ["500 with a merge conflict message", httpError(500, "Merge conflict")],
    ["a network error", new Error("Network Error")],
  ])("does not retry on %s", async (name, error) => {
    const { server, acmsApi, store } = await setupLoaded()
    await store.dispatch(setValue(["subtitle"], "Mine"))
    server.putError = error

    await store.dispatch(saveData(acmsApi, "config"))

    expect(getUrls(server)).toEqual([`${BRANCH}/config`])
    expect(server.put).toHaveBeenCalledTimes(1)
    expect(store.getState().flash.title).toBe("Failed to save Data")
  })

  it("sends no request at all without a loaded version", async () => {
    const server = createServer()
    server.sendHeader = false
    const { acmsApi, store } = setup(server)
    await store.dispatch(loadData(acmsApi, "config"))
    server.get.mockClear()
    events = []

    await store.dispatch(saveData(acmsApi, "config"))

    expect(actionTypes()).toEqual(["SHOW_ERROR"])
    expect(server.get).not.toHaveBeenCalled()
    expect(server.put).not.toHaveBeenCalled()
  })

  it("shows an error and sends nothing when the head has no commit hash", async () => {
    const { server, acmsApi, store } = await setupLoaded()
    await store.dispatch(setValue(["subtitle"], "Mine"))
    server.sendHeader = false

    await store.dispatch(saveData(acmsApi, "config"))

    expect(server.put).not.toHaveBeenCalled()
    expect(store.getState().flash.title).toBe("Failed to save Data")
    expect(store.getState().isSaving).toBe(false)
  })
})
