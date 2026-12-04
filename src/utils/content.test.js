import { describe, expect, it } from "vitest"
import { deepFreeze } from "./testHelpers"
import { fixContentTree, resolveTemplates } from "./content"

describe("resolveTemplates", () => {
  it("merges custom types into fields and keeps field properties", () => {
    const unresolved = deepFreeze({
      root: { fields: [{ id: "color", type: "hex", label: "Color" }, { id: "name" }] },
    })
    const customTypes = { hex: { type: "string", label: "Hex", pattern: "#" } }

    const result = resolveTemplates(unresolved, customTypes)

    expect(result.root.fields[0]).toEqual({
      id: "color",
      type: "string",
      label: "Color",
      pattern: "#",
    })
    expect(result.root.fields[1]).toEqual({ id: "name" })
  })

  it("returns the templates unchanged without custom types", () => {
    const unresolved = deepFreeze({ root: { fields: [{ id: "name", type: "hex" }] } })

    expect(resolveTemplates(unresolved)).toBe(unresolved)
  })
})

describe("fixContentTree", () => {
  const templates = {
    root: {
      fields: [{ id: "title", type: "string" }],
      fixedChildren: [{ id: "meta", template: "meta" }],
      children: ["item"],
    },
    meta: { fields: [{ id: "note", type: "string" }] },
    item: { fields: [{ id: "name", type: "string" }] },
  }

  it("creates missing fields and fixed children", () => {
    const result = fixContentTree(deepFreeze({ template: "root" }), templates)

    expect(result.title).toBe("")
    expect(result.meta).toEqual({ template: "meta", note: "" })
  })

  it("keeps valid content by reference", () => {
    const content = deepFreeze({
      template: "root",
      title: "T",
      meta: { template: "meta", note: "n" },
      a: { template: "item", name: "A" },
    })

    expect(fixContentTree(content, templates)).toBe(content)
  })

  it("deletes children with an invalid template and keeps untemplated ones", () => {
    const content = deepFreeze({
      template: "root",
      title: "T",
      meta: { template: "meta", note: "n" },
      bad: { template: "meta", note: "x" },
      free: { anything: 1 },
    })

    const result = fixContentTree(content, templates)

    expect(result.bad).toBeUndefined()
    expect(result.free).toEqual({ anything: 1 })
  })

  it("fixes nested children", () => {
    const content = deepFreeze({
      template: "root",
      title: "T",
      meta: { template: "meta", note: "n" },
      a: { template: "item" },
    })

    expect(fixContentTree(content, templates).a.name).toBe("")
  })
})
