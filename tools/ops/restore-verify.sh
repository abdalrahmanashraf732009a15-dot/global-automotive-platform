#!/usr/bin/env bash
# Restore a backup into a scratch database and prove it matches the source.
#   usage: tools/ops/restore-verify.sh <dump or dump.gpg>
#   DATABASE_URL        the live database (read only, counts are compared against it)
#   RESTORE_ADMIN_URL   a URL that may CREATE/DROP DATABASE (default: DATABASE_URL)
#   BACKUP_PASSPHRASE   needed for a .gpg dump
# The scratch database is dropped at the end. Exit 0 only when every compared count matches.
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

tables="users vehicle_configurations markets auth_sessions"
status=0
for t in $tables; do
  a="$(psql "$DATABASE_URL" -tAc "SELECT count(*) FROM $t")"
  b="$(psql "$target" -tAc "SELECT count(*) FROM $t")"
  if [ "$a" = "$b" ]; then echo "ok   $t: $a rows"; else echo "FAIL $t: source $a, restored $b"; status=1; fi
done
ma="$(psql "$DATABASE_URL" -tAc "SELECT name FROM pgmigrations ORDER BY id DESC LIMIT 1")"
mb="$(psql "$target" -tAc "SELECT name FROM pgmigrations ORDER BY id DESC LIMIT 1")"
if [ "$ma" = "$mb" ]; then echo "ok   newest migration: $ma"; else echo "FAIL migration: $ma vs $mb"; status=1; fi
[ "$status" = 0 ] && echo "restore verified" || echo "restore NOT verified"
exit "$status"
