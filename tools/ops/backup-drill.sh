#!/usr/bin/env bash
# One full backup and restore drill against an empty PostgreSQL, for CI and for a local check.
# Migrates, seeds, backs up with tools/ops/backup.sh (encrypted), restores with
# tools/ops/restore-verify.sh, then proves a tampered backup is refused. Prints a summary.
#   needs: DATABASE_URL (an empty database the caller may fill), pg_dump >= server version, gpg.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${DATABASE_URL:?DATABASE_URL is required}"
export BACKUP_DIR="${BACKUP_DIR:-$(mktemp -d)}"
export BACKUP_PASSPHRASE="${BACKUP_PASSPHRASE:-drill-only-passphrase}"

pnpm --filter @gap/db migrate:up
pnpm --filter @gap/db seed
echo "== source database"
psql "$DATABASE_URL" -tAc "select 'vehicle_configurations', count(*) from vehicle_configurations union all select 'markets', count(*) from markets"
echo "== backup"
tools/ops/backup.sh
dump="$(ls -1t "$BACKUP_DIR"/gap-*.dump.gpg | head -1)"
echo "== restore into a scratch database and compare"
tools/ops/restore-verify.sh "$dump"
echo "== a damaged backup must be refused"
cp "$dump" "$BACKUP_DIR/damaged.dump.gpg"
sed "s/gap-[^ ]*/damaged.dump.gpg/" "$dump.sha256" > "$BACKUP_DIR/damaged.dump.gpg.sha256"
printf 'x' >> "$BACKUP_DIR/damaged.dump.gpg"
if tools/ops/restore-verify.sh "$BACKUP_DIR/damaged.dump.gpg"; then
  echo "FAIL: a damaged backup was accepted"; exit 1
else
  echo "ok: the damaged backup was refused"
fi
echo "backup drill passed"
