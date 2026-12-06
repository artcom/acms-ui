# Plan: accept 409 as merge conflict

## Context and goal
- Source: `docs/plans/accept-409-as-merge-conflict.spec.md`, issue artcom/acms-ui#47.
- acms-api PR #19 answers real conflicts with 409, not 500.
- Make `isMergeConflict` accept 409 + `Merge conflict` prefix only.
- 500 is no longer accepted (user decision; overrides the ticket).
- No `CLAUDE.md` or `.claude/rules/` exist in this repo; no extra constraints.

## Acceptance criteria
- 1. PUT 409 with string, `{ message }` or `{ error }` body starting `Merge conflict` makes `AcmsApi.save` throw `MergeConflictError`.
- 2. `isMergeConflict` is false for 409 with another message, incl. "Outdated client: ...".
- 3. `isMergeConflict` is false for 409 with `Merge conflict` not at the start.
- 4. `isMergeConflict` is false for 500 (with or without prefix), 400, 404, 502, network error, no body.
- 5. `saveData`: 409 then success merges again from the new head, PUTs, reloads, shows no flash.
- 6. Three 409 `Merge conflict` PUTs stop after 3 PUTs with "Failed to save Data".
- 7. `AcmsApi.save`, `saveData`, `saveWithMerge`, `MAX_SAVE_ATTEMPTS`, dialogs and notice text are unchanged.
- 8. `package.json` version is unchanged.

## Design
- Only `src/apis/acmsApi.js:22` changes: `status === 500` becomes `status === 409`.
- Prefix check via `getResponseMessage(...).startsWith("Merge conflict")` stays.
- `src/actions/data.js` and `AcmsApi.save` (`acmsApi.js:60`) stay untouched.
- Trade-off: no 500 fallback; older acms-api shows the generic error (accepted).

## Implementation steps
- 1. `src/apis/acmsApi.js`: change the status check in `isMergeConflict` to 409.
- 2. `src/apis/acmsApi.test.js`: change the three `maps a 500 ...` tests (lines 43, 49, 55) to `httpError(409, ...)` and rename them.
  - Why: they encoded 500 as the conflict status.
- 3. `src/apis/acmsApi.test.js`: remove `["a 409", ...]` (line 65) from the "rethrows unchanged" list.
  - Why: a 409 `Merge conflict` is now a conflict; it moves to the mapping cases (step 2).
- 4. `src/apis/acmsApi.test.js`: add rethrow cases `500 Merge conflict` (string body), `409 Outdated client`, `409` with a late `Merge conflict`, `400`, `404`, `502`.
  - Keep the existing "another 500 message", "500 without body" and "network error" cases.
- 5. `src/apis/acmsApi.test.js`: extend `describe("isMergeConflict")` with true for 409 + prefix (string, `{ message }`, `{ error }`).
  - Add false cases for 500 + prefix, 409 with another message incl. "Outdated client", and other statuses.
- 6. `src/actions/saveFlow.test.js:239`: `mergeConflict` helper returns `httpError(409, data)`.
  - Why: all conflict tests (lines 696-790) simulate a conflict through it.
  - Those tests then cover criteria 5 and 6 with no further change.
- 7. `src/actions/saveFlow.test.js:797`: in "does not retry on %s", replace `409 with a merge conflict message` with `409 Outdated client ...`.
  - Add `500 with a merge conflict message` there.
  - Why: the old 409 case would now retry and fail. The spec does not name this test, but it must change.
- 8. `src/actions/saveFlow.test.js`: add an explicit test.
  - First PUT answers 409 `Merge conflict`, the next succeeds.
  - Assert two PUTs, a merge from the new head, a reload and no flash.
  - It may duplicate the `merges again from the new head` cases, so keep it a plain, minimal one.
- 9. Run `npm test` and `npm run lint` with Node 22: `PATH=/usr/local/n/versions/node/22.18.0/bin:$PATH`.
- 10. Do not touch `package.json`; 2.23.1 is released by the user after merge.

## PR description (from spec)
- Rollout: this UI release (2.23.1) must be live before or together with the acms-api release from PR #19.
- Why development missed the status mismatch.
- Tabs still on 2.23.0 show a generic error on a real conflict until reloaded.

## Risks and open questions
- Risk: acms-api before PR #19 (conflict as 500) shows the generic error; accepted.
- Risk: the 409 case in saveFlow.test.js:797 is not named in the spec (step 7).
- I could not run `gh issue view 47` (no shell); the plan relies on the spec alone.
- Open question: none beyond the above.
