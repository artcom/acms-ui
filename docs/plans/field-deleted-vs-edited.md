# Plan: remotely deleted field that I edited is a conflict (issue #46)

## Context and goal
- Spec: `docs/plans/field-deleted-vs-edited.spec.md` (option 1: fallback dialog).
- Cause: `prepareMerge` (`src/utils/saveMerge.js:21`) fixes theirs via `fixContentTree`, re-adding the deleted field's default.
- `mergeContent` then sees theirs equal base or mine, and merges silently.
- Goal: detect the deletion on raw trees, report `deletedAndChanged`, no PUT.
- No CLAUDE.md and no `.claude/rules/` exist in this worktree; no extra constraints.

## Acceptance criteria
1. Theirs removed `x`, I edited `x` (string, number, boolean, enum, localized) gives `unmergeable` with `deletedAndChanged` at `x`'s path.
2. Same when my new value equals the template default.
3. Same when my old value equals the template default.
4. Theirs removed `x`, I changed only another field: `unmergeable` empty, `x` merged back as default.
5. Both changed `x` differently gives a conflict; only theirs changed `x` gives a clean merge, as today.
6. `x` absent in raw original and raw theirs adds no entry, never blocks.
7. Deleted, renamed and retyped nodes keep their current entries and reasons, with no duplicate entry.
8. Flow: fallback dialog with reason "Someone else deleted this, and you edited it", no PUT, state unchanged.
9. Existing tests unchanged and green: `npx vitest run`.

## Design
- Verified: `listLocalChanges` (`src/utils/localChanges.js:20`) walks only entities with equal templates.
- A localized field (plain object without `template`) is therefore one change at field level; locale paths never occur.
- So the change path's last key is the field key; its parent path is the entity path.
- New helper in `saveMerge.js`: `findDeletedFields(changes, original, theirsOriginal)`, using `utils.getOwn`.
- For each change with `after !== undefined`: take the parent entity at `path.slice(0, -1)` in both raw trees.
- Both parents must be plain objects; the key must be own in raw original and not own in raw theirs.
- Skip when the raw original value is a templated entity: node deletion stays with `mergeContent`.
- Skip when `mergeContent`'s `unmergeable` already holds a path that is prefix of, or equal to, the change path.
- Append `{ path, reason: UNMERGEABLE_REASONS.deletedAndChanged }`; import the constant from `./merge`.
- `reasonsForUnmergeable` (`changeReasons.js:23`) maps it via prefix match; `after !== undefined` gives "deleted by them". No change needed.
- Cost: one pass over `changes`, each O(path depth); no requests.
- Alternative rejected: stop the fixer from re-adding fields; spec forbids touching `fixContentTree`.

## Implementation steps
1. Add failing cases to `src/utils/saveMerge.test.js` in `describe("prepareMerge")`; use a template with boolean, enum and string fields.
2. Cases: plain string, boolean mine-equals-default, boolean base-equals-default, enum, localized, untouched field, absent-in-both, both-changed conflict, only-theirs-changed.
3. Add the flow test in `src/actions/saveFlow.test.js` next to "with an unmergeable change" (line 529): `pushCommit` with a field omitted from `a`.
4. Flow assertions: `mergeDialog.type` is `fallback`, reasons all "deleted this", `server.put` not called.
5. Implement `findDeletedFields` and call it in `prepareMerge` after `listLocalChanges`.
6. Update the `prepareMerge` doc comment: raw trees detect deletions the fixer hides.
7. Run `npx vitest run`, then lint if configured.

## Risks and open questions
- Raw `original` may lack `x` because the loaded content was old and the fixer added it; criterion 6 covers it.
- If `changed` has a templated child under a parent where theirs lacks a plain key, the skip rule avoids a double report.
- Open: does the UI allow deleting a plain field (`after === undefined`)? Assumed no; such changes are skipped.
