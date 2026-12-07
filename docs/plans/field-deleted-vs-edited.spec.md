# Treat a remotely deleted field that I edited as a conflict

### Intent
- Saving from a stale tab must not silently re-create a field another editor deleted.
- A field deleted by them and edited by me gets the same fallback dialog as a deleted node: "Someone else deleted this, and you edited it".
- Decision (issue #46 left it open): option 1, the dialog, not a "restored" notice.

### Done when
- Theirs removed key `x`, I edited `x` (any field type, localized fields too) → fallback dialog names the field with the reason, nothing is PUT.
- That holds when my new value equals the template default (boolean, enum, empty string) → same dialog.
- That holds when the old value equals the template default (boolean false → true, first enum value → other) → same dialog.
- Theirs removed `x`, I did not edit `x`, but changed another field → merge and save as today; `x` comes back with its template default.
- Both sides changed `x` differently, or only theirs changed it → unchanged behaviour (conflict dialog / clean merge).
- A regression test per case above fails before the fix and passes after.

### Failed when
- No dialog and a 200 PUT after theirs removed `x` and I edited it, with the notice "Changes made by other users were added".
- A field that was absent in both the loaded and the newest content blocks a save.
- A deleted node, renamed node or retyped node no longer shows its current fallback reason.

### Limits
- Only acms-ui; no acms-api change, no new dialog or reason text.
- The template fixer (`fixContentTree`) and `mergeContent` rules for nodes stay as they are.
- A field is "deleted by them" only if its key exists in the loaded raw content and not in their raw content, inside an entity both sides still have.
- Tests are added next to the existing ones; no original test is changed.

### Touches
- [acms-ui: src/utils/saveMerge.js](../../src/utils/saveMerge.js) – `prepareMerge` marks my edited fields whose key their raw content lacks as `deletedAndChanged` (the fixer hides it today by re-adding the default).
- [acms-ui: src/utils/saveMerge.test.js](../../src/utils/saveMerge.test.js) – cases for plain, localized, default-equal and untouched fields.
- [acms-ui: src/actions/saveFlow.test.js](../../src/actions/saveFlow.test.js) – flow test: fallback dialog, no PUT.

### Affects
- [acms-ui: src/actions/data.js](../../src/actions/data.js) – consumes `unmergeable` from `prepareMerge` → keeps working unchanged.
- [acms-ui: src/utils/changeReasons.js](../../src/utils/changeReasons.js) – maps `deletedAndChanged` to the reason text → keeps working unchanged.
- [acms-ui: src/utils/merge.js](../../src/utils/merge.js) – `mergeContent` is not called differently → keeps working unchanged.

### Load
- `prepareMerge` – one extra walk over my local changes against two raw trees – O(changes × path depth) – bounded by the existing change list, no extra requests.
