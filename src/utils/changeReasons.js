import { UNMERGEABLE_REASONS } from "./merge"

const REASON_TEXT = {
  [UNMERGEABLE_REASONS.createdOnBothSides]: "Someone else created it too",
  [UNMERGEABLE_REASONS.deletedAndChanged]: "Deleted by one of you, edited by the other",
  [UNMERGEABLE_REASONS.fieldNotInTemplate]: "This field no longer exists",
  [UNMERGEABLE_REASONS.templateChanged]: "Its type was changed by someone else",
}

export const REASON_DROPPED = "This value is no longer allowed"
export const REASON_MOVED = "The content was moved to another place"
export const REASON_FINE = "No problem on its own"

const isPrefix = (prefix, path) =>
  prefix.length <= path.length && prefix.every((k, i) => k === path[i])

/*
  The reason per change (same order as `changes`) why the save stopped, in plain words.
  `unmergeable` is the `[{ path, reason }]` list of `mergeContent`, an entry covers every change
  below its path and every change above it.
*/
export function reasonsForUnmergeable(changes, unmergeable) {
  return changes.map(({ path }) => {
    const hit = unmergeable.find(
      (entry) => isPrefix(entry.path, path) || isPrefix(path, entry.path),
    )
    return hit ? (REASON_TEXT[hit.reason] ?? REASON_FINE) : REASON_FINE
  })
}

// `dropped` holds the changes (by reference) the template of the newest content no longer allows
export function reasonsForDropped(changes, dropped) {
  return changes.map((change) => (dropped.includes(change) ? REASON_DROPPED : REASON_FINE))
}

export function reasonsForMovedContent(changes) {
  return changes.map(() => REASON_MOVED)
}
