#!/usr/bin/env bash
# Build the web app for GitHub Pages and publish dist/ + the signed release APK
# to the orphan gh-pages branch (optionally pushing to the git remote).
#
# Environment:
#   PAGES_BASE  sub-path base (default: /open-sky/)
#   APK_PATH    release APK to publish (default: ./OpenSkyVR-release.apk)
#   REMOTE      git remote to push to (default: origin)
#   PUSH        set to 1 to push gh-pages to REMOTE (default: 1)
#   SKIP_BUILD  set to 1 to reuse an existing dist/ build
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PAGES_BASE="${PAGES_BASE:-/open-sky/}"
case "$PAGES_BASE" in
  /*) ;;
  *) PAGES_BASE="/$PAGES_BASE" ;;
esac
case "$PAGES_BASE" in
  */) ;;
  *) PAGES_BASE="$PAGES_BASE/" ;;
esac

APK_PATH="${APK_PATH:-$ROOT/OpenSkyVR-release.apk}"
REMOTE="${REMOTE:-origin}"
PUSH="${PUSH:-1}"

if ! git rev-parse --git-dir >/dev/null 2>&1; then
  echo "publish-gh-pages: run inside a git repository" >&2
  exit 1
fi

if [ "${SKIP_BUILD:-0}" != "1" ]; then
  echo "Building web app for base $PAGES_BASE ..."
  VITE_BASE="$PAGES_BASE" npm run build
fi

if [ ! -f "$ROOT/dist/index.html" ]; then
  echo "publish-gh-pages: dist/index.html not found — run a build first" >&2
  exit 1
fi
if [ ! -f "$APK_PATH" ]; then
  echo "publish-gh-pages: release APK not found at $APK_PATH — run 'make android-release' first" >&2
  exit 1
fi
if ! grep -q "$PAGES_BASE" "$ROOT/dist/index.html"; then
  echo "publish-gh-pages: warning: dist/index.html does not reference base $PAGES_BASE" >&2
fi

STAGE="$(mktemp -d "${TMPDIR:-/tmp}/opensky-gh-pages.XXXXXX")"
INDEX_FILE="$(mktemp "${TMPDIR:-/tmp}/opensky-gh-pages-index.XXXXXX")"
rm -f "$INDEX_FILE"
trap 'rm -rf "$STAGE" "$INDEX_FILE"' EXIT

cp -a "$ROOT/dist/." "$STAGE/"
cp "$APK_PATH" "$STAGE/OpenSkyVR-release.apk"
touch "$STAGE/.nojekyll"

GIT_DIR="$(git rev-parse --absolute-git-dir)"
export GIT_DIR

# Preserve gh-pages history when the branch already exists locally or remotely.
PARENT=""
if git show-ref --verify --quiet refs/heads/gh-pages; then
  PARENT="$(git rev-parse refs/heads/gh-pages)"
elif git ls-remote --exit-code --heads "$REMOTE" gh-pages >/dev/null 2>&1; then
  git fetch --quiet "$REMOTE" gh-pages:refs/heads/gh-pages
  PARENT="$(git rev-parse refs/heads/gh-pages)"
fi

COMMIT="$(
  cd "$STAGE"
  export GIT_WORK_TREE="$STAGE" GIT_INDEX_FILE="$INDEX_FILE"
  git add -A
  TREE="$(git write-tree)"
  if [ -n "$PARENT" ]; then
    git commit-tree "$TREE" -p "$PARENT" -m "Deploy Open Sky site + Android release APK"
  else
    git commit-tree "$TREE" -m "Deploy Open Sky site + Android release APK"
  fi
)"

git update-ref refs/heads/gh-pages "$COMMIT"
echo "Updated gh-pages branch ($COMMIT) — site base $PAGES_BASE + APK ($(du -h "$APK_PATH" | cut -f1))"

if [ "$PUSH" = "1" ]; then
  echo "Pushing gh-pages to $REMOTE ..."
  git push "$REMOTE" refs/heads/gh-pages:refs/heads/gh-pages
fi
