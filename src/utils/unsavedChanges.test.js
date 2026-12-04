import { describe, expect, it, vi } from "vitest"
import { storeUnsavedChanges, toExportJson, unsavedChangesKey } from "./unsavedChanges"

describe("unsavedChangesKey", () => {
  it("builds one key per content path", () => {
    expect(unsavedChangesKey("content")).toBe("acms-ui:unsaved-changes:content")
    expect(unsavedChangesKey("other/content")).toBe("acms-ui:unsaved-changes:other/content")
  })
})

describe("toExportJson", () => {
  it("contains content path, version and the changes", () => {
    const changes = [
      { path: ["players", "alice", "name"], before: "Alice", after: "Mine" },
      { path: ["players", "bob"], before: undefined, after: { template: "player" } },
      { path: ["players", "carol"], before: { template: "player" }, after: undefined },
    ]

    const json = toExportJson({ contentPath: "content", version: "abc", changes })

    expect(JSON.parse(json)).toEqual({
      contentPath: "content",
      version: "abc",
      changes: [
        { path: ["players", "alice", "name"], before: "Alice", after: "Mine" },
        { path: ["players", "bob"], after: { template: "player" } },
        { path: ["players", "carol"], before: { template: "player" } },
      ],
    })
  })

  it("is indented for reading", () => {
    expect(toExportJson({ contentPath: "c", version: "v", changes: [] })).toContain('\n  "c')
  })
})

describe("storeUnsavedChanges", () => {
  it("writes the json under the key", () => {
    const storage = { setItem: vi.fn() }

    expect(storeUnsavedChanges(storage, "key", "{}")).toBe(true)
    expect(storage.setItem).toHaveBeenCalledWith("key", "{}")
  })

  it("returns false if the storage throws", () => {
    const storage = {
      setItem: () => {
        throw new Error("QuotaExceededError")
      },
    }

    expect(storeUnsavedChanges(storage, "key", "{}")).toBe(false)
  })

  it("returns false if the storage is missing", () => {
    expect(storeUnsavedChanges(undefined, "key", "{}")).toBe(false)
    expect(storeUnsavedChanges(null, "key", "{}")).toBe(false)
  })
})
