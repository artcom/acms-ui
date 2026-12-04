import { describe, expect, it } from "vitest"
import { displayValue, formatPath, isCodeValue, truncateValue } from "./valuePreview"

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

  it("shows numbers as they are and booleans as Yes and No", () => {
    expect(truncateValue(42).text).toBe("42")
    expect(truncateValue(true).text).toBe("Yes")
    expect(truncateValue(false).text).toBe("No")
  })

  it("shows a geolocation as a sentence", () => {
    expect(truncateValue({ lat: 52.5, long: 13.4 }).text).toBe("Latitude 52.5, longitude 13.4")
  })

  it("keeps an object that only looks like a geolocation as JSON", () => {
    expect(truncateValue({ lat: 1, long: 2, alt: 3 }).fullText).toContain('"alt": 3')
  })

  it("shows undefined as not set", () => {
    expect(truncateValue(undefined)).toEqual({
      text: "(not set)",
      fullText: "(not set)",
      isTruncated: false,
    })
  })
})

describe("isCodeValue", () => {
  it("is true only for JSON shaped values", () => {
    expect(isCodeValue({ en: "Hi" })).toBe(true)
    expect(isCodeValue(["a"])).toBe(true)
    expect(isCodeValue({ lat: 1, long: 2 })).toBe(false)
    expect(isCodeValue("text")).toBe(false)
    expect(isCodeValue(1)).toBe(false)
    expect(isCodeValue(null)).toBe(false)
    expect(isCodeValue(undefined)).toBe(false)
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

describe("displayValue", () => {
  const field = {
    type: "enum",
    values: [{ value: "a_b", name: "Alpha" }, { value: "c_d" }, { value: 2 }],
  }

  it("shows the name of an enum value, given or made from the value", () => {
    expect(displayValue("a_b", field)).toBe("Alpha")
    expect(displayValue("c_d", field)).toBe("C D")
    expect(displayValue(2, field)).toBe("2")
  })

  it("keeps a value the enum does not list", () => {
    expect(displayValue("gone", field)).toBe("gone")
  })

  it("keeps every value of another field type", () => {
    expect(displayValue("a_b", { type: "string" })).toBe("a_b")
    expect(displayValue("a_b", undefined)).toBe("a_b")
  })
})
