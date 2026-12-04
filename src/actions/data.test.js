import { beforeEach, describe, expect, it, vi } from "vitest"
import { loadData, saveData } from "./data"

const HASH = "abc123"
const BRANCH = "main"

function createAcmsApi(commit = HASH) {
  const configVersion = commit === null ? undefined : commit
  const config = { templatesPath: "templates", contentPath: "content" }
  const queryJson = vi.fn(async (path) =>
    path === "config" ? { data: config, version: configVersion } : { data: { template: "root" } },
  )
  const queryFiles = vi.fn(async () => ({ data: { root: {} } }))
  // the head is still the loaded commit, so saving needs no merge
  const queryHead = vi.fn(async () => ({ data: config, version: HASH }))
  return { defaultBranch: BRANCH, queryJson, queryHead, queryFiles, save: vi.fn() }
}

function createStore(state = {}) {
  const actions = []
  const dispatch = vi.fn((action) => {
    if (typeof action === "function") {
      return action(dispatch, () => state)
    }
    actions.push(action)
  })
  return { dispatch, actions }
}

const updateDataOf = (actions) => actions.find(({ type }) => type === "UPDATE_DATA")

beforeEach(() => {
  vi.stubGlobal("window", { scrollTo: vi.fn() })
})

describe("loadData", () => {
  it("stores the commit hash as version", async () => {
    const { dispatch, actions } = createStore()

    await loadData(createAcmsApi(), "config")(dispatch)

    expect(updateDataOf(actions).payload.version).toBe(HASH)
  })

  it("loads templates and content from the commit hash", async () => {
    const acmsApi = createAcmsApi()

    await loadData(acmsApi, "config")(createStore().dispatch)

    expect(acmsApi.queryFiles).toHaveBeenCalledWith("templates", HASH)
    expect(acmsApi.queryJson).toHaveBeenCalledWith("content", HASH)
    expect(acmsApi.queryFiles).toHaveBeenCalledWith("content", HASH)
  })

  it("loads data with a null version when the header is missing", async () => {
    const { dispatch, actions } = createStore()

    await loadData(createAcmsApi(null), "config")(dispatch)

    expect(updateDataOf(actions).payload.version).toBeNull()
    expect(actions.some(({ type }) => type === "SHOW_ERROR")).toBe(false)
  })
})

describe("saveData", () => {
  const state = {
    version: HASH,
    changedContent: { template: "root" },
    templates: { root: {} },
    config: { contentPath: "content" },
    contentFiles: {},
  }
  const typesOf = (actions) => actions.map(({ type }) => type)

  it("saves on top of the loaded commit and reloads", async () => {
    const acmsApi = createAcmsApi("newHash")
    const { dispatch, actions } = createStore(state)

    await saveData(acmsApi, "config")(dispatch, () => state)

    expect(acmsApi.save).toHaveBeenCalledTimes(1)
    expect(acmsApi.save).toHaveBeenCalledWith(expect.any(Object), "content", HASH)
    await vi.waitFor(() => expect(updateDataOf(actions)).toBeDefined())
    expect(typesOf(actions)).toEqual(["START_SAVING", "UPDATE_DATA"])
    expect(updateDataOf(actions).payload.version).toBe("newHash")
  })

  it("never saves on top of the branch name", async () => {
    const acmsApi = createAcmsApi()
    const { dispatch } = createStore(state)

    await saveData(acmsApi, "config")(dispatch, () => state)

    expect(acmsApi.save.mock.calls.map(([, , version]) => version)).not.toContain(BRANCH)
  })

  it("keeps the state and shows an error when the request fails", async () => {
    const acmsApi = createAcmsApi()
    acmsApi.save.mockRejectedValue(new Error("HTTP 500"))
    const { dispatch, actions } = createStore(state)

    await saveData(acmsApi, "config")(dispatch, () => state)

    expect(typesOf(actions)).toEqual(["START_SAVING", "SHOW_ERROR"])
    expect(actions[1].payload.title).toBe("Failed to save Data")
  })

  it("shows an error without saving when the commit hash is missing", async () => {
    const acmsApi = createAcmsApi()
    const missingVersionState = { ...state, version: null }
    const { dispatch, actions } = createStore(missingVersionState)

    await saveData(acmsApi, "config")(dispatch, () => missingVersionState)

    expect(acmsApi.save).not.toHaveBeenCalled()
    expect(typesOf(actions)).toEqual(["SHOW_ERROR"])
    const { title, details } = actions[0].payload
    expect(title).toBe("Failed to save Data")
    expect(details).toContain("acms-api")
    expect(details).toContain("Git-Commit-Hash")
    expect(details).toContain("SET_CORS_HEADERS=true")
  })
})
