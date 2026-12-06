import { beforeEach, describe, expect, it, vi } from "vitest"

const http = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }))

vi.mock("axios", () => ({ default: { create: () => http } }))

import AcmsApi, { MergeConflictError, isMergeConflict } from "./acmsApi"

const httpError = (status, data) =>
  Object.assign(new Error(`HTTP ${status}`), {
    response: { status, data },
  })

let acmsApi

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {})
  http.get.mockReset()
  http.put.mockReset()
  acmsApi = new AcmsApi("http://api", "main")
})

describe("queryHead", () => {
  it("reads the config from the default branch with its commit hash", async () => {
    http.get.mockResolvedValue({ data: { a: 1 }, headers: { "git-commit-hash": "abc" } })

    const result = await acmsApi.queryHead("config")

    expect(http.get).toHaveBeenCalledWith("main/config")
    expect(result).toEqual({ data: { a: 1 }, version: "abc" })
  })
})

describe("save", () => {
  it("puts the files to the version", async () => {
    http.put.mockResolvedValue({})

    await acmsApi.save({ f: 1 }, "content", "abc")

    expect(http.put).toHaveBeenCalledWith("abc/content", { files: { f: 1 }, updateBranch: "main" })
  })

  it("maps a 409 Merge conflict string body to MergeConflictError", async () => {
    http.put.mockRejectedValue(httpError(409, "Merge conflict in content/a.json"))

    await expect(acmsApi.save({}, "content", "abc")).rejects.toBeInstanceOf(MergeConflictError)
  })

  it("maps a 409 Merge conflict message body to MergeConflictError", async () => {
    http.put.mockRejectedValue(httpError(409, { message: "Merge conflict: x" }))

    await expect(acmsApi.save({}, "content", "abc")).rejects.toBeInstanceOf(MergeConflictError)
  })

  it("maps the acms-api error body { error: 'Merge conflict\\n\\n…' } to MergeConflictError", async () => {
    http.put.mockRejectedValue(httpError(409, { error: "Merge conflict\n\ncontent/a.json" }))

    await expect(acmsApi.save({}, "content", "abc")).rejects.toBeInstanceOf(MergeConflictError)
  })

  it.each([
    ["another 500 message", httpError(500, "Boom")],
    ["a 500 without body", httpError(500, undefined)],
    ["a 500 error body of another message", httpError(500, { error: "Disk full" })],
    ["a 500 Merge conflict string body", httpError(500, "Merge conflict in content/a.json")],
    ["a 409 Outdated client", httpError(409, "Outdated client: reload the page")],
    ["a 409 with a late Merge conflict", httpError(409, "Failed: Merge conflict in a.json")],
    ["a 400", httpError(400, "Bad request")],
    ["a 404", httpError(404, "Not found")],
    ["a 502", httpError(502, "Bad gateway")],
    ["a network error", new Error("Network Error")],
  ])("rethrows %s unchanged", async (_name, error) => {
    http.put.mockRejectedValue(error)

    await expect(acmsApi.save({}, "content", "abc")).rejects.toBe(error)
  })
})

describe("isMergeConflict", () => {
  it("is false without a response", () => {
    expect(isMergeConflict(new Error("x"))).toBe(false)
    expect(isMergeConflict(undefined)).toBe(false)
  })

  it.each([
    ["a string", "Merge conflict in content/a.json"],
    ["a message object", { message: "Merge conflict: x" }],
    ["an error object", { error: "Merge conflict\n\ncontent/a.json" }],
  ])("is true for a 409 with a Merge conflict prefix (body is %s)", (_name, data) => {
    expect(isMergeConflict(httpError(409, data))).toBe(true)
  })

  it.each([
    ["a 500 with the prefix", httpError(500, "Merge conflict: x")],
    ["a 500 with another message", httpError(500, "Boom")],
    ["a 409 with another message", httpError(409, "Something else")],
    ["a 409 Outdated client", httpError(409, "Outdated client: reload the page")],
    ["a 409 with a late Merge conflict", httpError(409, "Failed: Merge conflict")],
    ["a 409 without body", httpError(409, undefined)],
    ["a 400", httpError(400, "Merge conflict")],
    ["a 404", httpError(404, "Merge conflict")],
    ["a 502", httpError(502, "Merge conflict")],
  ])("is false for %s", (_name, error) => {
    expect(isMergeConflict(error)).toBe(false)
  })
})
