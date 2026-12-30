#!/usr/bin/env bash
set -euo pipefail

TS=$(date +%Y%m%d-%H%M)
OUT="evidence-${TS}"
mkdir -p "$OUT"

git rev-parse HEAD > "$OUT/head.txt"
git status --porcelain > "$OUT/status.txt"
git log --oneline -50 > "$OUT/log.txt"

pnpm verify 2>&1 | tee "$OUT/verify.log" || true
pnpm check:licenses 2>&1 | tee "$OUT/licenses.log" || true
pnpm check:phase 2>&1 | tee "$OUT/phase.log" || true
pnpm check:bidi 2>&1 | tee "$OUT/bidi.log" || true
pnpm check:contrast 2>&1 | tee "$OUT/contrast.log" || true
pnpm build 2>&1 | tee "$OUT/build.log" || true
pnpm test:unit 2>&1 | tee "$OUT/unit.log" || true
pnpm test:db 2>&1 | tee "$OUT/db.log" || true

gh pr list --state open --limit 500 \
  --json number,title,isDraft,mergeable,statusCheckRollup \
  > "$OUT/open-prs.json" || true

cp docs/reports/*.md "$OUT/" 2>/dev/null || true
cp docs/reports/*.tsv "$OUT/" 2>/dev/null || true
cp docs/reports/*.json "$OUT/" 2>/dev/null || true

tar -czf "${OUT}.tar.gz" "$OUT"
sha256sum "${OUT}.tar.gz" > docs/reports/bundle-sha256.txt
echo "Wrote ${OUT}.tar.gz"
echo "SHA256 written to docs/reports/bundle-sha256.txt"
