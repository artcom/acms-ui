import { beforeEach, describe, expect, it, vi } from "vitest"
import { configureStore } from "@reduxjs/toolkit"
import axios from "axios"
import AcmsApi from "../apis/acmsApi"
import * as reducer from "../reducers"
import { loadData, saveData } from "./data"

vi.mock("axios", () => ({ default: { create: vi.fn() } }))

const BRANCH = "main"
const config = { templatesPath: "templates", contentPath: "content" }

function createServer() {
  const server = {
    commit: "hash1",
    sendHeader: true,
    putError: null,
    get: vi.fn(async (url) => {
      const path = url.split("?")[0].replace(/^[^/]+\//, "")
      const data =
        path === "config" ? config : path === "templates" ? { root: {} } : { template: "root" }
      const listFiles = url.includes("listFiles=true")
      return {
        data: listFiles ? { root: {} } : data,
        headers: server.sendHeader ? { "git-commit-hash": server.commit } : {},
      }
    }),
    put: vi.fn(async () => {
      if (server.putError) {
        throw server.putError
      }
      server.commit = "hash2"
    }),
  }
  return server
}

function setup(server) {
  axios.create.mockReturnValue(server)
  vi.spyOn(console, "log").mockImplementation(() => {})
  const acmsApi = new AcmsApi("http://acms", BRANCH)
  const store = configureStore({
    reducer,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware({ serializableCheck: false }),
  })
  return { acmsApi, store }
}

beforeEach(() => {
  vi.stubGlobal("window", { scrollTo: vi.fn() })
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
