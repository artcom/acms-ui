import { describe, expect, it } from "vitest"
import {
  REASON_DROPPED,
  REASON_FINE,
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
      "Deleted by one of you, edited by the other",
      "Deleted by one of you, edited by the other",
    ])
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
