import { describe, expect, it } from "vitest"
import { enumOptions } from "./enumOptions"

describe("enumOptions", () => {
  it("keeps a given name", () => {
    expect(enumOptions([{ value: "a", name: "Alpha" }])).toEqual([{ value: "a", name: "Alpha" }])
  })

  it("puts a string value in words", () => {
    expect(enumOptions([{ value: "first_option" }])[0].name).toBe("First Option")
  })

  it("shows numbers and booleans as text", () => {
    expect(enumOptions([{ value: 3 }, { value: false }]).map(({ name }) => name)).toEqual([
      "3",
      "false",
    ])
  })

  it("falls back to the index for other values", () => {
    expect(enumOptions([{ value: 1 }, { value: { a: 1 } }])[1].name).toBe("1")
  })
})
