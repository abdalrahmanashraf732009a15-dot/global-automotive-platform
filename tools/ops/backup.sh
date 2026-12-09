#!/usr/bin/env bash
# Phase 1 backup: a dump of DATABASE_URL, a checksum, an optional encryption, and an optional
# copy off the server. Free targets: any rclone remote (Cloudflare R2 free tier, Backblaze B2,
# Google Drive). Nothing here creates an account; see docs/ops/phase1-backup-monitoring.md.
#
#   BACKUP_DIR         where dumps are kept on the server (default ./backups, git-ignored)
#   BACKUP_PASSPHRASE  if set, the dump is encrypted with gpg (AES256) before it leaves the server
#   BACKUP_RCLONE_DEST if set (e.g. r2:gap-backups), the dump is copied there with rclone
#   BACKUP_KEEP        local copies to keep (default 7)
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL is required}"
dir="${BACKUP_DIR:-./backups}"
keep="${BACKUP_KEEP:-7}"
mkdir -p "$dir"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$dir/gap-$stamp.dump"

pg_dump "$DATABASE_URL" --format=custom --no-owner --file="$file"
# a dump that cannot be listed is not a backup
pg_restore --list "$file" >/dev/null
out="$file"
if [ -n "${BACKUP_PASSPHRASE:-}" ]; then
  gpg --batch --yes --pinentry-mode loopback --passphrase-fd 3 --symmetric --cipher-algo AES256 \
    --output "$file.gpg" "$file" 3<<<"$BACKUP_PASSPHRASE"
  rm -f "$file"
  out="$file.gpg"
fi
(cd "$dir" && sha256sum "$(basename "$out")" > "$(basename "$out").sha256")
echo "backup written: $out ($(wc -c <"$out") bytes)"

if [ -n "${BACKUP_RCLONE_DEST:-}" ]; then
  rclone copyto "$out" "$BACKUP_RCLONE_DEST/$(basename "$out")"
  rclone copyto "$out.sha256" "$BACKUP_RCLONE_DEST/$(basename "$out").sha256"
  echo "copied off-server: $BACKUP_RCLONE_DEST/$(basename "$out")"
else
  echo "WARNING: BACKUP_RCLONE_DEST is not set, so this copy is on the same server only" >&2
fi

# prune local copies, newest N kept
ls -1t "$dir"/gap-*.dump* 2>/dev/null | grep -v '\.sha256$' | tail -n +"$((keep + 1))" | while read -r old; do
  rm -f "$old" "$old.sha256"
done
