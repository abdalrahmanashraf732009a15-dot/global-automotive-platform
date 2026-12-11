#!/usr/bin/env bash
# Verifies the migration chain on an ISOLATED LOCAL database and nowhere else.
#
#   scripts/verify-migrations.sh
#
# What it does, in order:
#   1. inventories every migration file in the three directories the plan names,
#      with its number, and reports gaps and duplicate numbers;
#   2. picks a database: PGlite (PostgreSQL compiled to WASM, in Node, no server
#      and no docker) when @electric-sql/pglite is resolvable, otherwise a
#      DATABASE_URL that must point at localhost;
#   3. dry-runs the chain (node-pg-migrate --dry-run: prints the SQL, applies none
#      of it) and proves nothing was created;
#   4. applies the chain with the project's own node-pg-migrate settings and
#      checks pgmigrations holds one row per file;
#   5. rolls the whole chain back, newest first, and checks no migration is left;
#   6. runs the per-migration harnesses scripts/verify-migration-000N.mjs;
#   7. runs the database constraint suite (packages/db/tests/constraint_tests.sql)
#      against the migrated database;
#   8. runs the web e2e suite when E2E=1 and Playwright is installed, and says
#      SKIP with the reason otherwise.
#
# Safety: it refuses to touch anything that is not a local database. There is no
# production or shared path in this script: a DATABASE_URL whose host is not
# localhost/127.0.0.1/::1 is rejected before the first command runs.
#
# Environment:
#   DATABASE_URL            optional; a LOCAL postgres database to use instead of PGlite
#   PGLITE_MODULES_DIR      optional; a directory holding node_modules/@electric-sql
#                           (the repo's own node_modules is used when it is installed)
#   MIGRATE_BIN             optional; the node-pg-migrate binary to use
#   E2E=1                   also run the Playwright suite (needs the app stack up)
#
# Exit code: 0 when every step passed or was skipped with a reason, 1 otherwise.

set -uo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$ROOT" || exit 1

MIGRATION_PATHS=(packages/db/migrations apps/api/migrations apps/api/src/migrations)
FAILED=0
SKIPPED=()
TMPDIR_RUN=$(mktemp -d "${TMPDIR:-/tmp}/verify-migrations.XXXXXX")
SOCKET_PID=""
LINKED_PGLITE=""
PORT=""

cleanup() {
  [ -n "$SOCKET_PID" ] && kill "$SOCKET_PID" 2>/dev/null && wait "$SOCKET_PID" 2>/dev/null
  [ -n "$LINKED_PGLITE" ] && rm -f "$LINKED_PGLITE"
  rm -rf "$TMPDIR_RUN"
}
trap cleanup EXIT INT TERM

pass() { printf 'PASS  %s\n' "$*"; }
fail() { printf 'FAIL  %s\n' "$*"; FAILED=1; }
skip() { printf 'SKIP  %s\n' "$*"; SKIPPED+=("$*"); }
info() { printf '      %s\n' "$*"; }
step() { printf '\n== %s\n' "$*"; }

# ---------------------------------------------------------------- 1. inventory
step "1. migration files in the paths the plan names"
TOTAL=0
FILES=()
for p in "${MIGRATION_PATHS[@]}"; do
  if [ ! -d "$p" ]; then
    info "$p: directory absent"
    continue
  fi
  mapfile -t found < <(find "$p" -maxdepth 1 -type f -name '*.sql' -printf '%f\n' | sort)
  info "$p: ${#found[@]} file(s)"
  for f in "${found[@]}"; do
    printf '        %s\n' "$f"
    FILES+=("$p/$f")
    TOTAL=$((TOTAL + 1))
  done
done
[ "$TOTAL" -eq 0 ] && { fail "no migration files found in any candidate path"; exit 1; }
info "total: $TOTAL file(s)"

NUMS=$(for f in "${FILES[@]}"; do basename "$f" | cut -d_ -f1; done | sort)
DUPES=$(printf '%s\n' "$NUMS" | uniq -d)
if [ -n "$DUPES" ]; then fail "duplicate migration numbers: $(echo "$DUPES" | tr '\n' ' ')"; else pass "migration numbers are unique"; fi
FIRST=$(printf '%s\n' "$NUMS" | head -1)
LAST=$(printf '%s\n' "$NUMS" | tail -1)
EXPECTED_NUM=1
GAP=""
for n in $NUMS; do
  want=$(printf '%04d' "$EXPECTED_NUM")
  [ "$n" != "$want" ] && GAP="$GAP $want"
  EXPECTED_NUM=$((10#$n + 1))
done
if [ -n "$GAP" ]; then fail "numbering gap at:$GAP"; else pass "numbering is continuous from $FIRST to $LAST"; fi

# ------------------------------------------------------------------ 2. database
step "2. isolated local database"
URL=""
PROVIDER=""
if [ -n "${DATABASE_URL:-}" ]; then
  HOST=$(node -e 'try{console.log(new URL(process.env.DATABASE_URL).hostname)}catch{console.log("invalid")}' 2>/dev/null)
  case "$HOST" in
    localhost|127.0.0.1|::1) URL="$DATABASE_URL"; PROVIDER="postgres on $HOST (DATABASE_URL)" ;;
    *) fail "DATABASE_URL host '$HOST' is not local; refusing to touch a shared or production database"; exit 1 ;;
  esac
else
  MODULES_DIR="${PGLITE_MODULES_DIR:-$ROOT/node_modules}"
  if [ -d "$MODULES_DIR/@electric-sql/pglite" ]; then
    :
  elif [ -n "${PGLITE_MODULES_DIR:-}" ] && [ -d "$PGLITE_MODULES_DIR/@electric-sql/pglite" ]; then
    mkdir -p "$ROOT/node_modules"
    LINKED_PGLITE="$ROOT/node_modules/@electric-sql"
    rm -f "$LINKED_PGLITE"
    ln -s "$PGLITE_MODULES_DIR/@electric-sql" "$LINKED_PGLITE"
    MODULES_DIR="$ROOT/node_modules"
  fi
  if [ -d "$MODULES_DIR/@electric-sql/pglite" ] && [ -d "$MODULES_DIR/@electric-sql/pglite-socket" ]; then
    PORT=$(( (RANDOM % 200) + 55500 ))
    HELPER_DIR="$ROOT/node_modules/.verify-migrations"
    mkdir -p "$HELPER_DIR"
    cat > "$HELPER_DIR/socket-db.mjs" <<'HELPER'
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
const [dir, port] = process.argv.slice(2);
const db = await PGlite.create({ dataDir: dir });
const server = new PGLiteSocketServer({ db, port: Number(port), host: '127.0.0.1' });
await server.start();
console.log('READY');
const stop = async () => { await server.stop(); await db.close(); process.exit(0); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
HELPER
    node "$HELPER_DIR/socket-db.mjs" "$TMPDIR_RUN/db" "$PORT" > "$TMPDIR_RUN/socket.log" 2>&1 &
    SOCKET_PID=$!
    for _ in $(seq 1 60); do grep -q READY "$TMPDIR_RUN/socket.log" 2>/dev/null && break; sleep 1; done
    if grep -q READY "$TMPDIR_RUN/socket.log" 2>/dev/null; then
      URL="postgresql://postgres:postgres@127.0.0.1:$PORT/postgres"
      PROVIDER="PGlite (PostgreSQL compiled to WASM, in-process, throwaway dir)"
    else
      fail "PGlite socket server did not start: $(tail -2 "$TMPDIR_RUN/socket.log" | tr '\n' ' ')"
      exit 1
    fi
  fi
fi
if [ -z "$URL" ]; then
  skip "no isolated database available: set PGLITE_MODULES_DIR to a node_modules holding @electric-sql/pglite, or DATABASE_URL to a local database"
  info "nothing was applied; the apply and rollback steps are UNVERIFIED in this environment"
  printf '\n%d step(s) skipped; nothing was applied anywhere.\n' "${#SKIPPED[@]}"
  exit 1
fi
export DATABASE_URL="$URL"
pass "database: $PROVIDER"

# node-pg-migrate binary: the repo's own when installed, the pinned one otherwise
if [ -n "${MIGRATE_BIN:-}" ]; then
  MIG=( "$MIGRATE_BIN" )
elif [ -x "$ROOT/node_modules/.bin/node-pg-migrate" ]; then
  MIG=( "$ROOT/node_modules/.bin/node-pg-migrate" )
else
  MIG=( npx --yes node-pg-migrate )
  info "repo node_modules is not installed: using npx node-pg-migrate ($( "${MIG[@]}" --version 2>/dev/null || echo 'version unknown'))"
fi
MIGRATE_ARGS=( -m packages/db/migrations --migration-file-language sql --check-order false )
tables() { psql "$DATABASE_URL" -Atc "select count(*) from information_schema.tables where table_schema='public' and table_name <> 'pgmigrations'" 2>/dev/null; }

# ------------------------------------------------------------------ 3. dry-run
step "3. dry run (prints the SQL, applies nothing)"
"${MIG[@]}" up "${MIGRATE_ARGS[@]}" --dry-run > "$TMPDIR_RUN/dryrun.log" 2>&1
DRY_EXIT=$?
if [ "$DRY_EXIT" -ne 0 ]; then
  fail "dry run exited $DRY_EXIT: $(tail -3 "$TMPDIR_RUN/dryrun.log" | tr '\n' ' ')"
else
  PLAN=$(sed -n 's/^> - //p' "$TMPDIR_RUN/dryrun.log")
  info "planned migrations: $(echo "$PLAN" | wc -l)"
  printf '%s\n' "$PLAN" | sed 's/^/        /'
  if [ "$(echo "$PLAN" | wc -l)" -eq "$TOTAL" ]; then pass "dry run covers all $TOTAL files"; else fail "dry run planned $(echo "$PLAN" | wc -l) of $TOTAL files"; fi
  LEFT=$(tables)
  if [ "${LEFT:-0}" -eq 0 ]; then pass "dry run created no table"; else fail "dry run created $LEFT table(s)"; fi
fi

# -------------------------------------------------------------------- 4. apply
step "4. apply the chain"
"${MIG[@]}" up "${MIGRATE_ARGS[@]}" > "$TMPDIR_RUN/apply.log" 2>&1
APPLY_EXIT=$?
if [ "$APPLY_EXIT" -ne 0 ]; then
  fail "apply exited $APPLY_EXIT: $(tail -5 "$TMPDIR_RUN/apply.log" | tr '\n' ' ')"
else
  APPLIED=$(sed -n 's/^### MIGRATION \(.*\) (UP) ###$/\1/p' "$TMPDIR_RUN/apply.log")
  info "applied: $(echo "$APPLIED" | wc -l)"
  printf '%s\n' "$APPLIED" | sed 's/^/        /'
  ROWS=$(psql "$DATABASE_URL" -Atc 'select count(*) from pgmigrations' 2>/dev/null)
  if [ "${ROWS:-0}" -eq "$TOTAL" ]; then pass "pgmigrations holds $ROWS row(s), one per file"; else fail "pgmigrations holds ${ROWS:-0} row(s) for $TOTAL file(s)"; fi
  info "public tables after the chain: $(tables)"
fi

# ---------------------------------------------------------------- 5. rollback
step "5. roll back the whole chain, newest first"
ROLLBACK_OK=1
for i in $(seq 1 "$TOTAL"); do
  "${MIG[@]}" down "${MIGRATE_ARGS[@]}" > "$TMPDIR_RUN/down-$i.log" 2>&1
  RC=$?
  NAME=$(sed -n 's/^### MIGRATION \(.*\) (DOWN) ###$/\1/p' "$TMPDIR_RUN/down-$i.log" | head -1)
  if [ "$RC" -ne 0 ]; then
    ROLLBACK_OK=0
    fail "down #$i exited $RC: $(tail -3 "$TMPDIR_RUN/down-$i.log" | tr '\n' ' ')"
    break
  fi
  info "down #$i: ${NAME:-nothing to roll back}"
done
LEFT_ROWS=$(psql "$DATABASE_URL" -Atc 'select count(*) from pgmigrations' 2>/dev/null)
if [ "$ROLLBACK_OK" -eq 1 ] && [ "${LEFT_ROWS:-1}" -eq 0 ]; then pass "every migration rolled back; pgmigrations is empty"; fi
[ "${LEFT_ROWS:-1}" -ne 0 ] && [ "$ROLLBACK_OK" -eq 1 ] && fail "$LEFT_ROWS migration row(s) left after rolling back"

# Re-apply, because the harnesses and the constraint suite need the full chain.
"${MIG[@]}" up "${MIGRATE_ARGS[@]}" > "$TMPDIR_RUN/reapply.log" 2>&1 \
  && pass "chain re-applied for the remaining steps" \
  || fail "re-apply exited $?: $(tail -3 "$TMPDIR_RUN/reapply.log" | tr '\n' ' ')"

# -------------------------------------------------- 6. per-migration harnesses
step "6. per-migration harnesses (scripts/verify-migration-000N.mjs)"
HARNESSES=$(ls scripts/verify-migration-*.mjs 2>/dev/null)
if [ -z "$HARNESSES" ]; then
  skip "no scripts/verify-migration-*.mjs in this tree"
elif [ ! -d "$ROOT/node_modules/@electric-sql/pglite" ]; then
  skip "the harnesses import @electric-sql/pglite, which is not installed here"
else
  for h in $HARNESSES; do
    if node "$h" > "$TMPDIR_RUN/harness.log" 2>&1; then
      pass "$(basename "$h")"
    else
      fail "$(basename "$h")"
      grep -E '^FAIL|^ROLLBACK' "$TMPDIR_RUN/harness.log" | sed 's/^/        /'
    fi
  done
fi

# ------------------------------------------------- 7. database constraint suite
step "7. database constraint suite (packages/db/tests/constraint_tests.sql)"
if ! command -v psql > /dev/null 2>&1; then
  skip "psql is not installed, so the constraint suite cannot run here"
elif [ ! -f packages/db/tests/constraint_tests.sql ]; then
  skip "packages/db/tests/constraint_tests.sql is absent"
else
  if psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f packages/db/tests/constraint_tests.sql > "$TMPDIR_RUN/constraints.log" 2>&1; then
    psql "$DATABASE_URL" -Atc 'select name from test_results' | sort > "$TMPDIR_RUN/recorded.txt"
    psql "$DATABASE_URL" -AtF' ' -c "select count(*), count(*) filter (where passed), count(*) filter (where not passed) from test_results" > "$TMPDIR_RUN/counts.txt" 2>/dev/null
    read -r RECORDED PASSED FAILEDROWS < "$TMPDIR_RUN/counts.txt"
    grep -o "expect_\(reject\|reject_msg\|accept\)('[^']*'" packages/db/tests/constraint_tests.sql \
      | sed "s/^[^']*'//;s/'$//" | sort > "$TMPDIR_RUN/declared.txt"
    CALLS=$(wc -l < "$TMPDIR_RUN/declared.txt")
    comm -23 "$TMPDIR_RUN/declared.txt" "$TMPDIR_RUN/recorded.txt" > "$TMPDIR_RUN/missing.txt"
    MISSING=$(wc -l < "$TMPDIR_RUN/missing.txt")
    EXPECTED=$(sed -n 's/^const EXPECTED = \([0-9]*\);/\1/p' packages/db/src/test-constraints.ts 2>/dev/null)
    info "calls in the file: $CALLS; rows recorded: ${RECORDED:-0}; passed: ${PASSED:-0}; failed: ${FAILEDROWS:-0}"
    if [ "${FAILEDROWS:-1}" -eq 0 ] && [ "${RECORDED:-0}" -gt 0 ]; then pass "every recorded constraint test passed"; else fail "${FAILEDROWS:-?} constraint test(s) failed"; fi
    if [ "$MISSING" -gt 0 ]; then
      fail "$MISSING call(s) recorded no row (expect_reject_msg records nothing when the statement is accepted, so a rule a later migration relaxed shows up as a shortfall, not a named failure)"
      sed 's/^/        /' "$TMPDIR_RUN/missing.txt"
    fi
    if [ -n "$EXPECTED" ] && [ "${RECORDED:-0}" -ne "$EXPECTED" ]; then
      fail "packages/db/src/test-constraints.ts demands $EXPECTED rows and the suite records ${RECORDED:-0}, so pnpm --filter @gap/db test:constraints fails its row-count check on this tree"
    fi
  else
    fail "the constraint suite exited $?: $(tail -3 "$TMPDIR_RUN/constraints.log" | tr '\n' ' ')"
  fi
fi

# --------------------------------------------------------------- 8. web e2e
step "8. web e2e (apps/web/e2e, Playwright)"
if [ "${E2E:-0}" != "1" ]; then
  skip "web e2e not requested: run with E2E=1 and the app stack up (CI: pnpm --filter @gap/web exec playwright test --project=chromium)"
elif [ ! -d "$ROOT/node_modules/@playwright/test" ]; then
  skip "Playwright is not installed here; CI installs it with playwright install --with-deps chromium webkit"
else
  if pnpm --filter @gap/web exec playwright test --project=chromium; then pass "web e2e chromium"; else fail "web e2e chromium"; fi
fi

# ----------------------------------------------------------------- 9. summary
step "summary"
printf '      migrations: %d   failures: %d   skipped: %d\n' "$TOTAL" "$FAILED" "${#SKIPPED[@]}"
for s in "${SKIPPED[@]:-}"; do [ -n "$s" ] && printf '      skipped: %s\n' "$s"; done
[ "$FAILED" -eq 0 ] && pass "verification passed" || fail "verification failed"
exit "$FAILED"
