# Merge before saving: save flow, dialogs and fallback

### Intent
- Save merges my edits onto the newest content instead of failing or overwriting when another user saved first.
- A clean merge saves without asking; same-field clashes are decided per field; the unmergeable case never loses my edits.
- Closes #37 (part of artcom/acms-compose#1); builds on #35 (save by commit hash) and #36 (`mergeContent`, `listLocalChanges`).

### Done when
- Head hash equals `version` → one head GET plus one PUT against `version`, no content load before the PUT.
- Head moved, merge clean → no dialog, `MERGE_DATA` dispatched, PUT against the new head, notice "Merged with changes made by others", their changes kept.
- Head moved, same field changed on both sides → conflict dialog with one row per field (path, my value, server value, mine/server choice); Apply stays disabled until every row has a choice.
- Apply → `MERGE_DATA` with the choices applied, then PUT against the head.
- Cancel (or closing the dialog) → state, `version` and `changedContent` unchanged, saving flag off, nothing sent.
- Head moved, unmergeable → nothing sent; fallback dialog lists my changes; `localStorage` copy written before the dialog shows; Download (JSON) and Copy buttons work; reload only on the "Reload" click.
- PUT answers `500` with a message starting `Merge conflict` → merge reruns from the new head (new head GET, theirs load), up to 3 attempts.
- Large values (objects, long lists/strings) show truncated in both dialogs, with an expand toggle.
- `MERGE_DATA` sets `originalContent`, `changedContent`, `version`, `templates`, `contentFiles` and leaves other state alone.
- Notice stays visible after the post-save reload until dismissed or the next save starts.

### Failed when
- Unchanged head → an extra content or template load, or a PUT against the branch name.
- A save overwrites the other user's changes, or drops a change of mine without the user choosing it.
- Cancel changes any state, or Apply sends a field with no choice.
- Unmergeable → any PUT is sent, any state is reset, or the page reloads on its own.
- `localStorage` or clipboard/download is unavailable → the dialog breaks; it must still show the list.
- `Merge conflict` loops forever, or another PUT error is treated as a merge conflict.
- Missing `Git-Commit-Hash` → behaviour differs from today (error, no request).
- Existing save-flow tests change behaviour.

### Limits
- No new dependency, no new test runner; Vitest only; minor/patch updates only.
- acms-api and acms-compose untouched; the PUT contract (`<hash>/<contentPath>`, `updateBranch`) stays.
- `merge.js` and `localChanges.js` are used as they are; no rename detection, no UI version check.
- Dialogs use react-bootstrap, matching the existing modals.
- Repo rules: ESLint/Prettier configs (no CLAUDE.md in the repo).

### Touches
- [acms-ui: src/actions/data.js](../../src/actions/data.js) – load pipeline factored into a data-returning function; `saveData` gets head check, merge, retry.
- [acms-ui: src/apis/acmsApi.js](../../src/apis/acmsApi.js) – head hash read (config file GET) and `save` error reading.
- [acms-ui: src/reducers.js](../../src/reducers.js) – `MERGE_DATA` case; new `mergeDialog` and `notice` reducers; `isSaving` off when a dialog opens.
- [acms-ui: src/selectors.js](../../src/selectors.js) – selectors for the new state.
- [acms-ui: src/components/application.jsx](../../src/components/application.jsx) – mounts both dialogs and the notice.
- [acms-ui: src/components/modals/](../../src/components/modals/) – new conflict and fallback dialogs, value preview.
- [acms-ui: src/utils/](../../src/utils/) – helpers for choices, JSON export, `localStorage` copy, truncation.

### Affects
- [acms-ui: src/components/header.jsx](../../src/components/header.jsx) – `saveData` signature → keeps working unchanged.
- [acms-ui: src/actions/saveFlow.test.js](../../src/actions/saveFlow.test.js), [data.test.js](../../src/actions/data.test.js) – mocks of `get`/`put` → extended; original tests stay as they are.
- [acms-ui: src/components/error.jsx](../../src/components/error.jsx) – flash for real errors → keeps working unchanged.
- [acms-ui: src/utils/merge.js](../../src/utils/merge.js), [localChanges.js](../../src/utils/localChanges.js) – consumed only → keep working unchanged.
- [acms-api](https://github.com/artcom/acms-api) – answers GET with `Git-Commit-Hash`, PUT errors as `500` `Merge conflict…` → unchanged.

### Load
- Save with unchanged head – +1 small GET (config file) before the PUT – none beyond that.
- Save with moved head – +1 head GET and 3 GETs (templates, content, content files) per merge attempt – at most 3 attempts per save.
- Merge and list computation – O(size of content tree) per attempt – content is already held in memory.
- `localStorage` copy – one JSON of my changes, overwritten per unmergeable event – one key per content path.
- Dialog values – only the first N characters rendered until expanded – N fixed in the component (about 200).

### Tests (decision)
- Redux flow tests in `saveFlow.test.js` style with the real `AcmsApi` and mocked axios: head check, clean merge, conflict + Apply, Cancel, fallback, `Merge conflict` retry and its cap.
- Reducer tests for `MERGE_DATA` and the new reducers; unit tests for the pure helpers.
- Dialog components stay thin (render from state, dispatch actions) and get no component tests: that needs `@testing-library/react` plus `jsdom`, two new dependencies, for little logic. Checked manually in the browser instead.
