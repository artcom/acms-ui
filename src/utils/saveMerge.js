import isEqual from "lodash/isEqual"
import isPlainObject from "lodash/isPlainObject"
import * as utils from "./index"
import { fixContentTree } from "./content"
import { listLocalChanges } from "./localChanges"
import { UNMERGEABLE_REASONS, mergeContent } from "./merge"

export const CHOICES = Object.freeze({ mine: "mine", theirs: "theirs" })

/*
  Merges my edits (`changed`, made on top of `original` with `templates`) onto the newest content
  (`theirsOriginal` with `theirTemplates`).

  Both sides are fixed like `loadData` does: `changed` was fixed against `templates` when it was
  loaded, so the base is fixed the same way and fixer noise is not counted as my change. Theirs is
  fixed against their templates. The fixer re-adds a field they deleted with its default, so
  `mergeContent` cannot see the deletion: it is detected on the raw trees (`findDeletedFields`) and
  reported as `deletedAndChanged` when I edited that field.

  Returns `{ merged, conflicts, unmergeable, changes }`, `changes` lists my changes against the
  fixed base. The inputs are never written to.
*/
export function prepareMerge({ original, changed, templates, theirsOriginal, theirTemplates }) {
  const base = fixContentTree(original, templates)
  const theirs = fixContentTree(theirsOriginal, theirTemplates)
  const changes = listLocalChanges(base, changed)
  const { merged, conflicts, unmergeable } = mergeContent({
    base,
    mine: changed,
    theirs,
    templates: theirTemplates,
  })
  const deleted = findDeletedFields(changes, original, theirsOriginal).filter(
    ({ path }) => !unmergeable.some((entry) => isPrefix(entry.path, path)),
  )

  return { merged, conflicts, unmergeable: [...unmergeable, ...deleted], changes }
}

/*
  Returns an unmergeable entry for each change of a field that is in the raw `original` but not in
  the raw `theirsOriginal`. Changes are walked per field, so the parent of a change path is the
  entity. Deleted entities stay with `mergeContent`, and a change that removes the field is skipped.
*/
function findDeletedFields(changes, original, theirsOriginal) {
  return changes
    .filter(({ path, after }) => {
      if (after === undefined || path.length === 0) {
        return false
      }

      const parentPath = path.slice(0, -1)
      const key = path[path.length - 1]
      const originalParent = getAtPath(original, parentPath)
      const theirsParent = getAtPath(theirsOriginal, parentPath)

      return (
        isPlainObject(originalParent) &&
        isPlainObject(theirsParent) &&
        Object.hasOwn(originalParent, key) &&
        !Object.hasOwn(theirsParent, key) &&
        !isEntity(originalParent[key])
      )
    })
    .map(({ path }) => ({ path, reason: UNMERGEABLE_REASONS.deletedAndChanged }))
}

function isEntity(value) {
  return isPlainObject(value) && !utils.isUntemplatedEntry(value)
}

function isPrefix(prefix, path) {
  return prefix.length <= path.length && prefix.every((key, index) => key === path[index])
}

/*
  Applies the choices (by conflict index) to `merged`, which holds theirs' value at every conflict.
  "mine" writes my value there (`undefined` removes the key), "theirs" keeps it. Any other choice
  throws. `merged` is not written to; untouched subtrees are shared with it by reference.
*/
export function applyChoices(merged, conflicts, choices) {
  return conflicts.reduce((content, { path, mine }, index) => {
    const choice = choices[index]

    if (choice === CHOICES.theirs) {
      return content
    }

    if (choice === CHOICES.mine) {
      return setAtPath(content, path, mine)
    }

    throw new Error(`Missing choice for conflict at ${JSON.stringify(path)}`)
  }, merged)
}

/*
  Fixes the merged content against their templates and reports my changes the fixer would drop.
  Returns `{ content, dropped }`, the caller must not save `content` while `dropped` is not empty.
*/
export function finalizeMerge(merged, templates, changes) {
  const content = fixContentTree(merged, templates)
  return { content, dropped: findDroppedChanges(merged, content, changes) }
}

/*
  Returns the changes whose value in `merged` is not fully kept in `fixed`. Values the fixer only
  adds (a new field of a template) do not count, removed or replaced values do.
*/
export function findDroppedChanges(merged, fixed, changes) {
  return changes.filter(({ path }) => !isKept(getAtPath(merged, path), getAtPath(fixed, path)))
}

function isKept(before, after) {
  if (!isPlainObject(before)) {
    return isEqual(before, after)
  }

  return (
    isPlainObject(after) &&
    Object.keys(before).every((key) => isKept(utils.getOwn(before, key), utils.getOwn(after, key)))
  )
}

function getAtPath(content, path) {
  return path.reduce(
    (value, key) => (isPlainObject(value) ? utils.getOwn(value, key) : undefined),
    content,
  )
}

function setAtPath(node, path, value) {
  if (path.length === 0) {
    return value
  }

  const [key, ...rest] = path
  const copy = isPlainObject(node) ? { ...node } : {}
  const child = isPlainObject(node) ? utils.getOwn(node, key) : undefined
  const next = setAtPath(child, rest, value)

  if (next === undefined) {
    delete copy[key]
  } else {
    setOwn(copy, key, next)
  }

  return copy
}

// plain assignment would drop a "__proto__" key instead of creating an own property
function setOwn(object, key, value) {
  Object.defineProperty(object, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  })
}
