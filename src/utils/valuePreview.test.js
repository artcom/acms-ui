import { describe, expect, it } from "vitest"
import { formatPath, truncateValue } from "./valuePreview"

describe("truncateValue", () => {
  it("keeps a short string as it is", () => {
    expect(truncateValue("Hello")).toEqual({
      text: "Hello",
      fullText: "Hello",
      isTruncated: false,
    })
  })

  it("keeps a string of exactly 200 characters", () => {
    const value = "a".repeat(200)

    expect(truncateValue(value)).toEqual({ text: value, fullText: value, isTruncated: false })
  })

  it("cuts a long string after 200 characters", () => {
    const value = "a".repeat(250)
    const result = truncateValue(value)

    expect(result.isTruncated).toBe(true)
    expect(result.text).toBe(`${"a".repeat(200)}…`)
    expect(result.fullText).toBe(value)
  })

  it("respects a custom limit", () => {
    expect(truncateValue("abcdef", 3).text).toBe("abc…")
  })

  it("shows objects as indented JSON", () => {
    expect(truncateValue({ en: "Hi" }).fullText).toBe('{\n  "en": "Hi"\n}')
  })

  it("shows arrays as JSON and cuts long ones", () => {
    const value = Array.from({ length: 100 }, (_, index) => `item${index}`)
    const result = truncateValue(value)

    expect(result.fullText).toBe(JSON.stringify(value, null, 2))
    expect(result.isTruncated).toBe(true)
    expect(result.text).toHaveLength(201)
  })

  it("shows numbers and booleans as JSON", () => {
    expect(truncateValue(42).text).toBe("42")
    expect(truncateValue(false).text).toBe("false")
  })

  it("shows undefined as not set", () => {
    expect(truncateValue(undefined)).toEqual({
      text: "(not set)",
      fullText: "(not set)",
      isTruncated: false,
    })
  })
})

describe("formatPath", () => {
  it("shows the path segments the way the page shows ids", () => {
    expect(formatPath(["players", "alice", "firstName"])).toBe("Players › Alice › First Name")
  })

  it("returns an empty string for the root", () => {
    expect(formatPath([])).toBe("")
  })
})
