import get from "lodash/get"
import isPlainObject from "lodash/isPlainObject"
import startCase from "lodash/startCase"

import * as utils from "./index"

/*
  The labels of a content path, as the page shows them: the `name` of a field or fixed child in
  its template, otherwise the id in words. A key below a localized field is the locale. Returns one
  label per path segment, a segment the content does not hold gets the id in words.
*/
export function pathLabels(content, templates, path) {
  return path.map((key, index) => {
    const parent = index === 0 ? content : get(content, path.slice(0, index))
    if (!isPlainObject(parent) || typeof parent.template !== "string") {
      return startCase(key)
    }

    const template = utils.getTemplate(parent.template, templates)
    const field = template.fields.find(({ id }) => id === key)
    const fixedChild = template.fixedChildren.find(({ id }) => id === key)

    return (field ?? fixedChild)?.name || startCase(key)
  })
}
