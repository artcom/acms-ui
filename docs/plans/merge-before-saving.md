# Merge before saving: implementation plan

Spec: [merge-before-saving.spec.md](merge-before-saving.spec.md) (source of truth). Ticket: artcom/acms-ui#37.

## Context and goal

- Today `saveData` (`src/actions/data.js:130`) PUTs `<version>/<contentPath>` blindly; a moved head fails or overwrites.
- Goal: check head first, merge onto it with `mergeContent`, resolve or fall back, retry on `Merge conflict`.
- Builds on `src/utils/merge.js` and `src/utils/localChanges.js`, consumed unchanged.
- No repo CLAUDE.md or `.claude/rules/`; ESLint (`eslint.config.js`) and Prettier (`.prettierrc`) apply.

## Acceptance criteria

1. Head equals `version`: exactly one GET (config) before the PUT, then one PUT to `<version>/<contentPath>`.
2. Head equals `version`: no templates/content/content-files GET before the PUT.
3. Head moved, clean merge: no dialog, `MERGE_DATA` dispatched, PUT to `<head>/<contentPath>`.
4. Clean merge: PUT body contains their change and mine.
5. Clean merge: notice "Merged with changes made by others" is set and survives the post-save `UPDATE_DATA`.
6. Notice clears on `HIDE_NOTICE` and on `START_SAVING`.
7. Same-field clash: `mergeDialog` holds `type: "conflict"`, one row per conflict, all choices `null`; no PUT.
8. `selectCanApply` is false until every row has `"mine"` or `"theirs"`.
9. Apply: `MERGE_DATA` carries chosen values, then one PUT to `<head>/<contentPath>`.
10. Apply with a missing choice sends nothing and dispatches nothing.
11. Cancel/close: `originalContent`, `changedContent`, `version` identical by reference; `isSaving` false; no PUT.
12. Unmergeable: no PUT, no state reset, `mergeDialog.type === "fallback"` with `listLocalChanges` rows.
13. Unmergeable: `localStorage` key written before `OPEN_FALLBACK_DIALOG` is dispatched.
14. `localStorage` throwing or missing: fallback dialog still opens, `stored: false`.
15. Fallback: no `window.location.reload` call unless the Reload button is clicked.
16. PUT `500` with message starting `Merge conflict`: new head GET plus theirs load, then PUT again.
17. `Merge conflict` on every PUT: exactly 3 PUTs, then `SHOW_ERROR` "Failed to save Data", state kept.
18. PUT `500` with another message, or any non-500 error: one PUT, `SHOW_ERROR`, no retry.
19. Moved head: at most 1 head GET + 3 theirs GETs per attempt, at most 3 attempts.
20. `MERGE_DATA` sets `originalContent`, `changedContent`, `version`, `templates`, `contentFiles`; `config`, `path`, `search`, `user` unchanged.
21. `version` null: `SHOW_ERROR` only, no request at all (unchanged).
22. Head GET without `Git-Commit-Hash`: `SHOW_ERROR` "Failed to save Data", no PUT.
23. All existing tests in `saveFlow.test.js`, `data.test.js`, `merge.test.js`, `localChanges.test.js` pass with unchanged bodies.
24. `header.jsx` `saveData(acmsApi, acmsConfigPath)` call and `error.jsx` flash work unchanged.
25. `ValuePreview` renders at most 200 characters until expanded (`truncateValue` unit-tested).
26. `package.json` dependencies unchanged.

## Design

### Decisions

- Head hash: new `AcmsApi.queryHead(configPath)` returning `this.queryJson(configPath)` (`{ data, version }`).
- Separate method keeps `data.test.js`'s `queryJson("config")` mock (returns post-save hash) valid.
- Merge conflict: `AcmsApi.save` catches, rethrows `MergeConflictError` when `isMergeConflict(error)`.
- `isMergeConflict`: `error.response?.status === 500` and message starts `Merge conflict`.
- Message read from `response.data` if string, else `response.data.message`.
- Other errors rethrown unchanged, so existing `Error("HTTP 409")` tests behave as before.
- Dialog state: one `mergeDialog` reducer (`null | conflict | fallback`), not component state.
- Notice: separate `notice` reducer (string or null), independent of `flash`.
- fixContent: yes, on theirs (like `loadData`) and on the final merged tree.
- Guard: if fixing changes a value under one of my change paths, treat as unmergeable (no silent drop).
- Merge base is `fixContent(originalContent, stateTemplates)` so fixer noise is not "my change".
- `localStorage` key: `acms-ui:unsaved-changes:<contentPath>`, value from `toExportJson`.
- Pure logic in `src/utils/`; dialogs only select state and dispatch actions.

### Files

- `src/utils/content.js` (new): `resolveTemplates(unresolved, customTypes)`, `fixContentTree(content, templates)`, moved from `data.js:63-128`.
- `src/apis/acmsApi.js`: `queryHead`, `MergeConflictError`, `isMergeConflict`, `save` error mapping.
- `src/utils/saveMerge.js` (new): `prepareMerge`, `applyChoices`, `finalizeMerge`, `findDroppedChanges`.
- `src/utils/unsavedChanges.js` (new): `unsavedChangesKey`, `toExportJson`, `storeUnsavedChanges(storage, key, json)`.
- `src/utils/valuePreview.js` (new): `truncateValue(value, limit = 200)`, `formatPath(path)`.
- `src/actions/data.js`: `fetchContent`, reworked `saveData`, `applyMerge`, `cancelMerge`, `hideNotice`.
- `src/reducers.js`, `src/selectors.js`: `MERGE_DATA`, `mergeDialog`, `notice`, `isSaving` cases, selectors.
- `src/components/modals/{conflictDialog,fallbackDialog,valuePreview}.jsx`, `src/components/notice.jsx`, `application.jsx`.

### Interfaces

- `fetchContent(acmsApi, config, commit)` → `{ originalContent, changedContent, templates, contentFiles }`; 3 GETs.
- `loadData` = `queryJson(configPath)` + `fetchContent` + `UPDATE_DATA` (unchanged behaviour).
- `prepareMerge({ original, changed, templates, theirsOriginal, theirTemplates })` → `{ merged, conflicts, unmergeable, changes }`.
- `changes` = `listLocalChanges(fixedBase, changed)`; used for fallback list and drop guard.
- `applyChoices(merged, conflicts, choices)` sets `mine` per choice, own-property-safe, unsets `undefined`.
- `finalizeMerge(merged, templates, changes)` → `{ content, dropped }` via `fixContentTree` + `findDroppedChanges`.
- `mergeDialog` conflict: `{ type, conflicts, choices: (null|"mine"|"theirs")[], pending: { head, theirs, changes } }`.
- `mergeDialog` fallback: `{ type, changes, json, stored }`.
- Actions: `OPEN_CONFLICT_DIALOG`, `SET_CONFLICT_CHOICE {index, choice}`, `OPEN_FALLBACK_DIALOG`, `CLOSE_MERGE_DIALOG`, `SHOW_NOTICE`, `HIDE_NOTICE`, `MERGE_DATA`.
- `isSaving`: false on `OPEN_CONFLICT_DIALOG`, `OPEN_FALLBACK_DIALOG` (plus existing cases).
- `notice`: set by `SHOW_NOTICE`; cleared by `HIDE_NOTICE`, `START_SAVING`.
- Selectors: `getMergeDialog`, `getNotice`, `selectConflictRows`, `selectCanApply`.

### saveData loop (`MAX_SAVE_ATTEMPTS = 3`)

- Version null → existing error, return before `START_SAVING`.
- Per attempt: read state, `queryHead`; missing hash → error.
- Head moved → `fetchContent(head)`, `prepareMerge`; unmergeable or dropped → store copy, open fallback, return.
- Conflicts → `OPEN_CONFLICT_DIALOG` with pending theirs, return.
- Clean → `MERGE_DATA`, remember `merged = true`.
- PUT against head; success → `SHOW_NOTICE` if merged, `loadData` as today.
- `MergeConflictError` → next attempt (re-reads state, so base is the merged head).
- Other error or attempts exhausted → `SHOW_ERROR` "Failed to save Data".
- `applyMerge`: guard `selectCanApply`, `applyChoices`, `finalizeMerge`, `MERGE_DATA`, close, PUT; reuses loop.

### Trade-offs

- `queryHead` vs reusing `queryJson` in thunk: extra one-line method, but no original test body changes.
- Typed error in `AcmsApi.save` vs parsing in thunk: keeps axios details inside the API class.
- Choices as array by conflict index: avoids path-string keys like `__proto__`.
- No component tests: would need `@testing-library/react` + `jsdom` (spec Tests decision).

## Implementation steps

1. Move `resolveCustomTypes`/`fixContent` to `src/utils/content.js`; add `fetchContent` in `src/actions/data.js`; add `src/utils/content.test.js`.
2. Add `queryHead`, `MergeConflictError`, `isMergeConflict` to `src/apis/acmsApi.js`; add `src/apis/acmsApi.test.js`.
3. Add `src/utils/valuePreview.js` and `src/utils/unsavedChanges.js` with tests.
4. Add `src/utils/saveMerge.js` with `src/utils/saveMerge.test.js`.
5. Add reducers/actions in `src/reducers.js`, selectors in `src/selectors.js`; add `src/reducers.test.js`.
6. Rework `saveData`, add `applyMerge`/`cancelMerge`/`hideNotice` in `src/actions/data.js`; add `queryHead` to `data.test.js` mock.
7. Extend `createServer` in `src/actions/saveFlow.test.js` (per-commit content, PUT error shapes, `localStorage` stub); add flow tests.
8. Add `src/components/modals/valuePreview.jsx`, `conflictDialog.jsx`, `fallbackDialog.jsx` (react-bootstrap `Modal`, like `entityRenamingModal.jsx`).
9. Add `src/components/notice.jsx` (`Alert variant="info"` dismissible); mount dialogs and notice in `src/components/application.jsx`.
10. Manual browser check: two tabs, clean merge, conflict Apply/Cancel, fallback Download/Copy/Reload.

## Tests

- `acmsApi.test.js`: `queryHead` GETs `main/<configPath>`; `save` maps 500 `Merge conflict` (string and `{message}`).
- `acmsApi.test.js`: 500 other message, 409, network error rethrown unchanged.
- `content.test.js`: `fixContentTree`/`resolveTemplates` match previous `loadData` output.
- `saveMerge.test.js`: clean, conflicts, unmergeable, fixer-dropped change, `applyChoices` mine/theirs/undefined.
- `unsavedChanges.test.js`: key per content path, JSON shape, storage throwing or missing returns false.
- `valuePreview.test.js`: short/long strings, objects, arrays, `undefined`, 200-char cut.
- `reducers.test.js`: `MERGE_DATA` fields only; `mergeDialog` transitions; `notice` survives `UPDATE_DATA`; `isSaving`.
- `saveFlow.test.js` (new cases): AC 1-3, 5, 7, 9-19, 21-22 with real `AcmsApi` and mocked axios.

## Risks

- acms-api `Merge conflict` body shape unverified; helper accepts string and `{ message }`.
- `fixContentTree` on merged content can still alter values outside my change paths (theirs' own invalid data).
- `listLocalChanges` on large trees is O(n) per attempt; acceptable per spec Load.
- Two thunks mutate state between head GET and PUT; a concurrent edit during save is not merged.

## Open questions

- Answered: body shape of acms-api `Merge conflict` is unverified; the helper accepts a string and `{ message }`, and `acms-api` stays unread (outside the workspace).
- Answered: Apply starts a fresh 3-attempt budget.
- Answered: a change the template no longer allows goes to the fallback dialog; the spec forbids dropping edits silently.
- Answered: the ticket body was read from the web page; the spec is the source of truth.
