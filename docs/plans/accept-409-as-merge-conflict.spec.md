# Accept 409 as merge conflict

### Intent
- A real merge conflict answered by acms-api with `409` (acms-api#16, PR #19) triggers the retry and conflict flow.
- `500` is no longer a merge conflict: older acms-api versions are not supported (decided by the user).

### Done when
- PUT answers `409` with a message starting `Merge conflict` → `AcmsApi.save` throws `MergeConflictError`.
- The message comes as a string, `{ message }` or `{ error }` body → each is recognised for a 409.
- `saveData`: first PUT answers `409 Merge conflict`, the next PUT succeeds → the UI merges again from the new head, PUTs again and reloads, with no error shown.
- Three PUTs in a row answer `409 Merge conflict` → saving stops after 3 PUTs and shows "Failed to save Data" (as before).

### Failed when
- `409` with another message, e.g. "Outdated client: whole-tree writes need a commit hash as parent. Reload the ACMS UI." → treated as a merge conflict or retried (it must show the generic error).
- `500` with a `Merge conflict` message, `500` with another message, any other status (e.g. 400, 404, 502), a network error, or a response without a body → treated as a merge conflict.
- A `409` whose message only contains `Merge conflict` later, not at the start → treated as a merge conflict.
- Retry count, merge dialogs or the notice text change.

### Limits
- Only `isMergeConflict` changes; `AcmsApi.save`, `saveData` and `MAX_SAVE_ATTEMPTS` stay as they are.
- No version change in `package.json` and no release (2.23.1 is released by the user after merge).
- The `Merge conflict` prefix check stays the only way to tell a conflict from another `409`.
- Original tests that encode 500 as the conflict status change on purpose and are listed in the PR: `"a 409"` in `src/apis/acmsApi.test.js` (moves to the conflict cases), the three `500 Merge conflict` mapping tests there (become 409), and the `mergeConflict` helper in `src/actions/saveFlow.test.js` (500 → 409); a `500 Merge conflict` becomes a "rethrows unchanged" case.
- PR description: rollout order (this UI release, 2.23.1, must be live before or together with the acms-api release from PR #19), and why development did not catch the status mismatch.

### Touches
- [acms-ui: src/apis/acmsApi.js](../../src/apis/acmsApi.js) – `isMergeConflict` accepts status 409 only, with the `Merge conflict` prefix.
- [acms-ui: src/apis/acmsApi.test.js](../../src/apis/acmsApi.test.js) – move `"a 409"` to the conflict cases, switch the 500 mapping tests to 409, add `isMergeConflict` unit tests (true for 409 + prefix; false for 500 + prefix, 409 with another message incl. "Outdated client", other statuses).
- [acms-ui: src/actions/saveFlow.test.js](../../src/actions/saveFlow.test.js) – `mergeConflict` helper answers 409; add an explicit save-flow test that retries after a 409 `Merge conflict` and succeeds on the next PUT.

### Affects
- [acms-ui: src/actions/data.js](../../src/actions/data.js) – retry in `saveWithMerge` reacts to `MergeConflictError` → keeps working unchanged.
- [acms-ui: src/apis/acmsApi.js](../../src/apis/acmsApi.js) – `AcmsApi.save` maps a match to `MergeConflictError` → keeps working unchanged.
- [acms-api: PR #19](https://github.com/artcom/acms-api/pull/19) – sends 409 for real conflicts, 409 "Outdated client" for whole-tree writes → UI must accept the first and not the second.
- acms-api versions before PR #19 (conflict answered with 500) → a real conflict shows the generic error with this UI; not supported.
- Tabs still on 2.23.0 → show a generic error on a real conflict until reloaded (rollout note, no code).

### Load
- none
