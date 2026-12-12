#!/usr/bin/env bash
# Check an evidence bundle: its SHA256, the files it must carry, and its own
# manifest.
#
#   bash scripts/verify-bundle.sh [evidence-<ts>.tar.gz]
#
# With no argument it takes the newest bundle under .evidence-m0/.
#
# There is no verify-bundle.sh on feat/vision-phase-a. Pull request #151
# (docs/final-report) adds one for the Order-004 bundle, with its own required
# list. This one verifies either bundle: the SHA file, the core files every
# bundle has, and the bundle's own MANIFEST.sha256 when it carries one.
set -uo pipefail

ROOT=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
cd "$ROOT" || exit 1

BUNDLE=${1:-}
if [[ -z "$BUNDLE" ]]; then
  BUNDLE=$(ls -t .evidence-m0/evidence-*.tar.gz 2>/dev/null | head -1)
  [[ -z "$BUNDLE" ]] && { echo "no bundle given and none found under .evidence-m0/" >&2; exit 1; }
fi
[[ -f "$BUNDLE" ]] || { echo "not a file: $BUNDLE" >&2; exit 1; }

FAIL=0

# 1. SHA256
SHA_FILE=""
for candidate in docs/reports/m0-bundle-sha256.txt docs/reports/bundle-sha256.txt; do
  [[ -f "$candidate" ]] && { SHA_FILE=$candidate; break; }
done

if [[ -z "$SHA_FILE" ]]; then
  echo "⚠️  no SHA file found (docs/reports/m0-bundle-sha256.txt or bundle-sha256.txt)"
else
  read -r EXPECTED NAMED < "$SHA_FILE" || true
  ACTUAL=$(sha256sum "$BUNDLE" | awk '{print $1}')
  if [[ "${NAMED:-}" != "$(basename "$BUNDLE")" ]]; then
    echo "⚠️  $SHA_FILE names ${NAMED:-nothing}, checking $BUNDLE anyway"
  fi
  if [[ "$EXPECTED" != "$ACTUAL" ]]; then
    echo "❌ SHA mismatch"
    echo "   expected: $EXPECTED  ($SHA_FILE)"
    echo "   actual:   $ACTUAL  ($BUNDLE)"
    exit 1
  fi
  echo "✅ SHA256 matches $SHA_FILE"
fi

# 2. Extract
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
tar -xzf "$BUNDLE" -C "$TMP" || { echo "❌ cannot extract $BUNDLE"; exit 1; }
DIR=$(find "$TMP" -maxdepth 1 -mindepth 1 -type d | head -1)
[[ -z "$DIR" ]] && { echo "❌ the archive holds no directory"; exit 1; }

# 3. Required files
REQUIRED=(
  head.txt
  branch.txt
  status.txt
  log.txt
  verify.log
  m0-final-report.md
  m0-program-delivery.md
  sources.tsv
  MANIFEST.sha256
)
MISSING=0
for f in "${REQUIRED[@]}"; do
  if [[ ! -f "$DIR/$f" ]]; then
    echo "❌ missing: $f"
    MISSING=$((MISSING + 1))
  fi
done
if [[ $MISSING -gt 0 ]]; then
  echo "❌ $MISSING required file(s) missing"
  exit 1
fi
echo "✅ all required files present"

# 4. The bundle's own manifest
if ( cd "$DIR" && sha256sum -c --quiet MANIFEST.sha256 >/dev/null 2>&1 ); then
  COUNT=$(wc -l < "$DIR/MANIFEST.sha256" | tr -d ' ')
  echo "✅ MANIFEST.sha256 verifies ($COUNT files)"
else
  echo "❌ MANIFEST.sha256 does not verify — a file was changed or added after the bundle was built"
  ( cd "$DIR" && sha256sum -c MANIFEST.sha256 2>&1 | grep -v ': OK$' | head -10 )
  FAIL=1
fi

# 5. Every work-package report that was meant to be pulled is in the bundle
if [[ -f "$DIR/sources.tsv" ]]; then
  BAD=$(awk -F'\t' 'NR>1 && $4=="MISSING" {print $2" "$3}' "$DIR/sources.tsv")
  PULLED=$(awk -F'\t' 'NR>1 && $4!="MISSING" && $4!="derived" {n++} END {print n+0}' "$DIR/sources.tsv")
  if [[ -n "$BAD" ]]; then
    echo "❌ a source the bundle names was not found on its branch:"
    echo "$BAD" | sed 's/^/   /'
    FAIL=1
  else
    echo "✅ $PULLED work-package artifact(s) pulled from their own branches, every source found"
  fi
fi

echo
if [[ $FAIL -eq 0 ]]; then
  echo "✅ bundle verified: $BUNDLE"
  exit 0
fi
echo "❌ bundle has problems: $BUNDLE"
exit 1
