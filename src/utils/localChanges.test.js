import { describe, expect, it } from "vitest"
import { listLocalChanges } from "./localChanges"

function deepFreeze(value) {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value)
    Object.values(value).forEach(deepFreeze)
  }
  return value
}

function player(overrides = {}) {
  return {
    template: "player",
    name: "Alice",
    tags: ["a"],
    greeting: { en: "Hi", de: "Hallo" },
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

// runs listLocalChanges on deep-frozen inputs and verifies that they are not changed
function list(base, mine) {
  const snapshots = structuredClone({ base, mine })
  deepFreeze(base)
  deepFreeze(mine)
  const result = listLocalChanges(base, mine)
  expect(structuredClone({ base, mine })).toEqual(snapshots)
  return result
}

describe("listLocalChanges", () => {
  it("returns one entry for a changed field and none for unchanged fields", () => {
    const base = tree()
    const mine = tree({ alice: player({ name: "Mine" }) })

    expect(list(base, mine)).toEqual([
      { path: ["players", "alice", "name"], before: "Alice", after: "Mine" },
    ])
  })

  it("returns one entry per changed field", () => {
    const base = tree()
    const mine = tree({ alice: player({ name: "Mine" }) }, { title: "New" })

    expect(list(base, mine)).toEqual([
      { path: ["title"], before: "Title", after: "New" },
      { path: ["players", "alice", "name"], before: "Alice", after: "Mine" },
    ])
  })

  it("reports a changed localized field once as a whole", () => {
    const base = tree()
    const mine = tree({ alice: player({ greeting: { en: "Yo", de: "Moin" } }) })

    expect(list(base, mine)).toEqual([
      {
        path: ["players", "alice", "greeting"],
        before: { en: "Hi", de: "Hallo" },
        after: { en: "Yo", de: "Moin" },
      },
    ])
  })

  it("reports a changed list once as a whole", () => {
    const base = tree()
    const mine = tree({ alice: player({ tags: ["a", "b"] }) })

    expect(list(base, mine)).toEqual([
      { path: ["players", "alice", "tags"], before: ["a"], after: ["a", "b"] },
    ])
  })

  it("reports a created entity as one entry with the whole subtree", () => {
    const base = tree()
    const bob = player({ name: "Bob" })
    const mine = tree({ alice: player(), bob })

    expect(list(base, mine)).toEqual([{ path: ["players", "bob"], before: undefined, after: bob }])
  })

  it("reports a deleted entity as one entry without entries for its children", () => {
    const base = tree()
    const mine = tree({})
    const result = list(base, mine)

    expect(result).toEqual([{ path: ["players", "alice"], before: player(), after: undefined }])
    expect(result).toHaveLength(1)
  })

  it.each(["constructor", "__proto__"])("reports a created %s child", (id) => {
    const bob = player({ name: "Bob" })
    const mine = tree({ alice: player(), [id]: bob })

    expect(list(tree(), mine)).toEqual([{ path: ["players", id], before: undefined, after: bob }])
  })

  it.each(["constructor", "__proto__"])("reports a deleted %s child", (id) => {
    const bob = player({ name: "Bob" })
    const base = tree({ alice: player(), [id]: bob })

    expect(list(base, tree())).toEqual([{ path: ["players", id], before: bob, after: undefined }])
  })

  it("reports an untemplated entry as one whole value", () => {
    const base = tree(undefined, { extra: { a: 1, b: 2 } })
    const mine = tree(undefined, { extra: { a: 1, b: 3 } })

    expect(list(base, mine)).toEqual([
      { path: ["extra"], before: { a: 1, b: 2 }, after: { a: 1, b: 3 } },
    ])
  })

  it("reports a template change of an existing entity as one entry for the subtree", () => {
    const base = tree()
    const alice = { template: "other", name: "Alice" }
    const mine = tree({ alice })

    expect(list(base, mine)).toEqual([
      { path: ["players", "alice"], before: player(), after: alice },
    ])
  })

  it("reports a created field", () => {
    const base = tree()
    const mine = tree({ alice: player({ nickname: "Al" }) })

    expect(list(base, mine)).toEqual([
      { path: ["players", "alice", "nickname"], before: undefined, after: "Al" },
    ])
  })

  it("returns an empty list for equal trees", () => {
    expect(list(tree(), tree())).toEqual([])
  })

  it("returns an empty list for the same tree", () => {
    const base = tree()
    expect(list(base, base)).toEqual([])
  })
})
