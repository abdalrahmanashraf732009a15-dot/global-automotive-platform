#!/usr/bin/env bash
# Build the M0 (Order 005) evidence bundle.
#
# The bundle is NOT committed. Only docs/reports/m0-final-report.md,
# docs/reports/m0-program-delivery.md and the SHA256 file it writes are.
#
#   bash scripts/bundle-evidence-m0.sh [--with-build]
#
# What it collects, and where each piece comes from:
#   - the branch's own git state (head, branch, status, log, base);
#   - the check set this box can run, with the real exit code of each step;
#   - this branch's report and delivery note;
#   - each work package's report, read out of the branch that owns it with
#     `git show origin/<branch>:<path>` — none of those branches is merged, so
#     docs/reports/ here holds none of them. sources.tsv records the branch,
#     path and blob hash of every file pulled that way.
#
# The box has no Postgres server, no Docker and no Chrome, so `pnpm test`
# cannot pass here; the script records the failure it actually got instead of
# writing a log it did not produce. The per-branch test numbers in the report
# come from the verification run that had a database.
set -uo pipefail

ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "not inside a git repository" >&2; exit 1; }
cd "$ROOT" || exit 1

WITH_BUILD=0
for arg in "$@"; do
  case "$arg" in
    --with-build) WITH_BUILD=1 ;;
    -h|--help) sed -n '2,25p' "$0"; exit 0 ;;
    *) echo "unknown argument: $arg" >&2; exit 1 ;;
  esac
done

TS=$(date +%Y%m%d-%H%M)
OUT_DIR="$ROOT/.evidence-m0"
OUT="$OUT_DIR/evidence-m0-$TS"
mkdir -p "$OUT"

# ---------------------------------------------------------------- git state
git rev-parse HEAD > "$OUT/head.txt"
git rev-parse --abbrev-ref HEAD > "$OUT/branch.txt"
git status --porcelain > "$OUT/status.txt"
git log --oneline -30 > "$OUT/log.txt"
BASE=$(git merge-base HEAD origin/feat/vision-phase-a 2>/dev/null || true)
echo "${BASE:-unknown}" > "$OUT/base.txt"
git describe --always --dirty >> "$OUT/head.txt" 2>/dev/null || true

# ------------------------------------------------------- this branch's files
cp docs/reports/m0-final-report.md "$OUT/m0-final-report.md"
cp docs/reports/m0-program-delivery.md "$OUT/m0-program-delivery.md"

# ------------------------------------------- work package reports, by branch
SOURCES="$OUT/sources.tsv"
printf 'file\tbranch\tpath\tblob\n' > "$SOURCES"

pull() { # <outfile> <branch> <path>
  local outfile=$1 branch=$2 path=$3 blob
  if git cat-file -e "origin/$branch:$path" 2>/dev/null; then
    blob=$(git rev-parse "origin/$branch:$path")
    git show "origin/$branch:$path" > "$OUT/$outfile"
    printf '%s\t%s\t%s\t%s\n' "$outfile" "$branch" "$path" "$blob" >> "$SOURCES"
    echo "  pulled $outfile  <- $branch:$path"
  else
    printf '%s\t%s\t%s\t%s\n' "$outfile" "$branch" "$path" "MISSING" >> "$SOURCES"
    echo "  MISSING $outfile  <- $branch:$path" >&2
  fi
}

echo "collecting work package reports"
pull wp1-163-db-constraints-fix.md   chore/db-constraints-fix docs/reports/db-constraints-fix.md
pull wp1-164-ci-gates-status.md      chore/ci-gates          docs/reports/ci-gates-status.md
pull wp1-165-api-hardening.md        perf/api-hardening      docs/reports/api-hardening.md
pull wp1-166-lighthouse-after.md     perf/web-lighthouse     docs/reports/lighthouse-after.md
pull wp2-170-neon-readme.md          infra/neon-free         infra/neon/README.md
pull wp2-170-neon-schema.sql         infra/neon-free         infra/neon/schema.sql
pull wp2-171-vercel-setup.md         infra/vercel-preview    docs/reports/vercel-setup.md
pull wp2-172-r2-readme.md            infra/r2-storage        infra/r2/README.md
pull wp3-168-decisions.md            docs/adr-m0             docs/decisions.md
pull wp4-174-migration-0010-verify.txt       feat/db-schema-v2 docs/evidence/migration-0010-verify.txt
pull wp4-174-migration-0010-chain-verify.txt feat/db-schema-v2 docs/evidence/migration-0010-chain-verify.txt
pull wp5-173-vdv-design.md           feat/vdv-system         docs/reports/vdv-design.md
pull wp5-173-data-verification-report.md feat/vdv-system     docs/reports/data-verification-report.md
pull wp6-169-adr-0018-image-license-policy.md  feat/license-policy docs/adr/ADR-0018-image-license-policy.md
pull wp6-169-adr-0019-3d-license-policy.md     feat/license-policy docs/adr/ADR-0019-3d-license-policy.md
pull wp7-175-models.json             feat/3d-studio-foundation apps/web/src/data/3d/models.json

# Branches that ship code and no report: say so, so the gap is visible.
{
  echo "test/api-coverage (#167) ships tests and a regenerated docs/api/openapi.json; it adds no docs/reports file."
  echo "feat/3d-studio-foundation (#175) ships the studio and its page copy; it adds no docs/reports file."
  echo "docs/adr-m0 (#168) ships sixteen ADRs; their statuses are counted in the ADR index below."
} >> "$OUT/sources.tsv"

# ------------------------------------------------------------- ADR statuses
if git cat-file -e origin/docs/adr-m0:docs/adr 2>/dev/null; then
  : > "$OUT/wp3-168-adr-index.txt"
  for f in $(git ls-tree --name-only origin/docs/adr-m0:docs/adr | grep -E '^ADR-00(0[2-9]|1[0-7])'); do
    status=$(git show "origin/docs/adr-m0:docs/adr/$f" | grep -m1 -io 'ACCEPTED\|DRAFT\|PROPOSED' | head -1)
    printf '%s\t%s\n' "$f" "${status:-UNSTATED}" >> "$OUT/wp3-168-adr-index.txt"
  done
  printf '%s\tdocs/adr-m0\tdocs/adr/*\t%s\n' "wp3-168-adr-index.txt" "derived" >> "$SOURCES"
fi

# ------------------------------------------------------------------- checks
run_check() { # <label> <command...>
  local label=$1; shift
  local log="$OUT/check-$label.log"
  echo "=== $label: $* ===" | tee -a "$OUT/verify.log"
  local start end code
  start=$(date +%s)
  ( "$@" ) > "$log" 2>&1
  code=$?
  end=$(date +%s)
  {
    echo "--- exit $code, $((end - start))s"
    tail -n 40 "$log"
    echo
  } >> "$OUT/verify.log"
  echo "  $label: exit $code" >&2
  return 0
}

echo "running checks (this is the set this box can run)"
: > "$OUT/verify.log"
{
  echo "M0 evidence bundle — checks"
  echo "commit: $(cat "$OUT/head.txt")"
  echo "node: $(node -v 2>/dev/null || echo missing)  pnpm: $(pnpm -v 2>/dev/null || echo missing)"
  echo "date: $(date -Is)"
  echo
  echo "Not run here: pnpm build (needs a served API and a longer budget), Lighthouse and axe"
  echo "(no Chrome), compose (no Docker), test:db (no Postgres server; PGlite is not a dependency of this base)."
  echo "pnpm test is run below and is expected to stop at the API suite for that reason."
  echo
} >> "$OUT/verify.log"

run_check lint         pnpm lint
run_check format       pnpm format:check
run_check typecheck    pnpm typecheck
run_check test         pnpm test
run_check contrast     pnpm check:contrast
run_check licenses     pnpm check:licenses
if [[ $WITH_BUILD -eq 1 ]]; then
  run_check build pnpm build
  cp "$OUT/check-build.log" "$OUT/build.log"
else
  echo "build.log not produced (pass --with-build to try it here)" > "$OUT/build.log"
fi

# --------------------------------------------------------------- open PRs
if command -v gh >/dev/null 2>&1 && [[ -n "${GH_TOKEN:-}" ]]; then
  GH_TOKEN="$GH_TOKEN" gh pr list --state open --limit 200 \
    --json number,title,headRefName,baseRefName,isDraft,mergeable \
    > "$OUT/open-prs.json" 2>"$OUT/open-prs.err" || echo "gh pr list failed; see open-prs.err" > "$OUT/open-prs.json"
else
  echo "open-prs.json not collected: no GH_TOKEN in this environment. Read the pull requests from the repository's own PR list." > "$OUT/open-prs.txt"
fi

# --------------------------------------------------------------- manifest
(
  cd "$OUT" || exit 1
  find . -type f ! -name MANIFEST.sha256 -printf '%P\n' | sort | xargs sha256sum > MANIFEST.sha256
)

# ----------------------------------------------------------------- bundle
tar -czf "$OUT.tar.gz" -C "$OUT_DIR" "$(basename "$OUT")"
BUNDLE_SHA=$(sha256sum "$OUT.tar.gz" | awk '{print $1}')
printf '%s  %s\n' "$BUNDLE_SHA" "$(basename "$OUT.tar.gz")" > docs/reports/m0-bundle-sha256.txt

echo
echo "bundle:  $OUT.tar.gz"
echo "sha256:  $BUNDLE_SHA"
echo "sha file: docs/reports/m0-bundle-sha256.txt (commit this; do not commit the bundle)"
echo "verify:  bash scripts/verify-bundle.sh $OUT.tar.gz"
