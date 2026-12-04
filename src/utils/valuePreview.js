import startCase from "lodash/startCase"

export const PREVIEW_LIMIT = 200

/*
  Turns a content value into display text for the merge dialogs and cuts it to `limit` characters.

  Returns `{ text, fullText, isTruncated }`: strings are shown as they are, `undefined` as
  "(not set)", every other value as indented JSON.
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

function toText(value) {
  if (value === undefined) {
    return "(not set)"
  }

  if (typeof value === "string") {
    return value
  }

  return JSON.stringify(value, null, 2)
}
