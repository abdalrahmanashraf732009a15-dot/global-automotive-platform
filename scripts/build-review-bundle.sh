#!/usr/bin/env bash
# Builds the review package the owner asked for: one zip, applied-tested against a
# clean clone of the base commit.
#
#   scripts/build-review-bundle.sh <base-sha> [out-dir]
#
# What goes in:
#   changes.patch        every change on the branch, on its original paths.
#                        `git add -N` first, so new files are not silently dropped
#                        from a plain `git diff`, and --binary so binaries survive.
#   branch.bundle        the whole branch as a git bundle, the complete form.
#   FILES.txt            modified / added / deleted, one line each.
#   REPORT.md            the report, copied in when it exists.
#   screenshots/         before/after, one file each, copied in when they exist.
#   docs/                the working notes and the frozen data snapshot.
#
# The test: a clean clone of the base commit, `git apply --check` on the patch,
# then apply it and run the gates there. A package that does not apply is not
# ready, and this script says so and leaves the zip unbuilt.
set -euo pipefail

BASE="${1:?usage: build-review-bundle.sh <base-sha> [out-dir]}"
OUT="${2:-/downloads}"
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
HEAD_SHA="$(git rev-parse HEAD)"
WORK="$(mktemp -d)"
ZIP="$OUT/VISION-review-bundle.zip"

echo "base  $BASE"
echo "head  $HEAD_SHA ($BRANCH)"

# 1. The patch. add -N makes the new files visible to diff without staging content.
#
# Two patches, on purpose. changes.patch is the text: every source, style, message
# and data change, readable end to end. The images are 102 files and, as base64
# inside a diff, they are three quarters of the file and none of the review, so
# they are listed in binaries.txt and carried complete by branch.bundle instead.
# Stage first, then diff, and force full 40-character index lines: git 2.34
# writes an abbreviated index line for a new file ("index 0000000..4383687"),
# and `git apply` refuses a binary stanza without the full line. The text patch
# also leaves the images out entirely (they are three quarters of the diff and
# none of the review); the complete form is changes-with-binaries.patch and
# branch.bundle.
git add -A .
mapfile -t BINS < <(git diff --numstat "$BASE" | awk '$1=="-"||$2=="-"{print $3}')
EXCL=()
for f in "${BINS[@]}"; do EXCL+=(":(exclude,literal)$f"); done
git -c core.abbrev=40 diff "$BASE" -- . "${EXCL[@]}" > "$WORK/changes.patch"
git -c core.abbrev=40 diff "$BASE" --binary > "$WORK/changes-with-binaries.patch"
git diff --name-status "$BASE" > "$WORK/FILES.txt"
git diff --numstat "$BASE" | awk '$1=="-"||$2=="-"{print $3}' > "$WORK/binaries.txt"

# 2. The branch, complete.
git bundle create "$WORK/branch.bundle" "$BASE..$BRANCH" >/dev/null

# 3. The test: a clean clone at the base commit, patch applied, gates run there.
CLEAN="$WORK/clean"
git clone --quiet --no-hardlinks . "$CLEAN"
git -C "$CLEAN" checkout --quiet "$BASE"
if ! git -C "$CLEAN" apply --check "$WORK/changes.patch"; then
  echo "FAIL: the readable text patch does not apply to a clean $BASE. The package is not ready." >&2
  exit 1
fi
# The applied tree is the full patch: the text one leaves the images out, and a
# deleted image left behind makes check:licenses fail on a file the branch does
# not ship. Both patches are checked against the clean clone; the full one is
# what the gates run on, so the gates see exactly the branch's content.
if ! git -C "$CLEAN" apply --check "$WORK/changes-with-binaries.patch"; then
  echo "FAIL: the full patch does not apply to a clean $BASE. The package is not ready." >&2
  exit 1
fi
git -C "$CLEAN" apply "$WORK/changes-with-binaries.patch"
echo "patch applies cleanly to a clean $BASE"

if [ -d node_modules ]; then
  # The clone has no dependencies of its own; borrow this checkout's so the gates
  # can run. The report says the gates ran this way.
  ln -s "$PWD/node_modules" "$CLEAN/node_modules"
  for pkg in apps/web apps/api packages/ui packages/db; do
    [ -d "$pkg/node_modules" ] && ln -s "$PWD/$pkg/node_modules" "$CLEAN/$pkg/node_modules"
  done
fi

GATES="typecheck lint format:check test:unit test:i18n test:i18n-render test:phase check:bidi check:contrast check:licenses"
: > "$WORK/gates.txt"
for g in $GATES; do
  printf '%s: ' "$g" >> "$WORK/gates.txt"
  if (cd "$CLEAN" && pnpm -s "$g" >"$WORK/gate-$g.log" 2>&1); then echo OK >> "$WORK/gates.txt"; else echo FAIL >> "$WORK/gates.txt"; fi
done
if grep -q FAIL "$WORK/gates.txt"; then
  echo "FAIL: a gate failed in the clean clone:" >&2
  cat "$WORK/gates.txt" >&2
  for g in $GATES; do
    if grep -qx "$g: FAIL" "$WORK/gates.txt"; then
      echo "--- $g (last 12 lines) ---" >&2
      tail -12 "$WORK/gate-$g.log" >&2
    fi
  done
  exit 1
fi
echo "gates in the clean clone:"; cat "$WORK/gates.txt"

# 4. Assemble.
STAGE="$WORK/stage"
mkdir -p "$STAGE/screenshots"
cp "$WORK/changes.patch" "$WORK/changes-with-binaries.patch" "$WORK/branch.bundle" \
   "$WORK/FILES.txt" "$WORK/binaries.txt" "$WORK/gates.txt" "$STAGE/"
[ -f docs/reports/VISION-REVIEW.md ] && cp docs/reports/VISION-REVIEW.md "$STAGE/REPORT.md"
cp -r docs/data "$STAGE/docs-data" 2>/dev/null || true
cp docs/reports/VISION-review-notes.md "$STAGE/" 2>/dev/null || true
cp /downloads/*-before-*.png /downloads/*-after-*.png "$STAGE/screenshots/" 2>/dev/null || true
{
  echo "VISION review bundle"
  echo "base: $BASE"
  echo "head: $HEAD_SHA ($BRANCH)"
  echo "built: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo
  echo "This is local, unpushed work. The live site serves an older commit"
  echo "(gh-pages at 95592a3) and is no evidence that these changes shipped."
  echo "Nothing was merged, deployed, or applied to a shared database."
  echo "The package does not mean the work is approved or ready to merge."
} > "$STAGE/README.txt"

mkdir -p "$OUT"
( cd "$STAGE" && zip -qr "$ZIP" . )
echo "wrote $ZIP"
