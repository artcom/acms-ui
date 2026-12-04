import { describe, expect, it } from "vitest"
import { deepFreeze } from "./testHelpers"
import { fixContentTree } from "./content"
import { applyChoices, finalizeMerge, findDroppedChanges, prepareMerge } from "./saveMerge"
import { UNMERGEABLE_REASONS } from "./merge"

const templates = deepFreeze({
  root: {
    fields: [
      { id: "title", type: "string" },
      { id: "subtitle", type: "string" },
    ],
    fixedChildren: [{ id: "players", template: "players" }],
  },
  players: { children: ["player"] },
  player: {
    fields: [
      { id: "name", type: "string" },
      { id: "greeting", type: "string", localization: ["en", "de"] },
    ],
  },
})

function player(overrides = {}) {
  return { template: "player", name: "Alice", greeting: { en: "Hi", de: "Hallo" }, ...overrides }
}

function tree(players = { alice: player() }, rootFields = {}) {
  return {
    template: "root",
    title: "Title",
    subtitle: "",
    ...rootFields,
    players: { template: "players", ...players },
  }
}

// runs prepareMerge on deep-frozen inputs and verifies that they are not changed
function prepare({ original, changed, theirsOriginal, theirTemplates = templates }) {
  const inputs = { original, changed, theirsOriginal }
  const snapshots = structuredClone(inputs)
  deepFreeze(inputs)
  const result = prepareMerge({ ...inputs, templates, theirTemplates })
  expect(structuredClone(inputs)).toEqual(snapshots)
  return result
}

describe("prepareMerge", () => {
  it("merges a clean change on both sides", () => {
    const original = tree()
    const changed = tree({ alice: player({ name: "Mine" }) })
    const theirsOriginal = tree(undefined, { title: "Theirs" })

    const result = prepare({ original, changed, theirsOriginal })

    expect(result.conflicts).toEqual([])
    expect(result.unmergeable).toEqual([])
    expect(result.merged).toEqual(tree({ alice: player({ name: "Mine" }) }, { title: "Theirs" }))
    expect(result.changes).toEqual([
      { path: ["players", "alice", "name"], before: "Alice", after: "Mine" },
    ])
  })

  it("does not count fixer noise of the base as my change", () => {
    // the loaded content lacked "subtitle", the fixer added it to changedContent on load
    const { subtitle, ...original } = tree()
    expect(subtitle).toBe("")
    const changed = fixContentTree(tree({ alice: player({ name: "Mine" }) }), templates)
    const theirsOriginal = tree(undefined, { subtitle: "Theirs" })

    const result = prepare({ original, changed, theirsOriginal })

    expect(result.conflicts).toEqual([])
    expect(result.unmergeable).toEqual([])
    expect(result.merged.subtitle).toBe("Theirs")
    expect(result.changes).toEqual([
      { path: ["players", "alice", "name"], before: "Alice", after: "Mine" },
    ])
  })

  it("fixes theirs against their templates", () => {
    const theirTemplates = deepFreeze({
      ...templates,
      player: { fields: [...templates.player.fields, { id: "age", type: "number" }] },
    })
    const original = tree()
    const changed = tree({ alice: player({ name: "Mine" }) })

    const result = prepare({ original, changed, theirsOriginal: original, theirTemplates })

    expect(result.conflicts).toEqual([])
    expect(result.merged.players.alice).toEqual(player({ name: "Mine", age: 0 }))
  })

  it("reports a conflict for a field changed differently on both sides", () => {
    const original = tree()
    const changed = tree({ alice: player({ name: "Mine" }) })
    const theirsOriginal = tree({ alice: player({ name: "Theirs" }) })

    const result = prepare({ original, changed, theirsOriginal })

    expect(result.conflicts).toEqual([
      { path: ["players", "alice", "name"], mine: "Mine", theirs: "Theirs" },
    ])
    expect(result.merged.players.alice.name).toBe("Theirs")
  })

  it("reports an unmergeable change and lists my changes", () => {
    const original = tree()
    const changed = tree({ alice: player({ name: "Mine" }) })
    const theirsOriginal = tree({})

    const result = prepare({ original, changed, theirsOriginal })

    expect(result.unmergeable).toEqual([
      { path: ["players", "alice"], reason: UNMERGEABLE_REASONS.deletedAndChanged },
    ])
    expect(result.changes).toEqual([
      { path: ["players", "alice", "name"], before: "Alice", after: "Mine" },
    ])
  })
})

describe("applyChoices", () => {
  const conflicts = deepFreeze([
    { path: ["players", "alice", "name"], mine: "Mine", theirs: "Theirs" },
    { path: ["players", "alice", "greeting", "de"], mine: undefined, theirs: "Moin" },
  ])
  const merged = deepFreeze(
    tree({ alice: player({ name: "Theirs", greeting: { en: "Hi", de: "Moin" } }), bob: player() }),
  )

  it("writes my value for mine and keeps theirs for theirs", () => {
    const result = applyChoices(merged, conflicts, ["mine", "theirs"])

    expect(result.players.alice.name).toBe("Mine")
    expect(result.players.alice.greeting).toBe(merged.players.alice.greeting)
  })

  it("removes the key when my value is undefined", () => {
    const result = applyChoices(merged, conflicts, ["theirs", "mine"])

    expect(result.players.alice.greeting).toEqual({ en: "Hi" })
    expect(Object.hasOwn(result.players.alice.greeting, "de")).toBe(false)
  })

  it("returns merged itself when every choice is theirs", () => {
    expect(applyChoices(merged, conflicts, ["theirs", "theirs"])).toBe(merged)
  })

  it("does not write to merged and shares untouched subtrees", () => {
    const snapshot = structuredClone(merged)

    const result = applyChoices(merged, conflicts, ["mine", "mine"])

    expect(merged).toEqual(snapshot)
    expect(result).not.toBe(merged)
    expect(result.players.bob).toBe(merged.players.bob)
    expect(result.players.alice.greeting).not.toBe(merged.players.alice.greeting)
  })

  it("throws for a missing or unknown choice", () => {
    expect(() => applyChoices(merged, conflicts, ["mine", null])).toThrow("Missing choice")
    expect(() => applyChoices(merged, conflicts, ["mine"])).toThrow("Missing choice")
    expect(() => applyChoices(merged, conflicts, ["mine", "both"])).toThrow("Missing choice")
  })

  it("writes a __proto__ key as an own property", () => {
    const protoMerged = deepFreeze(JSON.parse('{ "template": "root", "__proto__": { "a": 1 } }'))
    const protoConflicts = [{ path: ["__proto__", "a"], mine: 2, theirs: 1 }]

    const result = applyChoices(protoMerged, protoConflicts, ["mine"])

    expect(Object.hasOwn(result, "__proto__")).toBe(true)
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype)
    expect(Object.getOwnPropertyDescriptor(result, "__proto__").value).toEqual({ a: 2 })
    expect(Object.getOwnPropertyDescriptor(protoMerged, "__proto__").value).toEqual({ a: 1 })
    expect({}.a).toBeUndefined()
  })

  it("removes an own __proto__ key when my value is undefined", () => {
    const protoMerged = deepFreeze(JSON.parse('{ "template": "root", "__proto__": "x" }'))

    const result = applyChoices(
      protoMerged,
      [{ path: ["__proto__"], mine: undefined, theirs: "x" }],
      ["mine"],
    )

    expect(Object.hasOwn(result, "__proto__")).toBe(false)
    expect(result).toEqual({ template: "root" })
  })
})

describe("finalizeMerge", () => {
  it("keeps valid content by reference and drops nothing", () => {
    const merged = deepFreeze(tree({ alice: player({ name: "Mine" }) }))
    const changes = [{ path: ["players", "alice", "name"], before: "Alice", after: "Mine" }]

    const result = finalizeMerge(merged, templates, changes)

    expect(result.content).toBe(merged)
    expect(result.dropped).toEqual([])
  })

  it("reports my created child the fixer deletes", () => {
    const theirTemplates = deepFreeze({ ...templates, players: { children: [] } })
    const merged = deepFreeze(tree({ alice: player(), bob: player({ name: "Bob" }) }))
    const changes = [
      { path: ["players", "bob"], before: undefined, after: player({ name: "Bob" }) },
    ]

    const result = finalizeMerge(merged, theirTemplates, changes)

    expect(result.content.players.bob).toBeUndefined()
    expect(result.dropped).toEqual(changes)
  })

  it("does not report values the fixer only adds", () => {
    const theirTemplates = deepFreeze({
      ...templates,
      player: { fields: [...templates.player.fields, { id: "age", type: "number" }] },
    })
    const merged = deepFreeze(tree({ alice: player({ age: 3 }), bob: player({ name: "Bob" }) }))
    const changes = [
      { path: ["players", "bob"], before: undefined, after: player({ name: "Bob" }) },
    ]

    const result = finalizeMerge(merged, theirTemplates, changes)

    expect(result.content.players.bob).toEqual(player({ name: "Bob", age: 0 }))
    expect(result.dropped).toEqual([])
  })

  it("reports my value the fixer replaces", () => {
    const theirTemplates = deepFreeze({
      ...templates,
      player: { fields: [{ id: "name", type: "number" }, templates.player.fields[1]] },
    })
    const merged = deepFreeze(tree({ alice: player({ name: "Mine" }) }))
    const changes = [{ path: ["players", "alice", "name"], before: "Alice", after: "Mine" }]

    const result = finalizeMerge(merged, theirTemplates, changes)

    expect(result.content.players.alice.name).toBe(0)
    expect(result.dropped).toEqual(changes)
  })

  it("does not report a change the user resolved as theirs", () => {
    const merged = deepFreeze(tree({ alice: player({ name: "Theirs" }) }))
    const changes = [{ path: ["players", "alice", "name"], before: "Alice", after: "Mine" }]

    expect(finalizeMerge(merged, templates, changes).dropped).toEqual([])
  })
})

describe("findDroppedChanges", () => {
  it("reports a deletion the fixer undoes", () => {
    const merged = deepFreeze({ template: "root" })
    const fixed = deepFreeze({ template: "root", title: "" })
    const changes = [{ path: ["title"], before: "Title", after: undefined }]

    expect(findDroppedChanges(merged, fixed, changes)).toEqual(changes)
  })

  it("reads own properties only", () => {
    const merged = deepFreeze({ template: "root" })
    const changes = [{ path: ["constructor"], before: "x", after: undefined }]

    expect(findDroppedChanges(merged, merged, changes)).toEqual([])
  })
})
