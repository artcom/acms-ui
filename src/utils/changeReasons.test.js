import { describe, expect, it } from "vitest"
import {
  REASON_DELETED_BY_ME,
  REASON_DELETED_BY_THEM,
  REASON_DROPPED,
  REASON_FINE,
  isBlockingReason,
  REASON_MOVED,
  reasonsForDropped,
  reasonsForMovedContent,
  reasonsForUnmergeable,
} from "./changeReasons"
import { UNMERGEABLE_REASONS } from "./merge"

const title = { path: ["title"], before: "A", after: "B" }
const name = { path: ["a", "name"], before: "A", after: "B" }
const deep = { path: ["a", "b", "text"], before: "A", after: "B" }

describe("reasonsForUnmergeable", () => {
  it("names the reason of the entry that covers the change", () => {
    const unmergeable = [{ path: ["a"], reason: UNMERGEABLE_REASONS.deletedAndChanged }]

    expect(reasonsForUnmergeable([title, name, deep], unmergeable)).toEqual([
      REASON_FINE,
      REASON_DELETED_BY_THEM,
      REASON_DELETED_BY_THEM,
    ])
  })

  it("tells my deletion from theirs", () => {
    const unmergeable = [{ path: ["a"], reason: UNMERGEABLE_REASONS.deletedAndChanged }]
    const deleted = { path: ["a"], before: { name: "A" }, after: undefined }

    expect(reasonsForUnmergeable([deleted], unmergeable)).toEqual([REASON_DELETED_BY_ME])
    expect(REASON_DELETED_BY_ME).toBe("You deleted this, and someone else edited it")
    expect(REASON_DELETED_BY_THEM).toBe("Someone else deleted this, and you edited it")
  })

  it("also covers a change above the entry", () => {
    const unmergeable = [
      { path: ["a", "b", "text"], reason: UNMERGEABLE_REASONS.fieldNotInTemplate },
    ]

    expect(reasonsForUnmergeable([{ path: ["a"], before: 1, after: 2 }], unmergeable)).toEqual([
      "This field no longer exists",
    ])
  })

  it.each([
    [UNMERGEABLE_REASONS.createdOnBothSides, "Someone else created it too"],
    [UNMERGEABLE_REASONS.fieldNotInTemplate, "This field no longer exists"],
    [UNMERGEABLE_REASONS.templateChanged, "Its type was changed by someone else"],
  ])("words %s", (reason, text) => {
    expect(reasonsForUnmergeable([title], [{ path: ["title"], reason }])).toEqual([text])
  })

  it("falls back for an unknown reason", () => {
    expect(reasonsForUnmergeable([title], [{ path: ["title"], reason: "other" }])).toEqual([
      REASON_FINE,
    ])
  })
})

describe("reasonsForDropped", () => {
  it("marks the dropped changes by reference", () => {
    expect(reasonsForDropped([title, name], [name])).toEqual([REASON_FINE, REASON_DROPPED])
  })
})

describe("reasonsForMovedContent", () => {
  it("gives every change the same reason", () => {
    expect(reasonsForMovedContent([title, name])).toEqual([REASON_MOVED, REASON_MOVED])
  })
})

describe("isBlockingReason", () => {
  it("is false only for an edit that went down with another", () => {
    expect(REASON_FINE).toBe("Not saved because of another item")
    expect(isBlockingReason(REASON_FINE)).toBe(false)
    expect(isBlockingReason(REASON_DROPPED)).toBe(true)
    expect(isBlockingReason(REASON_MOVED)).toBe(true)
    expect(isBlockingReason("Someone else created it too")).toBe(true)
  })
})
