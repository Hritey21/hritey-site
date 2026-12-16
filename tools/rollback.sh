#!/usr/bin/env bash
# One-step rollback of the HRITEY app + hritey.com to the last good version.
#
#   tools/rollback.sh                                # newest last-good-* tag, commit locally only
#   tools/rollback.sh last-good-2026-12-15 --push    # a named tag, and deploy
#
# On an up-to-date main, restores the code (app/, assets/, index.html, 404.html,
# credits.html, push-worker/) exactly as it was at the tag, removes code files
# added since then, and commits. data/ and audio/ are NOT touched, so the daily
# verses and linked Shorts stay. GitHub Pages deploys main, so --push makes the
# rollback live in 1-2 minutes; open apps pick it up on their next open (the
# shell is network-first and the old service worker has a different cache name).
# The push worker (notifications) is separate: cd push-worker && npx wrangler rollback
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
TAG=""; PUSH="no"
for a in "$@"; do if [ "$a" = "--push" ]; then PUSH="yes"; else TAG="$a"; fi; done
git fetch -q origin main --tags || true
if [ -z "$TAG" ]; then TAG="$(git tag -l 'last-good-*' --sort=-creatordate | head -1)"; fi
[ -n "$TAG" ] || { echo "No last-good-* tag found." >&2; exit 1; }
git rev-parse -q --verify "$TAG^{commit}" >/dev/null || { echo "Tag $TAG not found." >&2; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Working tree is not clean; commit or stash first." >&2; exit 1; }
git checkout -q main
git pull -q --ff-only origin main
PATHS="app assets index.html 404.html credits.html push-worker"
git checkout "$TAG" -- $PATHS
added="$(git diff --name-only --diff-filter=A "$TAG" HEAD -- $PATHS || true)"
if [ -n "$added" ]; then echo "$added" | xargs git rm -q -f --; fi
if git diff --cached --quiet; then echo "Already at $TAG; nothing to roll back."; exit 0; fi
git commit -q -m "Roll back app and site to $TAG (daily content kept)"
echo "Rolled back to $TAG in commit $(git rev-parse --short HEAD)."
if [ "$PUSH" = "yes" ]; then git push origin main; echo "Pushed. hritey.com updates in 1-2 minutes.";
else echo "Not pushed. To make it live: git push origin main"; fi
