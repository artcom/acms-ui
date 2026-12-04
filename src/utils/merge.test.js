import { describe, expect, it } from "vitest"
import { deepFreeze } from "./testHelpers"
import { mergeContent, UNMERGEABLE_REASONS } from "./merge"

const templates = {
  root: { fields: [{ id: "title" }] },
  players: {},
  player: {
    fields: [
      { id: "name" },
      { id: "tags", type: "list" },
      { id: "greeting", localization: ["en", "de"] },
    ],
  },
  other: { fields: [{ id: "name" }] },
}

function player(overrides = {}) {
  return {
    template: "player",
    name: "Alice",
    tags: ["a"],
    greeting: { en: "Hello", de: "Hallo" },
    ...overrides,
  }
}

function tree(players = { alice: player() }, rootFields = {}) {
  return {
    template: "root",
    title: "Title",
    ...rootFields,
    players: { template: "players", ...players },
  }
}

// runs the merge on deep-frozen inputs and verifies that they are not changed
function merge({ base, mine, theirs, templates: usedTemplates = templates }) {
  const inputs = { base, mine, theirs }
  const snapshots = structuredClone(inputs)
  deepFreeze(inputs)
  deepFreeze(usedTemplates)
  const result = mergeContent({ ...inputs, templates: usedTemplates })
  expect(inputs).toEqual(snapshots)
  return result
}

function expectClean(result, merged) {
  expect(result.conflicts).toEqual([])
  expect(result.unmergeable).toEqual([])
  expect(result.merged).toEqual(merged)
}

function expectUnmergeable(result, path, reason, merged) {
  expect(result.conflicts).toEqual([])
  expect(result.unmergeable).toEqual([{ path, reason }])
  expect(result.merged).toEqual(merged)
}

describe("mergeContent fields", () => {
  const base = tree()

  it("takes a field changed only in mine", () => {
    const mine = tree({ alice: player({ name: "Mine" }) })
    expectClean(merge({ base, mine, theirs: base }), mine)
  })

  it("takes a field changed only in theirs", () => {
    const theirs = tree({ alice: player({ name: "Theirs" }) })
    expectClean(merge({ base, mine: base, theirs }), theirs)
  })

  it("takes mine's value when both sides changed a field to the same value", () => {
    const mine = tree({ alice: player({ name: "Same" }) })
    const theirs = tree({ alice: player({ name: "Same" }) })
    expectClean(merge({ base, mine, theirs }), mine)
  })

  it("reports a conflict and keeps theirs when both sides changed a field differently", () => {
    const mine = tree({ alice: player({ name: "Mine" }) })
    const theirs = tree({ alice: player({ name: "Theirs" }) })
    const result = merge({ base, mine, theirs })

    expect(result.conflicts).toEqual([
      { path: ["players", "alice", "name"], mine: "Mine", theirs: "Theirs" },
    ])
    expect(result.unmergeable).toEqual([])
    expect(result.merged).toEqual(theirs)
  })

  it("merges edits of different fields of the same entity", () => {
    const mine = tree({ alice: player({ name: "Mine" }) })
    const theirs = tree({ alice: player({ tags: ["a", "b"] }) })
    expectClean(
      merge({ base, mine, theirs }),
      tree({ alice: player({ name: "Mine", tags: ["a", "b"] }) }),
    )
  })

  it("merges a field changed in a root field", () => {
    const mine = { ...base, title: "Mine" }
    const theirs = tree({ alice: player({ name: "Theirs" }) })
    expectClean(
      merge({ base, mine, theirs }),
      tree({ alice: player({ name: "Theirs" }) }, { title: "Mine" }),
    )
  })

  it("reports a conflict on a root field with the path of the field", () => {
    const result = merge({
      base,
      mine: { ...base, title: "Mine" },
      theirs: { ...base, title: "Theirs" },
    })
    expect(result.conflicts).toEqual([{ path: ["title"], mine: "Mine", theirs: "Theirs" }])
  })
})

describe("mergeContent localized fields", () => {
  const base = tree()

  it("merges different locales changed on each side without conflict", () => {
    const mine = tree({ alice: player({ greeting: { en: "Hi", de: "Hallo" } }) })
    const theirs = tree({ alice: player({ greeting: { en: "Hello", de: "Moin" } }) })
    const result = merge({ base, mine, theirs })

    expectClean(result, tree({ alice: player({ greeting: { en: "Hi", de: "Moin" } }) }))
    expect(result.merged.players.alice.greeting).toEqual({ en: "Hi", de: "Moin" })
  })

  it("reports one conflict with the locale as last path key for the same locale", () => {
    const mine = tree({ alice: player({ greeting: { en: "Hi", de: "Hallo" } }) })
    const theirs = tree({ alice: player({ greeting: { en: "Hey", de: "Hallo" } }) })
    const result = merge({ base, mine, theirs })

    expect(result.conflicts).toEqual([
      { path: ["players", "alice", "greeting", "en"], mine: "Hi", theirs: "Hey" },
    ])
    expect(result.unmergeable).toEqual([])
    expect(result.merged.players.alice.greeting).toEqual({ en: "Hey", de: "Hallo" })
  })

  it("reports only the conflicting locale when another locale merges", () => {
    const mine = tree({ alice: player({ greeting: { en: "Hi", de: "Moin" } }) })
    const theirs = tree({ alice: player({ greeting: { en: "Hey", de: "Hallo" } }) })
    const result = merge({ base, mine, theirs })

    expect(result.conflicts).toHaveLength(1)
    expect(result.merged.players.alice.greeting).toEqual({ en: "Hey", de: "Moin" })
  })

  it("takes a localized field changed only on one side", () => {
    const mine = tree({ alice: player({ greeting: { en: "Hi", de: "Moin" } }) })
    expectClean(merge({ base, mine, theirs: base }), mine)
    expectClean(merge({ base, mine: base, theirs: mine }), mine)
  })

  it("accepts equal edits of the same locale", () => {
    const mine = tree({ alice: player({ greeting: { en: "Hi", de: "Hallo" } }) })
    const theirs = tree({ alice: player({ greeting: { en: "Hi", de: "Hallo" } }) })
    expectClean(merge({ base, mine, theirs }), mine)
  })

  it("merges different locales added on each side when the base has no value", () => {
    const { greeting, ...withoutGreeting } = player()
    const base = tree({ alice: withoutGreeting })
    const mine = tree({ alice: player({ greeting: { en: "Hi" } }) })
    const theirs = tree({ alice: player({ greeting: { de: "Moin" } }) })

    expect(greeting).toBeDefined()
    expectClean(
      merge({ base, mine, theirs }),
      tree({ alice: player({ greeting: { en: "Hi", de: "Moin" } }) }),
    )
  })

  it("falls back to a whole-value conflict when a side is not a plain object", () => {
    const mine = tree({ alice: player({ greeting: "Hi" }) })
    const theirs = tree({ alice: player({ greeting: { en: "Hey", de: "Hallo" } }) })
    const result = merge({ base, mine, theirs })

    expect(result.conflicts).toEqual([
      { path: ["players", "alice", "greeting"], mine: "Hi", theirs: { en: "Hey", de: "Hallo" } },
    ])
    expect(result.merged).toEqual(theirs)
  })
})

describe("mergeContent lists", () => {
  const base = tree()

  it("reports one conflict for the whole list when both sides change it differently", () => {
    const mine = tree({ alice: player({ tags: ["a", "m"] }) })
    const theirs = tree({ alice: player({ tags: ["a", "t"] }) })
    const result = merge({ base, mine, theirs })

    expect(result.conflicts).toEqual([
      { path: ["players", "alice", "tags"], mine: ["a", "m"], theirs: ["a", "t"] },
    ])
    expect(result.unmergeable).toEqual([])
    expect(result.merged).toEqual(theirs)
  })

  it("takes a list changed only in mine", () => {
    const mine = tree({ alice: player({ tags: ["a", "m"] }) })
    expectClean(merge({ base, mine, theirs: base }), mine)
  })

  it("accepts equal list edits", () => {
    const mine = tree({ alice: player({ tags: ["x"] }) })
    const theirs = tree({ alice: player({ tags: ["x"] }) })
    expectClean(merge({ base, mine, theirs }), mine)
  })
})

describe("mergeContent created and deleted entities", () => {
  const base = tree()

  it("adds an entity created only in mine and keeps the rest of theirs", () => {
    const mine = tree({ alice: player(), bob: player({ name: "Bob" }) })
    const theirs = tree({ alice: player({ name: "Theirs" }) })
    expectClean(
      merge({ base, mine, theirs }),
      tree({ alice: player({ name: "Theirs" }), bob: player({ name: "Bob" }) }),
    )
  })

  it("keeps an entity created only in theirs", () => {
    const mine = tree({ alice: player({ name: "Mine" }) })
    const theirs = tree({ alice: player(), carol: player({ name: "Carol" }) })
    expectClean(
      merge({ base, mine, theirs }),
      tree({ alice: player({ name: "Mine" }), carol: player({ name: "Carol" }) }),
    )
  })

  it("deletes an entity deleted in mine when theirs is unchanged from base", () => {
    const result = merge({ base, mine: tree({}), theirs: base })
    expectClean(result, tree({}))
    expect(result.merged.players).not.toHaveProperty("alice")
  })

  it("keeps an entity deleted in theirs absent when mine is unchanged from base", () => {
    const result = merge({ base, mine: base, theirs: tree({}) })
    expectClean(result, tree({}))
    expect(result.merged.players).not.toHaveProperty("alice")
  })

  it("merges the same entity created on both sides with equal content", () => {
    const mine = tree({ alice: player(), bob: player({ name: "Bob" }) })
    const theirs = tree({ alice: player(), bob: player({ name: "Bob" }) })
    expectClean(merge({ base, mine, theirs }), mine)
  })

  it("is unmergeable when the same id is created with different content", () => {
    const mine = tree({ alice: player(), bob: player({ name: "Mine" }) })
    const theirs = tree({ alice: player(), bob: player({ name: "Theirs" }) })
    expectUnmergeable(
      merge({ base, mine, theirs }),
      ["players", "bob"],
      UNMERGEABLE_REASONS.createdOnBothSides,
      theirs,
    )
  })

  it("is unmergeable when mine deleted an entity that theirs changed", () => {
    const theirs = tree({ alice: player({ name: "Theirs" }) })
    expectUnmergeable(
      merge({ base, mine: tree({}), theirs }),
      ["players", "alice"],
      UNMERGEABLE_REASONS.deletedAndChanged,
      theirs,
    )
  })

  it("is unmergeable when theirs deleted an entity that mine changed", () => {
    const mine = tree({ alice: player({ name: "Mine" }) })
    const theirs = tree({})
    expectUnmergeable(
      merge({ base, mine, theirs }),
      ["players", "alice"],
      UNMERGEABLE_REASONS.deletedAndChanged,
      theirs,
    )
    expect(merge({ base, mine, theirs }).merged.players).not.toHaveProperty("alice")
  })

  it("merges an entity deleted on both sides cleanly", () => {
    expectClean(merge({ base, mine: tree({}), theirs: tree({}) }), tree({}))
  })
})

describe("mergeContent inherited keys as ids", () => {
  const base = tree()

  it.each(["constructor", "__proto__"])("adds a %s child created only in mine", (id) => {
    const bob = player({ name: "Bob" })
    const mine = tree({ alice: player(), [id]: bob })
    const result = merge({ base, mine, theirs: base })

    expect(result.conflicts).toEqual([])
    expect(result.unmergeable).toEqual([])
    expect(Object.getOwnPropertyDescriptor(result.merged.players, id).value).toEqual(bob)
  })

  it.each(["constructor", "__proto__"])("deletes a %s child deleted in mine", (id) => {
    const withChild = tree({ alice: player(), [id]: player({ name: "Bob" }) })
    const result = merge({ base: withChild, mine: base, theirs: withChild })

    expect(result.conflicts).toEqual([])
    expect(result.unmergeable).toEqual([])
    expect(Object.hasOwn(result.merged.players, id)).toBe(false)
    expect(Object.keys(result.merged.players)).toEqual(["template", "alice"])
  })
})

describe("mergeContent template checks", () => {
  const localTemplates = { ...templates, player: { fields: [{ id: "name" }] } }

  it("is unmergeable when mine changed a field missing from theirs' template", () => {
    const base = tree({ alice: { template: "player", name: "A", age: 1 } })
    const mine = tree({ alice: { template: "player", name: "A", age: 2 } })
    const theirs = tree({ alice: { template: "player", name: "A", age: 1 } })
    const result = merge({ base, mine, theirs, templates: localTemplates })

    expectUnmergeable(
      result,
      ["players", "alice", "age"],
      UNMERGEABLE_REASONS.fieldNotInTemplate,
      theirs,
    )
    expect(result.conflicts).toEqual([])
  })

  it("takes theirs for a field missing from the template that mine did not change", () => {
    const base = tree({ alice: { template: "player", name: "A", age: 1 } })
    const mine = tree({ alice: { template: "player", name: "Mine", age: 1 } })
    const theirs = tree({ alice: { template: "player", name: "A", age: 5 } })
    const result = merge({ base, mine, theirs, templates: localTemplates })

    expectClean(result, tree({ alice: { template: "player", name: "Mine", age: 5 } }))
  })

  it.each([
    ["localized", "greeting", { en: "Hi", de: "Hallo" }, { en: "Hello", de: "Hallo" }],
    ["geolocation", "position", { lat: 1, long: 2 }, { lat: 3, long: 2 }],
  ])(
    "is unmergeable when mine edited a removed %s field, keeping theirs",
    (_, id, baseValue, mineValue) => {
      const noField = { ...templates, player: { fields: [{ id: "name" }] } }
      const base = tree({ alice: { template: "player", name: "A", [id]: baseValue } })
      const mine = tree({ alice: { template: "player", name: "A", [id]: mineValue } })
      const result = merge({ base, mine, theirs: base, templates: noField })

      expectUnmergeable(
        result,
        ["players", "alice", id],
        UNMERGEABLE_REASONS.fieldNotInTemplate,
        base,
      )
      expect(result.conflicts).toEqual([])
      expect(result.merged.players.alice[id]).toEqual(baseValue)
    },
  )

  it.each([
    ["plain", "age", 1, 2],
    ["localized", "greeting", { en: "Hi", de: "Hallo" }, { en: "Hello", de: "Hallo" }],
    ["geolocation", "position", { lat: 1, long: 2 }, { lat: 3, long: 2 }],
  ])(
    "merges an equal change of a removed %s field cleanly next to an unrelated edit in theirs",
    (_, id, baseValue, changedValue) => {
      const noField = { ...templates, player: { fields: [{ id: "name" }] } }
      const entity = (name, value) => ({ template: "player", name, [id]: value })
      const base = tree({ alice: entity("A", baseValue) })
      const mine = tree({ alice: entity("A", changedValue) })
      const theirs = tree({ alice: entity("Theirs", structuredClone(changedValue)) })

      expectClean(
        merge({ base, mine, theirs, templates: noField }),
        tree({ alice: entity("Theirs", changedValue) }),
      )
    },
  )

  it("is unmergeable when the template differs and mine changed that subtree", () => {
    const base = tree()
    const mine = tree({ alice: player({ name: "Mine" }) })
    const theirs = tree({ alice: { template: "other", name: "Alice" } })
    expectUnmergeable(
      merge({ base, mine, theirs }),
      ["players", "alice"],
      UNMERGEABLE_REASONS.templateChanged,
      theirs,
    )
  })

  it("is unmergeable when mine changed the template and theirs equals base", () => {
    const base = tree()
    const mine = tree({ alice: { template: "other", name: "Alice" } })
    expectUnmergeable(
      merge({ base, mine, theirs: base }),
      ["players", "alice"],
      UNMERGEABLE_REASONS.templateChanged,
      base,
    )
  })

  it("leaves out a field missing from theirs' template of an entity created only in mine", () => {
    const base = tree()
    const mine = tree({ alice: player(), bob: { template: "player", name: "Bob", age: 3 } })
    const result = merge({ base, mine, theirs: base, templates: localTemplates })

    expectUnmergeable(
      result,
      ["players", "bob", "age"],
      UNMERGEABLE_REASONS.fieldNotInTemplate,
      tree({ alice: player(), bob: { template: "player", name: "Bob" } }),
    )
    expect(result.conflicts).toEqual([])
  })

  it("leaves out an entity created only in mine with a template theirs no longer has", () => {
    const base = tree()
    const mine = tree({ alice: player(), bob: { template: "removed", name: "Bob" } })
    const result = merge({ base, mine, theirs: base })

    expectUnmergeable(result, ["players", "bob"], UNMERGEABLE_REASONS.templateChanged, base)
    expect(result.merged.players).not.toHaveProperty("bob")
  })

  it.each([undefined, 42, null, ["player"]])(
    "leaves out an entity created only in mine with the non-string template %j",
    (template) => {
      const base = tree()
      const mine = tree({ alice: player(), bob: { template, name: "Bob" } })
      const result = merge({ base, mine, theirs: base })

      expectUnmergeable(result, ["players", "bob"], UNMERGEABLE_REASONS.templateChanged, base)
    },
  )

  it("finds the template of an entity created only in mine through the <id>/index key", () => {
    const base = tree()
    const mine = tree({ alice: player(), bob: { template: "section", name: "Bob" } })
    const result = merge({
      base,
      mine,
      theirs: base,
      templates: { ...templates, "section/index": templates.player },
    })

    expectClean(result, mine)
  })

  it.each(["constructor", "__proto__"])(
    "leaves out an entity created only in mine with the inherited template key %s",
    (template) => {
      const base = tree()
      const mine = tree({ alice: player(), bob: { template, name: "Bob" } })
      const result = merge({ base, mine, theirs: base })

      expectUnmergeable(result, ["players", "bob"], UNMERGEABLE_REASONS.templateChanged, base)
      expect(result.merged.players).not.toHaveProperty("bob")
    },
  )

  it("leaves out a nested child with a removed template of an entity created only in mine", () => {
    const base = tree()
    const mine = tree({
      alice: player(),
      bob: player({ name: "Bob", pet: { template: "removed", name: "Pet" } }),
    })
    const result = merge({ base, mine, theirs: base })

    expectUnmergeable(
      result,
      ["players", "bob", "pet"],
      UNMERGEABLE_REASONS.templateChanged,
      tree({ alice: player(), bob: player({ name: "Bob" }) }),
    )
    expect(result.merged.players.bob).not.toHaveProperty("pet")
  })

  it("checks a nested child of an entity created only in mine against theirs' templates", () => {
    const base = tree()
    const pet = { template: "other", name: "Pet", age: 1 }
    const mine = tree({ alice: player(), bob: player({ name: "Bob", pet }) })

    expectUnmergeable(
      merge({ base, mine, theirs: base }),
      ["players", "bob", "pet", "age"],
      UNMERGEABLE_REASONS.fieldNotInTemplate,
      tree({
        alice: player(),
        bob: player({ name: "Bob", pet: { template: "other", name: "Pet" } }),
      }),
    )
  })

  it("takes theirs when the template changed only in theirs", () => {
    const base = tree()
    const theirs = tree({ alice: { template: "other", name: "Alice" } })
    expectClean(merge({ base, mine: base, theirs }), theirs)
  })
})

describe("mergeContent untemplated entries", () => {
  const base = tree({ alice: player() }, { extra: { a: 1, b: { c: 2 } } })

  it("is unmergeable for an untemplated entry changed only in mine, keeping theirs", () => {
    const mine = { ...base, extra: { a: 2, b: { c: 2 } } }
    expectUnmergeable(
      merge({ base, mine, theirs: base }),
      ["extra"],
      UNMERGEABLE_REASONS.fieldNotInTemplate,
      base,
    )
  })

  it("takes an untemplated entry changed only in theirs", () => {
    const theirs = { ...base, extra: { a: 1, b: { c: 3 } } }
    expectClean(merge({ base, mine: base, theirs }), theirs)
  })

  it("accepts an equal change of an untemplated entry next to an unrelated edit in theirs", () => {
    const mine = { ...base, extra: { a: 9 } }
    const theirs = {
      ...tree({ alice: player({ name: "Theirs" }) }, { extra: { a: 9 } }),
    }
    expectClean(merge({ base, mine, theirs }), theirs)
  })

  it("is unmergeable for disjoint edits of an untemplated entry, keeping theirs", () => {
    const mine = { ...base, extra: { a: 2, b: { c: 2 } } }
    const theirs = { ...base, extra: { a: 1, b: { c: 3 } } }
    const result = merge({ base, mine, theirs })

    expectUnmergeable(result, ["extra"], UNMERGEABLE_REASONS.fieldNotInTemplate, theirs)
    expect(result.conflicts).toEqual([])
  })

  it("is unmergeable for an untemplated entry created only in mine, leaving it out", () => {
    const withoutExtra = tree()
    const mine = { ...withoutExtra, extra: { a: 1 } }
    const result = merge({ base: withoutExtra, mine, theirs: withoutExtra })

    expectUnmergeable(result, ["extra"], UNMERGEABLE_REASONS.fieldNotInTemplate, withoutExtra)
    expect(result.merged).not.toHaveProperty("extra")
  })
})

describe("mergeContent no changes in mine", () => {
  it("returns theirs, including keys theirs removed", () => {
    const base = tree({ alice: player({ extraKey: "x" }), bob: player() })
    const theirs = tree({ alice: player() })
    const result = merge({ base, mine: structuredClone(base), theirs })

    expectClean(result, theirs)
    expect(Object.keys(result.merged.players)).toEqual(["template", "alice"])
    expect(result.merged.players.alice).not.toHaveProperty("extraKey")
  })

  it("returns theirs when mine and base are both empty", () => {
    expectClean(merge({ base: undefined, mine: undefined, theirs: tree() }), tree())
  })
})

describe("mergeContent __proto__ keys", () => {
  it("keeps a __proto__ child of theirs as own key when mine changes another field", () => {
    const text = (name) =>
      `{"template":"root","title":"Title","players":{"template":"players",` +
      `"alice":${JSON.stringify(player({ name }))},` +
      `"__proto__":${JSON.stringify(player({ name: "Proto" }))}}}`

    const base = tree()
    const mine = tree({ alice: player({ name: "Mine" }) })
    const theirs = JSON.parse(text("Alice"))
    const result = merge({ base, mine, theirs })

    expect(result.conflicts).toEqual([])
    expect(result.unmergeable).toEqual([])
    expect(Object.hasOwn(result.merged.players, "__proto__")).toBe(true)
    expect(Object.getPrototypeOf(result.merged.players)).toBe(Object.prototype)
    expect(Object.keys(result.merged.players)).toEqual(["template", "alice", "__proto__"])
    expect(Object.getOwnPropertyDescriptor(result.merged.players, "__proto__").value.name).toBe(
      "Proto",
    )
    expect(result.merged.players.alice.name).toBe("Mine")
  })
})

describe("mergeContent immutability", () => {
  it("does not mutate an earlier result when it is used as input of a second merge", () => {
    const base = tree()
    const mine = tree({ alice: player({ name: "Mine", greeting: { en: "Hi", de: "Hallo" } }) })
    const theirs = tree({ alice: player({ greeting: { en: "Hello", de: "Moin" } }) })
    const first = merge({ base, mine, theirs })
    const snapshot = structuredClone(first.merged)

    expect(first.merged).not.toBe(mine)
    expect(first.merged).not.toBe(theirs)
    expect(first.merged.players.alice.greeting).toEqual({ en: "Hi", de: "Moin" })

    const newer = tree({ alice: player({ greeting: { en: "Hello", de: "Moin" }, tags: ["z"] }) })
    const second = merge({
      base: theirs,
      mine: deepFreeze(first.merged),
      theirs: newer,
    })

    expect(first.merged).toEqual(snapshot)
    expectClean(
      second,
      tree({ alice: player({ name: "Mine", greeting: { en: "Hi", de: "Moin" }, tags: ["z"] }) }),
    )
  })
})

describe("mergeContent load", () => {
  it("merges about 2000 entities quickly", () => {
    const build = (variant) => {
      const players = {}
      for (let i = 0; i < 2000; i++) {
        players[`p${i}`] = player({ name: `Name ${i}` })
      }
      if (variant === "mine") {
        players.p0 = player({ name: "Mine" })
        players.p1999 = player({ greeting: { en: "Hi", de: "Hallo" } })
      }
      if (variant === "theirs") {
        players.p1000 = player({ name: "Theirs" })
        players.p1999 = player({ greeting: { en: "Hello", de: "Moin" } })
      }
      return tree(players)
    }
    const base = build("base")
    const mine = build("mine")
    const theirs = build("theirs")

    const result = merge({ base, mine, theirs })

    expect(result.conflicts).toEqual([])
    expect(result.unmergeable).toEqual([])
    expect(Object.keys(result.merged.players)).toHaveLength(2001)
    expect(result.merged.players.p0.name).toBe("Mine")
    expect(result.merged.players.p1000.name).toBe("Theirs")
    expect(result.merged.players.p1999.greeting).toEqual({ en: "Hi", de: "Moin" })
  })
})
