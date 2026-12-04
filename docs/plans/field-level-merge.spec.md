# Field-level merge of content trees

### Intent
- Pure `mergeContent` merges a tab's edits onto newer server content, field by field (acms-ui#36, part of acms-compose#1).
- Pure `listLocalChanges` lists the user's own edits, for the later dialogs and JSON download.
- No state, Save or UI changes: wiring is acms-ui#37.

### Done when
- Field changed only in mine (theirs = base) → `merged` holds mine's value, no conflict.
- Field changed only in theirs (mine = base) → `merged` holds theirs' value.
- Field changed identically on both sides → mine's value, no conflict.
- Field changed differently on both sides → `conflicts` has `{ path, mine, theirs }`; `merged` keeps theirs' value there until resolved.
- Localized field, different locales changed on both sides → clean merge per locale.
- Localized field, same locale changed differently → one conflict with the locale in `path`.
- Both sides change the same list differently → one conflict for the whole list.
- Entity created only in mine → added; created only in theirs → kept.
- Entity deleted in mine and theirs' subtree equals base → deleted.
- Entity deleted in theirs and mine's subtree equals base → stays deleted.
- Same entity id created on both sides with different content → `unmergeable`; identical content merges cleanly.
- Entity deleted on one side, subtree changed on the other → `unmergeable`.
- Field changed in mine but missing from theirs' template → `unmergeable`.
- Entity template differs between mine and theirs and mine changed that subtree → `unmergeable`; if mine's subtree equals base, theirs wins.
- Untemplated entry unchanged in mine → theirs' value by the whole-value rules; changed in mine and different from theirs, whatever its shape → `unmergeable` (`fieldNotInTemplate`), theirs' value kept.
- `listLocalChanges(base, mine)` → `[{ path, before, after }]`, one entry per changed field, created entity (`before` undefined) and deleted entity (`after` undefined).
- Every rule and unmergeable case above has a Vitest unit test.

### Failed when
- Input trees are mutated → failure.
- A conflict-free case reports a conflict, or a conflict is silently resolved.
- An unmergeable case returns a `merged` tree that looks usable without an `unmergeable` entry.
- Localized fields are compared as a whole value, so disjoint locale edits conflict.
- Merged tree differs from theirs where mine made no change.

### Limits
- New files only: `src/utils/merge.js`, `src/utils/localChanges.js` and their `*.test.js`.
- Reuse Vitest `~3.2` and its setup from #35; no new dependency, no new runner.
- Do not touch `src/actions/*`, selectors, reducers or components (#37).
- Signature `mergeContent({ base, mine, theirs, templates })` → `{ merged, conflicts, unmergeable }`, as in the issue.
- `path` is an array of keys from the content root (locale as last key for localized fields); `unmergeable` is `[{ path, reason }]`.
- Templates come from `theirs` side resolution via `utils.getTemplate`, same pipeline as `loadData`.
- Fields are the template's `fields`; every other key of an entity is a child, or an untemplated entry.
- Untemplated entries are never edited by the UI, so any change to one in mine (plain objects such as localized or geolocation values included) is `unmergeable` rather than merged, so Save cannot write a hidden entry.
- Prettier and ESLint rules of the repo apply.

### Touches
- [acms-ui: src/utils/merge.js](../../src/utils/merge.js) – new, `mergeContent`.
- [acms-ui: src/utils/localChanges.js](../../src/utils/localChanges.js) – new, `listLocalChanges`.
- [acms-ui: src/utils/merge.test.js](../../src/utils/merge.test.js) – new tests.
- [acms-ui: src/utils/localChanges.test.js](../../src/utils/localChanges.test.js) – new tests.

### Affects
- [acms-ui: src/utils/index.js](../../src/utils/index.js) – `getTemplate`, `isLocalizedField`, `isUntemplatedEntry` are only read → keeps working unchanged.
- [acms-ui: src/actions/data.js](../../src/actions/data.js) – no caller yet → keeps working unchanged.

### Load
- `mergeContent` – one walk over base, mine and theirs with a deep `isEqual` per entity level, O(size × depth) – fine for the shallow content trees; runs once per Save only when the head moved.
- `listLocalChanges` – one walk over base and mine – bounded by content tree size, runs on dialog open or download.
