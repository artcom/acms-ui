# Plan: Field-level merge of content trees

Spec: [field-level-merge.spec.md](field-level-merge.spec.md). Ticket: artcom/acms-ui#36, tracking artcom/acms-compose#1.

## Context and goal

- Before saving, Save must merge a tab's edits onto newer server content.
- This ticket adds only the pure functions; wiring into Save is #37.
- `mergeContent({ base, mine, theirs, templates })` returns `{ merged, conflicts, unmergeable }`.
- `listLocalChanges(base, mine)` returns `[{ path, before, after }]`.
- No repo `CLAUDE.md` or `.claude/rules/`; Prettier and ESLint (`npm run lint`, `npm run format`) apply.

## Acceptance criteria

Merge rules (`src/utils/merge.test.js`):

1. Field changed only in mine: `merged` has mine's value, `conflicts` is empty.
2. Field changed only in theirs: `merged` has theirs' value.
3. Field changed to the same value on both sides: mine's value, no conflict.
4. Field changed differently on both sides: conflict `{ path, mine, theirs }`, and `merged` keeps theirs' value.
5. Localized field with different locales changed on each side: both edits merged, no conflict.
6. Localized field with the same locale changed differently: one conflict, path ends in that locale.
7. Both sides change an array field differently: one conflict, path ends at the field.
8. Entity created only in mine is added; entity created only in theirs is kept.
9. Entity deleted in mine, theirs' subtree unchanged from base: the entity is absent.
10. Entity deleted in theirs, mine's subtree unchanged from base: the entity stays absent.
11. Same id created on both sides with equal content merges cleanly; with different content it is `unmergeable`.
12. Entity deleted on one side and changed on the other: `unmergeable` (one test per direction).
13. Field changed in mine but missing from theirs' template: `unmergeable`.
14. Entity template differs between mine and theirs, and mine changed that subtree: `unmergeable`.
15. Untemplated entries follow rules 1–4 as whole values.

Failed-when guards:

16. Inputs are deep-frozen and also compared to `structuredClone` snapshots; neither check shows a change.
17. Every clean-merge test asserts `conflicts` and `unmergeable` are `[]`.
18. Every unmergeable test asserts a non-empty `unmergeable` with the expected `path` and `reason`.
19. Rule 5 asserts the merged locale object, not a conflict.
20. When `mine` deep-equals `base`, `merged` deep-equals `theirs`, including keys theirs removed.

`listLocalChanges` (`src/utils/localChanges.test.js`):

21. Changed field: `{ path, before, after }`; unchanged fields produce no entry.
22. Created entity: one entry with `before: undefined` and the whole subtree as `after`.
23. Deleted entity: one entry with `after: undefined` and no entries for its children.
24. Equal trees give `[]`, and inputs are not mutated.

Unchanged and load:

25. `src/utils/index.js` and `src/actions/*` have no diff, and the existing `npm test` suite passes.
26. Sanity test: a generated tree of about 2,000 entities merges within Vitest's default timeout.

## Design

### Files

- `src/utils/merge.js` (new) exports `mergeContent` and `UNMERGEABLE_REASONS`.
- `src/utils/localChanges.js` (new) exports `listLocalChanges`.
- Imports follow `src/utils/files.js`: `lodash/isEqual`, `lodash/isPlainObject`, `lodash/uniq`, `* as utils from "./index"`.
- Only `utils.getTemplate`, `utils.isLocalizedField` and `utils.isUntemplatedEntry` are read from `src/utils/index.js`.

### Data shapes

- `path`: an array of keys from the content root, for example `["players", "alice", "greeting", "en"]`.
- `path` never contains `"template"`; the root path is `[]`.
- `conflicts`: `[{ path, mine, theirs }]`.
- `unmergeable`: `[{ path, reason }]`.
- `reason` is one of `createdOnBothSides`, `deletedAndChanged`, `fieldNotInTemplate`, `templateChanged`.
- A value of `undefined` means "absent"; such keys are left out of `merged`.

### Value merge: `mergeValue(base, mine, theirs, path)`

- If `isEqual(mine, base)`, take theirs.
- Else if `isEqual(theirs, base)`, take mine.
- Else if `isEqual(mine, theirs)`, take mine.
- Else record a conflict and take theirs.
- Applies to plain fields, arrays and untemplated entries, always as whole values.

### Entity merge: `mergeEntity(base, mine, theirs, path)`

Each argument may be `undefined`:

- If `isEqual(mine, base)`, take theirs. This also covers "created only in theirs" and "deleted in theirs, mine unchanged".
- If base and theirs are absent, take mine (created only in mine).
- If mine is absent and theirs equals base, the entity is deleted.
- If `isEqual(mine, theirs)`, take mine (identical creation or identical edits).
- If base is absent, the entity is unmergeable: `createdOnBothSides`.
- If mine or theirs is absent, the entity is unmergeable: `deletedAndChanged`.
- If `mine.template !== theirs.template`, the entity is unmergeable: `templateChanged`.
- Otherwise run `mergeEntries`. Even when theirs is unchanged, mine's fields still need the template check.
- At an unmergeable spot, `merged` keeps theirs' subtree (or its absence).

### Entries: `mergeEntries`

- `fields` comes from `utils.getTemplate(theirs.template, templates)`, so templates are always resolved from theirs.
- Keys are `uniq([...keys(theirs), ...keys(mine), ...keys(base)])` without `template`, which keeps theirs' key order.
- A template field that is not localized goes to `mergeValue`.
- A localized field (`utils.isLocalizedField`) is checked as a whole value first.
- If that check does not resolve it, each locale (union of locale keys) goes to `mergeValue` with path `[...path, id, locale]`.
- If any side of a localized field is not a plain object, it falls back to a whole-value conflict.
- For other keys, a plain object with a `template` on any side goes to `mergeEntity`.
- For other keys, `utils.isUntemplatedEntry` goes to `mergeValue`.
- Any other key is an orphan field value: if mine equals base, take theirs; otherwise `fieldNotInTemplate`.
- A new object is built for every visited entity; inputs are never written to.
- Unchanged subtrees are reused by reference.

### `listLocalChanges(base, mine)`

- There are no templates, so values are classified by shape.
- An entity is a plain object that is not `isUntemplatedEntry`.
- Keys are walked as mine's keys, then keys only in base, without `template`.
- If both sides are entities with the same template, the walk recurses.
- Otherwise a differing value gives one entry for the whole value: a field, a whole localized object, a created entity or a deleted entity.
- A template change of an existing entity gives one entry for the whole subtree.

### Trade-offs

- The `isEqual` shortcut runs at every entity level, so the cost is O(size × depth); content trees are shallow.
- Checking the template only when mine changed the subtree keeps rule 20; see the open questions.
- `listLocalChanges` reports localized fields per field, not per locale, as the spec says.

## Implementation steps

1. Add `src/utils/localChanges.js` with `listLocalChanges`, and `localChanges.test.js` for criteria 21–24.
2. Add `src/utils/merge.js` with `mergeValue`, `mergeEntries` and `mergeContent` for fields only, with tests for criteria 1–4, 15 and 20.
3. Add per-locale merging, with tests for criteria 5, 6, 7 and 19.
4. Add `mergeEntity` for created and deleted entities, with tests for criteria 8–12.
5. Add the `fieldNotInTemplate` and `templateChanged` rules, with tests for criteria 13, 14 and 18.
6. Add the `deepFreeze` helper and snapshot guard to all tests (criteria 16 and 17), plus the load sanity test (criterion 26).
7. Run `npm run lint`, `npx prettier --check src` and `npm test`, and confirm criterion 25.

## Risks and open questions

- **Template-change rule.** The spec makes it unconditional; the issue adds "and either side changed it". The plan reports `unmergeable` only when mine changed that subtree, and otherwise takes theirs. Is that right?
- **Removed localized field.** If theirs' template drops a localized field, its locale object looks like an untemplated entry, so mine's edit merges silently instead of being reported as `fieldNotInTemplate`. Is that acceptable?
- **Note for #37.** `base` should be content with `fixContent` applied, as `changedContent` was at load. Otherwise load-time repairs count as mine's edits.
- **Risk.** `merged` shares references with the inputs, so callers must treat it as immutable (Redux state already is).
