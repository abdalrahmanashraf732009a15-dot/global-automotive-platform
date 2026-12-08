#!/usr/bin/env bash
# Restore a backup into a scratch database and prove it matches the source.
#   usage: tools/ops/restore-verify.sh <dump or dump.gpg>
#   DATABASE_URL        the live database (read only, counts are compared against it)
#   RESTORE_ADMIN_URL   a URL that may CREATE/DROP DATABASE (default: DATABASE_URL)
#   BACKUP_PASSPHRASE   needed for a .gpg dump
# The scratch database is dropped at the end. Exit 0 only when every base table comes back with the
# same row count, the table sets match, and the newest migration is the same.
set -euo pipefail
src="${1:?usage: restore-verify.sh <backup file>}"
: "${DATABASE_URL:?DATABASE_URL is required}"
admin="${RESTORE_ADMIN_URL:-$DATABASE_URL}"
scratch="gap_restore_check_$$"
tmp="$(mktemp -d)"
trap 'psql "$admin" -qc "DROP DATABASE IF EXISTS $scratch" >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT

[ -f "$src.sha256" ] && (cd "$(dirname "$src")" && sha256sum -c "$(basename "$src").sha256")
dump="$src"
if [[ "$src" == *.gpg ]]; then
  dump="$tmp/restored.dump"
  gpg --batch --yes --pinentry-mode loopback --passphrase-fd 3 --decrypt --output "$dump" "$src" 3<<<"${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is required for .gpg}"
fi

psql "$admin" -qc "CREATE DATABASE $scratch"
target="${admin%/*}/$scratch"
pg_restore --no-owner --exit-on-error --dbname "$target" "$dump"

# Every base table the source has must come back with the same row count, and the restore must
# not lose or invent a table: a dump that silently skipped one table still restores and still
# exits 0, so the table set is compared as well as the counts.
status=0
src_tables="$(psql "$DATABASE_URL" -tAc "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY 1")"
dst_tables="$(psql "$target" -tAc "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY 1")"
if [ "$src_tables" != "$dst_tables" ]; then
  echo "FAIL table set: the restore does not have the source's tables"
  diff <(printf '%s\n' "$src_tables") <(printf '%s\n' "$dst_tables") || true
  status=1
fi
n=0
bad=0
rows=0
for t in $src_tables; do
  a="$(psql "$DATABASE_URL" -tAc "SELECT count(*) FROM \"$t\"")"
  b="$(psql "$target" -tAc "SELECT count(*) FROM \"$t\"")"
  rows=$((rows + a))
  if [ "$a" = "$b" ]; then n=$((n + 1)); else echo "FAIL $t: source $a, restored $b"; bad=$((bad + 1)); status=1; fi
done
echo "ok   $n of $(printf '%s\n' "$src_tables" | wc -l) tables: row counts match ($bad differ, $rows rows compared)"
if [ "$rows" -eq 0 ]; then
  echo "FAIL the source database has no rows at all, so matching counts would prove nothing"
  status=1
fi
ma="$(psql "$DATABASE_URL" -tAc "SELECT name FROM pgmigrations ORDER BY id DESC LIMIT 1")"
mb="$(psql "$target" -tAc "SELECT name FROM pgmigrations ORDER BY id DESC LIMIT 1")"
if [ "$ma" = "$mb" ]; then echo "ok   newest migration: $ma"; else echo "FAIL migration: $ma vs $mb"; status=1; fi
[ "$status" = 0 ] && echo "restore verified" || echo "restore NOT verified"
exit "$status"
