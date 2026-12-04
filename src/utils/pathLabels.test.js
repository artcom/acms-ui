import { describe, expect, it } from "vitest"
import { pathLabels } from "./pathLabels"

const templates = {
  root: {
    fields: [
      { id: "h1", type: "string", name: "Headline" },
      { id: "label", type: "string", localization: ["de", "en"] },
    ],
    fixedChildren: [{ id: "intro", name: "Intro page" }],
  },
  page: { fields: [{ id: "title", type: "string" }] },
}
const content = {
  template: "root",
  h1: "x",
  label: { de: "a", en: "b" },
  intro: { template: "page", title: "T" },
  news: { template: "page", title: "N" },
}

describe("pathLabels", () => {
  it("uses the name a template gives a field", () => {
    expect(pathLabels(content, templates, ["h1"])).toEqual(["Headline"])
  })

  it("uses the name of a fixed child and the id in words for other children and fields", () => {
    expect(pathLabels(content, templates, ["intro", "title"])).toEqual(["Intro page", "Title"])
    expect(pathLabels(content, templates, ["news", "title"])).toEqual(["News", "Title"])
  })

  it("tells two fields with the same label apart by their parents", () => {
    expect(pathLabels(content, templates, ["intro", "title"])).not.toEqual(
      pathLabels(content, templates, ["news", "title"]),
    )
  })

  it("labels the locale below a localized field", () => {
    expect(pathLabels(content, templates, ["label", "de"])).toEqual(["Label", "De"])
  })

  it("falls back to the id in words for content it does not hold", () => {
    expect(pathLabels(content, templates, ["gone", "first_name"])).toEqual(["Gone", "First Name"])
    expect(pathLabels(undefined, templates, ["a_b"])).toEqual(["A B"])
  })
})
