import isEqual from "lodash/isEqual"
import isPlainObject from "lodash/isPlainObject"
import uniq from "lodash/uniq"
import * as utils from "./index"

export const UNMERGEABLE_REASONS = Object.freeze({
  createdOnBothSides: "createdOnBothSides",
  deletedAndChanged: "deletedAndChanged",
  fieldNotInTemplate: "fieldNotInTemplate",
  templateChanged: "templateChanged",
})

/*
  Merges the local edits (`mine`, made on top of `base`) onto newer content (`theirs`), field by
  field. Templates are always resolved from `theirs`.

  Returns `{ merged, conflicts, unmergeable }`:
  - `conflicts`: `[{ path, mine, theirs }]` for values changed differently on both sides,
    `merged` keeps theirs' value there
  - `unmergeable`: `[{ path, reason }]` for structural clashes, `merged` keeps theirs' subtree there

  A value of `undefined` means absent. The inputs are never written to; unchanged subtrees of
  `merged` are shared with them by reference.
*/
export function mergeContent({ base, mine, theirs, templates }) {
  const context = { templates, conflicts: [], unmergeable: [] }
  const merged = mergeEntity(base, mine, theirs, [], context)

  return { merged, conflicts: context.conflicts, unmergeable: context.unmergeable }
}

function mergeEntity(base, mine, theirs, path, context) {
  if (isEqual(mine, base)) {
    return theirs
  }

  if (base === undefined && theirs === undefined) {
    return mergeCreatedEntity(mine, path, context)
  }

  if (mine === undefined && isEqual(theirs, base)) {
    return undefined
  }

  if (isEqual(mine, theirs)) {
    return mine
  }

  if (base === undefined) {
    return unmergeable(UNMERGEABLE_REASONS.createdOnBothSides, theirs, path, context)
  }

  if (mine === undefined || theirs === undefined) {
    return unmergeable(UNMERGEABLE_REASONS.deletedAndChanged, theirs, path, context)
  }

  if (!isPlainObject(mine) || !isPlainObject(theirs) || mine.template !== theirs.template) {
    return unmergeable(UNMERGEABLE_REASONS.templateChanged, theirs, path, context)
  }

  return mergeEntries(isPlainObject(base) ? base : {}, mine, theirs, path, context)
}

// walks an entity created only in mine against theirs' templates, keeping what they still allow
function mergeCreatedEntity(mine, path, context) {
  if (!isPlainObject(mine) || !hasTemplate(mine.template, context.templates)) {
    return unmergeable(UNMERGEABLE_REASONS.templateChanged, undefined, path, context)
  }

  return mergeEntries({}, mine, { template: mine.template }, path, context)
}

// looks up a template like utils.getTemplate, but ignores inherited keys such as "constructor"
function hasTemplate(id, templates) {
  const has = (key) => templates != null && Object.hasOwn(templates, key) && Boolean(templates[key])
  return has(id) || has(`${id}/index`)
}

function mergeEntries(base, mine, theirs, path, context) {
  const { fields } = utils.getTemplate(theirs.template, context.templates)
  const fieldsById = new Map(fields.map((field) => [field.id, field]))
  const keys = uniq([...Object.keys(theirs), ...Object.keys(mine), ...Object.keys(base)])
  const merged = {}

  keys.forEach((key) => {
    const value =
      key === "template"
        ? theirs.template
        : mergeEntry(
            fieldsById.get(key),
            getOwn(base, key),
            getOwn(mine, key),
            getOwn(theirs, key),
            [...path, key],
            context,
          )

    if (value !== undefined) {
      setOwn(merged, key, value)
    }
  })

  return merged
}

// reads an own property only, so keys such as "constructor" or "__proto__" are not inherited
export function getOwn(object, key) {
  return Object.hasOwn(object, key) ? object[key] : undefined
}

// plain assignment would drop a "__proto__" key from JSON instead of creating an own property
function setOwn(object, key, value) {
  Object.defineProperty(object, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  })
}

function mergeEntry(field, base, mine, theirs, path, context) {
  const values = [base, mine, theirs]

  if (field && utils.isLocalizedField(field)) {
    return mergeLocalizedField(base, mine, theirs, path, context)
  }

  if (field) {
    return mergeValue(base, mine, theirs, path, context)
  }

  if (values.some((value) => isPlainObject(value) && value.template !== undefined)) {
    return mergeEntity(base, mine, theirs, path, context)
  }

  // the UI never edits untemplated entries, so a change by mine is not merged, whatever its shape
  if (isEqual(mine, base) || isEqual(mine, theirs)) {
    return theirs
  }

  return unmergeable(UNMERGEABLE_REASONS.fieldNotInTemplate, theirs, path, context)
}

function mergeLocalizedField(base, mine, theirs, path, context) {
  const resolved = resolveValue(base, mine, theirs)
  if (resolved) {
    return resolved.value
  }

  const baseLocales = base === undefined ? {} : base
  if (![baseLocales, mine, theirs].every(isPlainObject)) {
    return conflict(mine, theirs, path, context)
  }

  const locales = uniq([...Object.keys(theirs), ...Object.keys(mine), ...Object.keys(baseLocales)])
  const merged = {}

  locales.forEach((locale) => {
    const value = mergeValue(
      getOwn(baseLocales, locale),
      getOwn(mine, locale),
      getOwn(theirs, locale),
      [...path, locale],
      context,
    )

    if (value !== undefined) {
      setOwn(merged, locale, value)
    }
  })

  return merged
}

function mergeValue(base, mine, theirs, path, context) {
  const resolved = resolveValue(base, mine, theirs)
  return resolved ? resolved.value : conflict(mine, theirs, path, context)
}

function resolveValue(base, mine, theirs) {
  if (isEqual(mine, base)) {
    return { value: theirs }
  }

  if (isEqual(theirs, base) || isEqual(mine, theirs)) {
    return { value: mine }
  }

  return null
}

function conflict(mine, theirs, path, context) {
  context.conflicts.push({ path, mine, theirs })
  return theirs
}

function unmergeable(reason, theirs, path, context) {
  context.unmergeable.push({ path, reason })
  return theirs
}
