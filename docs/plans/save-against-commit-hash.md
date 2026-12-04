# Plan: save against the loaded commit hash

## Context and goal
- Issue artcom/acms-ui#35; spec `docs/plans/save-against-commit-hash.spec.md`.
- Today `loadData` stores `acmsApi.defaultBranch` as `version` (`src/actions/data.js:44`), so PUT goes to `<branch>/<path>`.
- Goal: store the `Git-Commit-Hash` as `version`; PUT on that commit.
- No repo `CLAUDE.md` or `.claude/rules` in the worktree; the spec and existing style (no semicolons, double quotes) bind.
- Plain JS, Node 18 (Dockerfile `node:18.12.1`), no tests yet.

## Acceptance criteria
- AC1: load with header stores `version` equal to that hash, not the branch name.
- AC2: Save PUTs to `<hash>/<contentPath>` with body `updateBranch: <defaultBranch>`; exactly 1 PUT.
- AC3: after a successful save, data is reloaded and `version` is the new hash.
- AC4: no header: `UPDATE_DATA` still dispatched, so read-only use works, and no `SHOW_ERROR` on load.
- AC5: no header and Save: `SHOW_ERROR` dispatched naming acms-api, `Git-Commit-Hash`, `SET_CORS_HEADERS=true`.
- AC6: AC5 dispatches no `START_SAVING` and makes no `save` call, so `isSaving` never turns on.
- AC7: PUT HTTP error: `SHOW_ERROR` "Failed to save Data" and no `UPDATE_DATA`, so edits stay.
- AC8: no request ever goes to `<branchName>/<contentPath>` as PUT.
- AC9: `npm test`, `npm run lint` and `npm run build` pass; README documents the header.
- AC10: `AcmsApi` methods, the `UPDATE_DATA` payload shape, reducers, selectors and `header.jsx` are unchanged.

## Design
- `src/actions/data.js` `loadData`: `version: commit ?? null`.
  - Reason: the `version` reducer (`reducers.js:24`) returns the payload, and RTK treats `undefined` as "keep old state".
  - Without `?? null`, a reload after the header vanished would keep a stale hash.
  - The `commit` destructure already exists (line 17); only line 44 changes.
- Update the stale comment at `data.js:19-20`; the fallback to the default branch only applies when the header is missing.
- `saveData`: after reading state, `if (!version)` dispatch `showError(title, details)` and `return`, before `START_SAVING` and the try block.
  - Title "Failed to save Data".
  - Details: acms-api must send and expose the `Git-Commit-Hash` header; set `SET_CORS_HEADERS=true` when the UI runs on another origin.
- Other loadData requests without a header:
  - `queryFiles` and `queryJson` get `commit = undefined`, so the default parameter in `acmsApi.js:11,20` falls back to `defaultBranch`.
  - Read-only still works, but the three parallel reads may hit different heads if a commit lands in between; acceptable because Save is blocked anyway.
  - The first request (config) always uses the branch, as before.
- Trade-off: `showError` calls `window.scrollTo`, so tests stub it; no change to `error.js`.
- Test setup (`vitest` ~3.2.x):
  - Needs Node `^18 || ^20 || >=22` and accepts Vite 5, 6 or 7, so the existing `vite ^7` stays; no major bumps.
  - Add `"test": "vitest run"` to `package.json`.
  - Environment is `node` (the default, no config file needed): the tests are pure thunks and mock `acmsApi`.
  - Lint: tests import `describe/it/expect/vi` from `vitest`; `globals.node` and `globals.browser` are already set, so `eslint.config.js` stays untouched.
- Test file `src/actions/data.test.js`:
  - `vi.stubGlobal("window", { scrollTo: vi.fn() })`.
  - Fake `dispatch` that runs thunks and records actions, plus `getState` over a plain state object.
  - Mock `acmsApi` with `vi.fn` for `queryJson`, `queryFiles`, `save` and a `defaultBranch` field.
  - Fixtures: minimal config, content `{ template: "root" }`, templates `{ root: {} }`; the engineer verifies against `utils.getTemplate` and `toFiles`.

## Implementation steps
- 1. Add `vitest` `~3.2.x` devDependency, update the lockfile, add the `test` script (install on a Node version that satisfies Vite 7).
- 2. Add `data.test.js` with the `loadData` tests: hash stored; no header gives `null` with data loaded; the commit is passed to `queryFiles` and `queryJson`; they fail first.
- 3. Change `loadData` to store `commit ?? null` and fix the comment.
- 4. Add `saveData` tests: PUT args `(files, contentPath, hash)` and the `save` call; reload gives the new hash; HTTP error keeps state; missing header means `showError`, no `START_SAVING`, no `save`.
- 5. Add the `saveData` guard with the error text.
- 6. README: remove the "Save on top of the loaded commit" bullet under Future Improvements (`README.md:339`), add a short section on the `Git-Commit-Hash` requirement (and `SET_CORS_HEADERS=true` cross-origin).
- 7. Run `npm test`, `npm run lint`, `npm run build`; check the diff for lint `--fix` side effects.

## Risks and open questions
- Risk: `npm run lint` uses `--fix`; commit only intended changes.
- Risk: Docker `node:18.12.1` with Vite 7 is pre-existing (Vite 7 asks for Node 20.19+); vitest is only a dev tool, so the plan does not touch the Dockerfile.
- Q: Remove the README "Future Improvements" bullet entirely (plan assumes yes) or reword it? The remaining merge and conflict work is #36 and #37.
- Q: Pin vitest exactly or use `~3.2` (plan assumes `~3.2.x`)? The spec says "pin a 3.x line".
- Q: Should the missing-header check also run when the hash is an empty string? The plan treats any falsy value as missing.
