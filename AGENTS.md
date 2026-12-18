# AGENTS.md — open-sky (Open Sky VR)

Real-time 360° planetarium web app (Vue 3 + TypeScript + Three.js) with a native Android WebView shell (`android/`) that bundles the web build and exposes rotation-vector sensors, Cardboard stereo VR and AR passthrough.

## Android APK release standard (mandatory)

All hdlopesrocha projects with Android APKs share one GitHub Releases asset naming convention:

| Asset | Pattern | Purpose |
| --- | --- | --- |
| Versioned APK | `<App>-v<X.Y.Z>.apk` | Immutable APK for release tag `vX.Y.Z` |
| Latest alias | `<App>-latest.apk` | Byte-identical copy of the versioned APK, refreshed on every stable release |

Rules:

- Every stable GitHub Release MUST attach both the versioned APK and the latest alias (plus the checksum file / notes where the repo publishes them).
- Public download links MUST target the latest alias via `https://github.com/hdlopesrocha/<repo>/releases/latest/download/<App>-latest.apk` so they always resolve to the newest stable release.
- Never publish debug or unsigned APKs; never move, delete or reuse a published tag — bump the version instead.
- Keep `src/lib/appLinks.ts`, `.github/workflows/release.yml`, `docs/RELEASING.md`, release notes and portfolio links aligned with these asset names.
- For this repository `<App>` is `OpenSkyVR`: `OpenSkyVR-vX.Y.Z.apk` and `OpenSkyVR-latest.apk`, for example:
  - `OpenSkyVR-v1.1.1.apk`
  - `OpenSkyVR-latest.apk`
  - latest URL: `https://github.com/hdlopesrocha/open-sky/releases/latest/download/OpenSkyVR-latest.apk`

### Local build artifacts vs release assets

`make android-release` stages the locally built signed APK/checksum at `./OpenSkyVR-release.apk` and `./OpenSkyVR-debug.apk` (committed inputs for the workflow fallback). GitHub Release assets are published by `.github/workflows/release.yml` as `OpenSkyVR-vX.Y.Z.apk`, `OpenSkyVR-latest.apk` and `OpenSkyVR-vX.Y.Z.apk.sha256`; never upload `OpenSkyVR-debug.apk` to a release.

## Release procedure

```bash
make version-bump VERSION=X.Y.Z   # package.json + package-lock.json (single source of truth)
# update CHANGELOG.md with ## [X.Y.Z]
make release-check
make android-release              # signed release APK (needs android/keystore.properties)
git add package.json package-lock.json CHANGELOG.md OpenSkyVR-release.apk OpenSkyVR-debug.apk
git commit -m "chore(release): vX.Y.Z"
git tag -a vX.Y.Z -m "Open Sky vX.Y.Z" && git push origin master vX.Y.Z
```

Pushing the tag (or dispatching `release.yml` with an existing tag) verifies `versionName`, builds/reuses the signed APK, publishes the standard assets and updates notes. After release, run `make gh-pages` so https://hdlopesrocha.github.io/open-sky/ serves the web app pointing at `OpenSkyVR-latest.apk`.

## Verification

- `make release-check` (version, lockfile, CHANGELOG, typecheck)
- `make android-release` and `apksigner verify --print-certs OpenSkyVR-release.apk`
- `curl -sIL https://github.com/hdlopesrocha/open-sky/releases/latest/download/OpenSkyVR-latest.apk | grep -i '^HTTP/'`
- Confirm `OpenSkyVR-vX.Y.Z.apk` and `OpenSkyVR-latest.apk` are attached and byte-identical (and no debug APK is attached).
