import get from "lodash/get"
import isPlainObject from "lodash/isPlainObject"
import startCase from "lodash/startCase"

import * as utils from "./index"

const getEntity = (content, path) => (path.length === 0 ? content : get(content, path))

// the template of the entity at `path`, or undefined when the content holds no templated entity
function templateAt(content, templates, path) {
  const entity = getEntity(content, path)
  return isPlainObject(entity) && typeof entity.template === "string"
    ? utils.getTemplate(entity.template, templates)
    : undefined
}

/*
  Describes a content path the way the page shows it. Returns `{ labels, field }`:
  - `labels`: one per path segment, the `name` of a field or fixed child in its template,
    otherwise the id in words (so also for a segment the content does not hold)
  - `field`: the template's definition of the value at the path, undefined when there is none. A
    locale below a localized field gives that field.
*/
export function describePath(content, templates, path) {
  const labels = path.map((key, index) => {
    const template = templateAt(content, templates, path.slice(0, index))
    const entry =
      template &&
      (template.fields.find(({ id }) => id === key) ??
        template.fixedChildren.find(({ id }) => id === key))

    return entry?.name || startCase(key)
  })

  return { labels, field: fieldAt(content, templates, path) }
}

function fieldAt(content, templates, path) {
  const find = (parentPath, id) =>
    templateAt(content, templates, parentPath)?.fields.find((field) => field.id === id)

  const direct = find(path.slice(0, -1), path.at(-1))
  if (direct || path.length < 2) {
    return direct
  }

  const parent = find(path.slice(0, -2), path.at(-2))
  return parent && utils.isLocalizedField(parent) ? parent : undefined
}

export const pathLabels = (content, templates, path) =>
  describePath(content, templates, path).labels
