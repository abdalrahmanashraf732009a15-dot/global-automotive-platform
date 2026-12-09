# Setup: free off-server backup (Cloudflare R2 or Backblaze B2)

Nothing here has been done. It needs an account owned by the project owner. Do not paste keys
into chat, issues or the repo. Limits below were read from the vendors' pricing pages on
**2026-12-09** and **must be re-checked on the day of setup**.

|                | Cloudflare R2                                                                                                                   | Backblaze B2                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Free storage   | 10 GB-month per month, Standard storage only, plus 1M Class A and 10M Class B operations (developers.cloudflare.com/r2/pricing) | first 10 GB free, API calls free (backblaze.com/cloud-storage/pricing) |
| Egress         | free, all storage classes                                                                                                       | free up to 3x average monthly stored data                              |
| Payment method | may be asked at sign-up even for the free tier: check                                                                           | may be asked: check                                                    |

The encrypted dump is 213 KB with the full 113-configuration catalogue, so either fits for
years: 10 GB holds about 49,000 daily copies, and the lifecycle rule in step 7 keeps 30. Pick
one. Do not enable anything that bills past the free tier without the owner's decision.

R2's paid Standard storage price rises from $0.015 to $0.0185 per GB-month for new subscriptions
from 2027-01-01; the free tier above is unchanged, and egress stays free.

## Steps (R2 as the example; B2 is the same shape)

1. Owner signs in to the provider and creates a **private** bucket, for example `gap-backups`.
   Never enable public access.
2. Create an API token limited to that bucket, **Object Read & Write** only (R2: R2 > Manage API
   tokens; B2: Application Keys, restricted to the bucket). Save the key id and secret in the
   password manager, not in the repo.
3. On the server install rclone and run `rclone config`: new remote named `r2` (or `b2`), type
   `s3` with provider Cloudflare (R2: endpoint `https://<account-id>.r2.cloudflarestorage.com`)
   or type `b2`. The credentials stay in rclone's config file on the server (`chmod 600`).
4. Choose a long random `BACKUP_PASSPHRASE`, store it in the password manager. Without it a
   backup cannot be opened.
5. Put the settings in the server's environment file (not in git):
   `BACKUP_DIR=/var/backups/gap`, `BACKUP_PASSPHRASE=...`, `BACKUP_RCLONE_DEST=r2:gap-backups`.
6. Nightly cron: `0 2 * * * cd /srv/gap && set -a && . ./.env && set +a && tools/ops/backup.sh >> /var/log/gap-backup.log 2>&1`.
7. Retention: the script keeps the last 7 local copies. Add a bucket lifecycle rule (R2 object
   lifecycle, B2 lifecycle settings) to expire objects after 30 days so the free tier is not passed.

## Test that it works (all three are required)

1. Run `tools/ops/backup.sh` by hand. Expected: `backup written`, then `copied off-server`.
2. `rclone ls r2:gap-backups` lists the `.dump.gpg` and `.sha256`. Save the listing as evidence.
3. Download it to a **different machine**, then
   `tools/ops/restore-verify.sh gap-<stamp>.dump.gpg` ends with `restore verified`.
   Repeat step 3 monthly. A backup never restored is not counted as a backup.
