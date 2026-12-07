import isEqual from "lodash/isEqual"
import isPlainObject from "lodash/isPlainObject"
import uniq from "lodash/uniq"
import * as utils from "./index"

/*
  Lists the local changes of `mine` compared to `base` as `[{ path, before, after }]`.

  Without templates, values are classified by shape: an entity is a plain object with a template.
  Entities with the same template on both sides are walked, every other differing value (a field,
  a whole localized field, an untemplated entry, a created, deleted or re-templated entity) gives
  one entry. `undefined` means absent. The inputs are never written to.
*/
export function listLocalChanges(base, mine) {
  const changes = []
  collectChanges(base, mine, [], changes)
  return changes
}

function collectChanges(base, mine, path, changes) {
  if (isEqual(base, mine)) {
    return
  }

  if (isEntity(base) && isEntity(mine) && base.template === mine.template) {
    const keys = uniq([...Object.keys(mine), ...Object.keys(base)]).filter(
      (key) => key !== "template",
    )

    keys.forEach((key) =>
      collectChanges(utils.getOwn(base, key), utils.getOwn(mine, key), [...path, key], changes),
    )
  } else {
    changes.push({ path, before: base, after: mine })
  }
}

// a plain object with a template; localized values and other untemplated objects are not
export function isEntity(value) {
  return isPlainObject(value) && !utils.isUntemplatedEntry(value)
}
