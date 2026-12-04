import { createNextState } from "@reduxjs/toolkit"
import isPlainObject from "lodash/isPlainObject"
import * as utils from "./index"

export function resolveTemplates(unresolved, customTypes = {}) {
  return createNextState(unresolved, (draft) => resolveCustomTypes(unresolved, draft, customTypes))
}

export function fixContentTree(content, templates) {
  return createNextState(content, (draft) => fixContent(content, draft, templates))
}

function resolveCustomTypes(templates, draft, customTypes = {}) {
  Object.entries(templates).forEach(([templateId, { fields = [] }]) => {
    fields.forEach((field, index) => {
      const customType = customTypes[field.type]
      if (customType) {
        draft[templateId].fields[index] = {
          ...customType,
          ...field,
          type: customType.type,
        }
      }
    })
  })
}

function fixContent(content, draft, templates) {
  const { template, ...allEntries } = content
  const { fields = [], fixedChildren = [], children = [] } = utils.getTemplate(template, templates)

  // fix invalid fields
  fields.forEach((field) => {
    if (!utils.isValidField(content[field.id], field)) {
      if (utils.isLocalizedField(field)) {
        draft[field.id] = {}
        for (const locale of field.localization) {
          const originalValue = content[field.id] && content[field.id][locale]
          if (utils.isValidFieldValue(originalValue, field)) {
            draft[field.id][locale] = originalValue
          } else {
            draft[field.id][locale] = utils.createFieldValue(field)
          }
        }
      } else {
        draft[field.id] = utils.createFieldValue(field)
      }
    }
  })

  // fix fixedChildren
  fixedChildren.forEach((child) => {
    if (!isPlainObject(content[child.id])) {
      draft[child.id] = utils.createChildValue(child.template, templates)
    } else {
      fixContent(content[child.id], draft[child.id], templates)
    }
  })

  // fix additional children
  const namedEntries = [...fields, ...fixedChildren].map(({ id }) => id)
  const additionalChildIds = Object.keys(allEntries).filter((id) => !namedEntries.includes(id))
  additionalChildIds.forEach((id) => {
    const child = content[id]

    if (utils.isUntemplatedEntry(child)) {
      // leave children without a template untouched, they are not managed by the ACMS UI
      return
    }

    if (!isPlainObject(child) || !children.includes(child.template)) {
      // delete children with invalid template
      delete draft[id]
    } else {
      fixContent(child, draft[id], templates)
    }
  })
}
