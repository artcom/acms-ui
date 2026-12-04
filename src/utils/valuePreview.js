import isEqual from "lodash/isEqual"
import startCase from "lodash/startCase"

import { enumOptions } from "./enumOptions"

export const PREVIEW_LIMIT = 200

/*
  Turns a content value into display text for the merge dialogs and cuts it to `limit` characters.

  Returns `{ text, fullText, isTruncated }`: strings are shown as they are, `undefined` as
  "(not set)", booleans as Yes/No, a geolocation as a sentence, every other value as indented JSON.
*/
export function truncateValue(value, limit = PREVIEW_LIMIT) {
  const fullText = toText(value)
  const isTruncated = fullText.length > limit

  return { text: isTruncated ? `${fullText.slice(0, limit)}…` : fullText, fullText, isTruncated }
}

// "a / name" becomes "A › Name", the way the page shows ids
export function formatPath(path) {
  return path.map((key) => startCase(key)).join(" › ")
}

const isGeolocation = (value) =>
  typeof value === "object" &&
  value !== null &&
  Object.keys(value).length === 2 &&
  typeof value.lat === "number" &&
  typeof value.long === "number"

// only structures without a plain-words form are shown as JSON, those need a monospace font
export function isCodeValue(value) {
  return typeof value === "object" && value !== null && !isGeolocation(value)
}

function toText(value) {
  if (value === undefined) {
    return "(not set)"
  }

  if (typeof value === "string") {
    return value
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No"
  }

  if (isGeolocation(value)) {
    return `Latitude ${value.lat}, longitude ${value.long}`
  }

  return JSON.stringify(value, null, 2)
}

// the name the page shows for an enum value, the value itself for anything else
export function displayValue(value, field) {
  if (field?.type === "enum" && Array.isArray(field.values)) {
    return enumOptions(field.values).find((option) => isEqual(option.value, value))?.name ?? value
  }
  return value
}
