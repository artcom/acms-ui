import { beforeEach, describe, expect, it, vi } from "vitest"
import { loadData } from "./data"

const HASH = "abc123"
const BRANCH = "main"

function createAcmsApi(commit = HASH) {
  const configVersion = commit === null ? undefined : commit
  const config = { templatesPath: "templates", contentPath: "content" }
  const queryJson = vi.fn(async (path) =>
    path === "config" ? { data: config, version: configVersion } : { data: { template: "root" } },
  )
  const queryFiles = vi.fn(async () => ({ data: { root: {} } }))
  return { defaultBranch: BRANCH, queryJson, queryFiles, save: vi.fn() }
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
