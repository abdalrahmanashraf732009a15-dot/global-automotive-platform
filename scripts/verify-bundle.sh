#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 <evidence-bundle.tar.gz>"
  exit 1
fi

BUNDLE="$1"

# 1. SHA check
EXPECTED=$(awk '{print $1}' docs/reports/bundle-sha256.txt 2>/dev/null || true)
if [[ -z "$EXPECTED" ]]; then
  echo "⚠️  docs/reports/bundle-sha256.txt not found — skipping SHA check"
else
  ACTUAL=$(sha256sum "$BUNDLE" | awk '{print $1}')
  if [[ "$EXPECTED" != "$ACTUAL" ]]; then
    echo "❌ SHA mismatch"
    echo "   expected: $EXPECTED"
    echo "   actual:   $ACTUAL"
    exit 1
  fi
  echo "✅ SHA matches"
fi

# 2. Required files
TMP=$(mktemp -d)
tar -xzf "$BUNDLE" -C "$TMP"
DIR=$(find "$TMP" -maxdepth 1 -type d -name 'evidence-*' | head -1)

REQUIRED=(
  head.txt
  status.txt
  log.txt
  verify.log
  build.log
  final-report.md
  program-delivery-comment.md
  evidence-bundle.md
)

missing=0
for f in "${REQUIRED[@]}"; do
  if [[ ! -f "$DIR/$f" ]]; then
    echo "❌ missing: $f"
    missing=$((missing + 1))
  fi
done

if [[ $missing -gt 0 ]]; then
  echo "❌ $missing required file(s) missing"
  rm -rf "$TMP"
  exit 1
fi

echo "✅ All required files present"
rm -rf "$TMP"
