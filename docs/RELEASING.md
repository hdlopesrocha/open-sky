# Release protocol

Open Sky versions and releases are managed on GitHub:

- **Version tags** follow `vMAJOR.MINOR.PATCH` (for example `v1.0.1`) and are the canonical release identifiers.
- **GitHub Releases** are the canonical Android download channel:
  - latest release: <https://github.com/hdlopesrocha/open-sky/releases/latest>
  - latest signed APK: <https://github.com/hdlopesrocha/open-sky/releases/latest/download/OpenSkyVR-latest.apk>
  - full history: <https://github.com/hdlopesrocha/open-sky/releases>
- **GitHub Actions** (`.github/workflows/release.yml`) verifies the version and changelog, builds the
  web app and signed release APK, attaches the APK and its SHA-256 checksum and publishes the GitHub
  Release whenever a version tag is pushed.
- **GitHub Pages** (<https://hdlopesrocha.github.io/open-sky/>) serves the web app only via the
  `gh-pages` branch (updated with `make gh-pages`). It never hosts APK files: all APK downloads come
  from GitHub Release assets.

## Versioning rules

Open Sky uses [Semantic Versioning 2.0.0](https://semver.org/) with a leading `v` on git tags.

| Change | Bump |
| --- | --- |
| Incompatible changes to user data/settings, the web API, or the project structure users depend on | `MAJOR` |
| New user-visible features or data layers, backwards compatible | `MINOR` |
| Bug fixes, documentation, release tooling, dependency or asset updates | `PATCH` |
| Release candidate / beta preview | Pre-release suffix: `v1.2.0-rc.1` |

### Single source of truth

`package.json` `version` is the only version number maintained by hand. Everything else derives from it:

| Consumer | How it gets the version |
| --- | --- |
| Web app UI (`AboutModal.vue`, onboarding/download card) | Vite `define` injects `__APP_VERSION__` from `package.json`; `src/lib/appLinks.ts` re-exports it as `APP_VERSION` / `ANDROID_APP_VERSION` |
| Android app `versionName` | `android/app/build.gradle` reads the root `package.json` |
| Android app `versionCode` | Derived in Gradle and `scripts/bump-version.mjs`: `major*10000 + minor*100 + patch` (`1.2.3` → `10203`) |
| `package-lock.json` | Updated together with `package.json` by `scripts/bump-version.mjs` |
| Git tag | `v<package.json version>`; enforced by `scripts/check-version.sh` |
| Release notes | `## [<version>]` section of `CHANGELOG.md`, extracted by `scripts/release-notes.sh` |

Do not hardcode version strings in `src/` or `android/`; change `package.json` with the bump script and
rebuild. `make release-check` (or `scripts/check-version.sh`) fails if the tag, `package.json`,
`package-lock.json` and `CHANGELOG.md` disagree.

## Release contents

Each GitHub Release attaches:

| Asset | Description |
| --- | --- |
| `OpenSkyVR-vX.Y.Z.apk` | Versioned signed release APK with the bundled web app (immutable for tag `vX.Y.Z`) |
| `OpenSkyVR-latest.apk` | Byte-identical latest alias of the versioned APK, uploaded on every release |
| `OpenSkyVR-vX.Y.Z.apk.sha256` | `sha256sum` checksums for both release APKs |
| GitHub's auto-generated source archive (`Source code (zip)` / `(tar.gz)`) | Source tree at the tag |

Release APK assets follow the shared hdlopesrocha convention: `<App>-v<X.Y.Z>.apk` for the
immutable versioned build and `<App>-latest.apk` for the stable latest alias. For Open Sky
`<App>` is `OpenSkyVR`.

The release notes come from the matching `## [<version>]` section of `CHANGELOG.md`, followed by links
to the web app, APK checksum and tagged source.

The web app links its **Download the Android app** buttons to
`https://github.com/hdlopesrocha/open-sky/releases/latest/download/OpenSkyVR-latest.apk`, so a new
GitHub Release becomes the default download as soon as it is published (drafts and prereleases are
ignored by `releases/latest`). Override the link at build time with `VITE_ANDROID_APK_URL` if needed.

## GitHub Actions release workflow

`.github/workflows/release.yml` runs with `contents: write` permission and is serialized per tag via
`concurrency`. It is triggered by:

1. **Pushing a version tag** `v*.*.*` — the normal release path.
2. **Manual dispatch** (`workflow_dispatch`) with an existing tag input — used to backfill or republish
   a release for a tag that already exists (for example `v1.0.0`).
3. **Pushing a change to the workflow file on `master`** — backstop that resolves the tag from the
   current `package.json` version and publishes its release if missing. The job is idempotent: if the
   release already exists it updates the notes and re-uploads the assets with `--clobber`.

The job:

1. Checks out release tooling (`CHANGELOG.md`, scripts, workflow) from the default branch and the
   release source at the requested tag.
2. Runs `scripts/check-version.sh vX.Y.Z` to confirm tag, root `version`, `package-lock.json` and the
   changelog section match.
3. Installs Node 22 / Java 17 / Android SDK 35 and runs `npm ci` and `npm run build` in the tagged tree.
4. Builds the signed release APK from source when the signing secrets below are configured. Otherwise it
   falls back to the signed `OpenSkyVR-release.apk` committed at the tag and emits a workflow warning.
5. Verifies the APK signature with `apksigner` and that `versionName` matches the tag version with `aapt`.
6. Stages the standard release assets `OpenSkyVR-vX.Y.Z.apk` (versioned) and `OpenSkyVR-latest.apk`
   (byte-identical alias), writes `OpenSkyVR-vX.Y.Z.apk.sha256`, generates notes from the changelog and
   runs `gh release create` (or `gh release edit` + `gh release upload --clobber` if the release already
   exists).

Tags containing a SemVer pre-release suffix (`v1.2.0-rc.1`) are created with `--prerelease`, so they do
not become the `latest` release.

### Android signing secrets

For CI-built release APKs, configure these repository secrets in
**Settings → Secrets and variables → Actions**:

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Base64-encoded `android/keystore/opensky-release.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password (`storePassword`) |
| `ANDROID_KEY_ALIAS` | Key alias (`keyAlias`, e.g. `opensky`) |
| `ANDROID_KEY_PASSWORD` | Key password (`keyPassword`) |

Encode the keystore as a single line (copy the output into the secret value):

```bash
base64 -w0 android/keystore/opensky-release.jks    # Linux
base64 -i android/keystore/opensky-release.jks | pbcopy   # macOS
```

The keystore and `android/keystore.properties` are git-ignored. Back them up securely: losing the key
means future APKs cannot upgrade installed copies (Android requires the same signing key), and leaking
it lets someone publish updates that Android accepts as Open Sky.

If the secrets are not configured (forks, bootstrapping, a maintenance release built locally), the
workflow uses the committed root `OpenSkyVR-release.apk` from the tag after verifying its signature and
`versionName`. Configure the secrets for reproducible source-built releases.

## Standard release procedure

Run from the repository root on a clean `master` synced with `origin`.

```bash
# 0. Start from an up-to-date, clean default branch
git checkout master
git pull --ff-only origin master
git status --short                 # must be empty

# 1. Choose the next version (SemVer) and bump the single source of truth
make version-bump VERSION=1.0.1    # updates package.json + package-lock.json
make version                       # shows version + derived Android versionCode

# 2. Update CHANGELOG.md
#    - Move the relevant entries from [Unreleased] into a new dated section:
#        ## [1.0.1] - YYYY-MM-DD
#    - Add/update the compare links at the bottom of the file.
#    - Leave [Unreleased] at the top for future work.
#    - Run:
make release-notes                 # verify the section renders as expected

# 3. Build and verify the artifacts locally
make release-check                 # version/changelog validation + vue-tsc
make android-release               # signed APK (needs android/keystore.properties)
make android-debug                 # refresh debug APK (optional but tracked)
aapt dump badging OpenSkyVR-release.apk | head -1   # versionName == package.json version
apksigner verify --print-certs OpenSkyVR-release.apk
```

Commit the version bump, changelog and refreshed APKs, create an annotated tag, and push both. Pushing
the tag triggers the Release workflow:

```bash
git add package.json package-lock.json CHANGELOG.md OpenSkyVR-release.apk OpenSkyVR-debug.apk
git commit -m "chore(release): v1.0.1"
git tag -a v1.0.1 -m "Open Sky v1.0.1"
git push origin master
git push origin v1.0.1
```

4. **Watch the workflow** — GitHub → Actions → **Release**, or with the GitHub CLI:

   ```bash
   gh run list --workflow release.yml --limit 5
   gh run watch
   ```

   If it fails, fix the cause on `master` and either re-run the workflow or dispatch it for the tag:
   `gh workflow run release.yml -f tag=v1.0.1` (or use **Run workflow** in the Actions UI). If the
   tag itself is wrong and unpublished, delete the broken tag locally/remotely and start over from the
   version bump; do not move a tag after a Release is published.

5. **Publish the web app** (Pages serves the web app only; no APK is copied to `gh-pages`):

   ```bash
   make gh-pages
   ```

6. **Verify the public release**:

   ```bash
   curl -sIL https://github.com/hdlopesrocha/open-sky/releases/latest/download/OpenSkyVR-latest.apk | grep -i '^HTTP/'
   curl -sL -o /tmp/OpenSkyVR-latest.apk \
     https://github.com/hdlopesrocha/open-sky/releases/latest/download/OpenSkyVR-latest.apk
   curl -sL -o /tmp/OpenSkyVR-vX.Y.Z.apk.sha256 \
     https://github.com/hdlopesrocha/open-sky/releases/latest/download/OpenSkyVR-vX.Y.Z.apk.sha256
   # Run from /tmp after renaming the downloaded APK to OpenSkyVR-latest.apk or OpenSkyVR-vX.Y.Z.apk
   sha256sum /tmp/OpenSkyVR-latest.apk
   apksigner verify --print-certs /tmp/OpenSkyVR-latest.apk
   ```

   Check that the release page shows the expected tag, notes and both APK assets, and that
   <https://hdlopesrocha.github.io/open-sky/> serves the updated web bundle.

### Post-release checklist

- [ ] `package.json` / `package-lock.json` version matches the tag `vX.Y.Z`.
- [ ] `CHANGELOG.md` has a dated `## [X.Y.Z]` section and updated compare links.
- [ ] Tag `vX.Y.Z` is pushed and the **Release** workflow is green.
- [ ] GitHub Release lists `OpenSkyVR-vX.Y.Z.apk`, `OpenSkyVR-latest.apk` and `OpenSkyVR-vX.Y.Z.apk.sha256` (byte-identical APKs).
- [ ] `releases/latest/download/OpenSkyVR-latest.apk` resolves to the new version.
- [ ] APK `versionName` equals `X.Y.Z` and signature verification passes.
- [ ] Web app deployed with `make gh-pages` and the download buttons point to GitHub Releases
      (the Pages site hosts no APK files).
- [ ] `[Unreleased]` section opened for the next cycle.

## Pre-releases

Use a SemVer pre-release tag such as `v1.2.0-rc.1` when testing a release candidate:

- Bump `package.json` to `1.2.0-rc.1` with `make version-bump VERSION=1.2.0-rc.1`; Android `versionName`
  keeps the suffix and `versionCode` uses the `1.2.0` numeric base.
- Add a `## [1.2.0-rc.1] - YYYY-MM-DD` section to `CHANGELOG.md`.
- Tag and push as usual. The workflow creates the GitHub Release with `--prerelease`.
- Pre-releases do not satisfy `releases/latest`, so the public download link keeps pointing at the last
  stable release.
- Promote by bumping to the final version (`1.2.0`), moving the changelog notes into the final section
  and running the normal procedure. Do not reuse/remove the pre-release tag after publishing.

## Hotfix release

For a bug in a published version:

1. Branch from the release tag: `git switch -c hotfix/x.y.Z vX.Y.Z`.
2. Make the minimal fix and add tests/verification notes.
3. Update `CHANGELOG.md` under a new `## [X.Y.Z] - YYYY-MM-DD` section (patch bump).
4. Run `make version-bump VERSION=X.Y.Z`, `make release-check`, rebuild APKs and commit.
5. Either merge the branch into `master` and tag on `master`, or tag the verified hotfix commit directly
   (ensure `master` receives the same fix/changelog/version afterwards). Push `master` and the new tag,
   then run the normal workflow and `make gh-pages` steps.

## Withdrawing, rollback and yanking

Tags and published releases are immutable history. Prefer shipping a fix in the next patch release.

- **Bad but installable release:** mark the GitHub Release as a prerelease or publish a fixed patch.
  Marking a release as a prerelease makes GitHub's `releases/latest` point at the previous stable
  release, so the web app's default download stops offering the bad APK:

  ```bash
  gh release edit v1.0.1 --prerelease
  ```

  If a new fixed release is already out, ensure **Set as the latest release** is enabled on the good
  release in the GitHub Releases UI.
- **Broken CI workflow / missing asset:** fix `master`, then re-run or dispatch the workflow for the same
  tag (assets are replaced with `--clobber`).
- **Only if essential (e.g. leaked signing key or a completely broken upload):** delete the GitHub
  Release (`gh release delete vX.Y.Z --yes`) while keeping the tag, rotate the signing key and publish a
  new patch release. Never reuse a version number for different code and never force-push a tag that has
  a published GitHub Release.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Workflow fails at **Validate version and changelog** | Tag must equal `v<package.json version>`, `package-lock.json` must match, and `CHANGELOG.md` must contain `## [<version>]` |
| Workflow fails because tag does not exist | Push the tag (`git push origin vX.Y.Z`) before dispatching manually |
| **APK versionName does not match release** | Rebuild `OpenSkyVR-release.apk` after bumping `package.json` (`make android-release`), or rely on CI signing secrets so the workflow builds from source |
| Signing secrets warning in CI | Add the four `ANDROID_*` secrets; the fallback committed APK is intended for bootstrapping/forks |
| `releases/latest` still serves the old APK | Check the new release is not marked prerelease/draft and is set as **Latest**; allow a minute for CDN caching |
| Pages shows old web bundle | Run `make gh-pages` after the release; check the Pages deployment from the `gh-pages` branch |
| APK link points somewhere other than GitHub Releases | Download buttons use `releases/latest/download/OpenSkyVR-latest.apk`; rebuild the web app (`make build` / `make gh-pages`) after editing `appLinks.ts` |
| Old Pages APK URL still cached | Pages no longer publishes APK files; the next `make gh-pages` deploy removes them from the `gh-pages` tree (CDN cache may take a moment) |

## Local reference

| Command | Purpose |
| --- | --- |
| `make version` / `node scripts/bump-version.mjs` | Show current version and Android versionCode |
| `make version-bump VERSION=x.y.z` | Update package.json + package-lock.json |
| `make release-check` | Validate tag/version/changelog (current package version) + typecheck |
| `bash scripts/check-version.sh vX.Y.Z` | Validate a specific tag against the tree and changelog |
| `make release-notes` / `bash scripts/release-notes.sh vX.Y.Z` | Preview extracted changelog notes |
| `make android-release` | Build signed release APK (`OpenSkyVR-release.apk`) locally |
| `make android-debug` | Build debug APK (`OpenSkyVR-debug.apk`) |
| `make gh-pages` | Build for GitHub Pages and push `dist/` only (no APK files) |
