# Update dependencies (minor and patch)

### Intent

- Bring every acms-ui dependency to its newest version within its current major ([#34](https://github.com/artcom/acms-ui/issues/34)).
- The stale-tab work ([artcom/acms-compose#1](https://github.com/artcom/acms-compose/issues/1)) then starts from current dependencies.
- No major-version migrations now. Those are [#39](https://github.com/artcom/acms-ui/issues/39) and the parked [#38](https://github.com/artcom/acms-ui/issues/38).

### Done when

- `npm outdated` → every "Current" equals "Wanted"; only major jumps remain.
- `npm run lint` → passes with no errors.
- `npm run build` → passes; `dist/` is produced.
- `npm run format` → leaves no further changes (any Prettier 3.x reformat is committed).
- `npm run preview` → the app boots and renders without new console errors (no acms-api is available here).
- Manual smoke test by the user before merging, against an acms-api: load content, edit a field, save, reload → the edit persists.

### Failed when

- Any package moves to a new major (for example React 19, Vite 8, ESLint 10, `styled-components` 6, `react-dropzone` 15+, `url-join` 6, `globals` 17, Babel 8).
- A lint rule from an updated plugin is silenced with `eslint-disable` instead of fixing the code.
- `package-lock.json` is regenerated from scratch, so indirect dependencies change beyond what the updates need.
- The UI shows new console errors or warnings at load, edit or save.

### Limits

- `package.json` ranges and `package-lock.json`, plus code changes that lint or build require after the update.
- No behaviour changes in the app.
- Dockerfile and `scripts/` unchanged. The Dockerfile's Node 18 is handled in #39.

### Touches

- [acms-ui: package.json](../../package.json) – dependency ranges raised to the newest minor or patch.
- [acms-ui: package-lock.json](../../package-lock.json) – resolved versions.
- [acms-ui: src/](../../src) – only where updated lint rules or Prettier formatting require it.

### Affects

- [acms-ui: scripts/build-and-package.sh](../../scripts/build-and-package.sh) – runs `npm install` and `npm run build` for releases → keeps working unchanged.
- [acms-ui: Dockerfile](../../Dockerfile) – `npm install`, then the Vite dev server on Node 18 → unchanged (Vite 7 already needs Node ≥ 20.19, so this is not a new break).
- [acms-ui: .github/workflows/release.yml](../../.github/workflows/release.yml) – triggers the static build on tags → keeps working unchanged.

### Load

- none
