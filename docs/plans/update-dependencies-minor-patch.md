# Update dependencies (minor and patch), #34

## Context

- Raise every dependency to newest version inside its current major.
- Spec: `docs/plans/update-dependencies-minor-patch.spec.md`; touches `package.json`, `package-lock.json`, `src/` only if forced.
- Dockerfile, `scripts/`, release workflow stay unchanged.

## Acceptance criteria

1. `npm outdated`: Current equals Wanted for all packages; only majors remain.
2. `npm run lint` passes, no `eslint-disable` added.
3. `npm run build` passes and produces `dist/`.
4. `npm run format` leaves `git status` clean afterwards.
5. `npm run preview` boots, renders, no new console errors.
6. `git diff package.json`: no caret range changes its major.
7. Lockfile diff only touches updated packages and their needed transitives.
8. User smoke test before merge: load, edit, save, reload persists.

## Design

- Use `npm update --save`: raises manifest ranges and updates the existing lockfile, no regeneration.
- Never delete `package-lock.json` or `node_modules`; start from `npm ci` in the new worktree.
- Run on Node 24; Vite 7 needs >= 20.19, so this is fine.
- Majors stay out because `npm update` respects carets; a `^0.x` range would need a manual check.

## Steps

1. Create worktree from `origin/main`, branch per user rules; run `npm ci`.
2. Run `npm outdated` and save the baseline (Current, Wanted, Latest).
3. Run `npm update --save`; commit `package.json` and `package-lock.json` as one commit.
4. Compare `git diff package.json` to the baseline; revert any major jump with an exact `npm install pkg@^<major>`.
5. Run `npm run lint` (it uses `--fix`; review the auto-fixes); fix each new finding in `src/`, one commit per rule.
6. Run `npm run format`; if files change, commit them separately as the Prettier reformat.
7. Run `npm run build`; fix build breaks, commit separately.
8. Run the final checklist below and hand off for the user smoke test.

## Final checklist

- `npm outdated` shows only majors; `npm run lint`, `npm run build` pass.
- `npm run format` then `git status` clean.
- `npm run preview`, open page, console clean.
- `git diff origin/main -- package.json` has no major change.
- `git diff --stat` shows only the allowed files.

## Risks and open questions

- `eslint-plugin-react-hooks` or `import-x` minors may add rules; fix the code, never disable.
- `npm update` can bump unrelated transitives; accept only what is needed, inspect the lockfile diff.
- `lodash` 4.17.21 to 4.18.1 and `url-join` 5.0.0 to 5.2.0 deserve a changelog glance.
- Settled: `npm update --save` is fine; the spec's Limits allow raised ranges in `package.json`.
