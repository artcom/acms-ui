# Save against the loaded commit hash

### Intent
- Saving in the UI writes on top of the commit the tab loaded, not on top of the current branch head (issue #35).
- A stale tab can then no longer silently overwrite newer content; acms-api (v4) rejects or merges instead.

### Done when
- `npm test` passes; tests cover hash stored as `version`, PUT URL and `updateBranch`, and no request without the header.
- Content loaded and API returns `Git-Commit-Hash` → store `version` is that commit hash, not the branch name.
- User clicks Save → PUT goes to `<hash>/<contentPath>` with body `updateBranch: <defaultBranch>`.
- Save succeeds → data is reloaded and `version` is the new commit hash.
- API response has no `Git-Commit-Hash` → data still loads (read-only use works); Save shows an error saying acms-api must expose the header (`SET_CORS_HEADERS=true` when the UI runs on another origin) and sends no request.
- Save fails (HTTP error) → state and edits are kept and `showError` is shown, as today.
- README notes the header requirement.

### Failed when
- Any save PUTs to `<branchName>/<contentPath>` → whole-tree write on branch head, the bug.
- Missing header → Save is silently ignored, or "Saving…" state stays on, or a request is sent.
- Missing header → loading fails or the UI is unusable for reading.
- Save error → edits are lost.

### Limits
- Out of scope: merging before save, conflict dialogs (acms-ui#36, #37).
- Only new dependency: `vitest` as a dev dependency, approved by the user; pin a 3.x line because the repo runs on Node 18 (Dockerfile). No other new dependencies, no major updates.
- `AcmsApi` public methods and the `UPDATE_DATA` payload shape stay the same.
- Public repo: no internal details in code, README or PR.

### Touches
- [acms-ui: src/actions/data.js](../../src/actions/data.js) – `loadData` stores the commit hash as `version`; `saveData` refuses to save without one.
- [acms-ui: README.md](../../README.md) – document the `Git-Commit-Hash` requirement.
- [acms-ui: package.json](../../package.json) – `vitest` dev dependency and `test` script (lockfile too).
- [acms-ui: eslint.config.js](../../eslint.config.js) – only if lint needs test globals.
- acms-ui: `src/actions/data.test.js` (new) – unit tests for `loadData` and `saveData`.
- acms-ui: `src/actions/saveFlow.test.js` (new) – save flow tests with the real `AcmsApi`.

### Affects
- [acms-ui: src/reducers.js](../../src/reducers.js) – `version` reducer stores `payload.version` → keeps working unchanged (now null/undefined without a header).
- [acms-ui: src/selectors.js](../../src/selectors.js) – `getVersion` → keeps working unchanged.
- [acms-ui: src/apis/acmsApi.js](../../src/apis/acmsApi.js) – `save` builds the URL from `version` → keeps working unchanged.
- [acms-ui: src/components/header.jsx](../../src/components/header.jsx) – Save button dispatches `saveData` → keeps working unchanged.
- acms-api – must send `Git-Commit-Hash` and expose it cross-origin (`SET_CORS_HEADERS=true`) → no change here.

### Load
- Save request – 1 PUT before → 1 PUT after – unchanged.
