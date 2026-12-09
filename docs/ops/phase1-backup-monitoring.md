# Phase 1 backup, monitoring and recovery (zero cost)

Owner decision, 2026-12-08: backup and monitoring use free services; MFA waits for phase 2;
password recovery is required only if real user accounts are enabled at launch. A free service
being chosen does not mean backup or monitoring works. Each section ends with the evidence that
must exist before launch.

## 1. Backup (free, off the server)

Scripts in the repo: `tools/ops/backup.sh` (dump, list check, optional gpg AES256, sha256, copy
off-server with rclone, prune) and `tools/ops/restore-verify.sh` (checksum, restore into a
scratch database, then compare **every** base table: the table sets must be identical and each
row count must match, and the newest migration must be the same; drop the scratch database;
exit 1 on any difference, and also when the source has no rows at all, because matching counts
against an empty database prove nothing). Before 2026-12-09 it compared four tables by name
(`users`, `vehicle_configurations`, `markets`, `auth_sessions`); a dump that silently lost one
of the other 66 tables still restored cleanly and still passed.

```bash
set -a; . ./.env; set +a
export BACKUP_DIR=/var/backups/gap BACKUP_PASSPHRASE='...' BACKUP_RCLONE_DEST=r2:gap-backups
tools/ops/backup.sh                       # nightly, from cron
tools/ops/restore-verify.sh /var/backups/gap/gap-<stamp>.dump.gpg   # weekly drill, and after any change
```

`pg_dump` must be the same major version as the server or newer (see backup-and-restore.md).

**Needs the owner (an account, not created by us). Step by step: docs/ops/setup-offsite-backup.md.** one free off-server store reachable by
rclone: Cloudflare R2 (10 GB free), Backblaze B2 (10 GB free) or a private Google Drive folder.
Steps: create the bucket, create an API key limited to that bucket, run `rclone config` on the
server to add the remote, set `BACKUP_RCLONE_DEST`, add the cron line, keep the passphrase in
the password manager (a backup nobody can decrypt is not a backup).

**Evidence on file (local run, 2026-12-09):** a database built from every migration, the seed
and all three imported dataset batches (113 vehicle_configurations, 11 markets, 4 users,
69 base tables), backed up encrypted, checksummed, restored into a scratch database:

```
ok   70 of 70 tables: row counts match (0 differ, 4478 rows compared)
ok   newest migration: 0019_market_scope_phase1
ok: the damaged backup was refused
backup drill passed
```

The deeper test that CI also runs (`pnpm --filter @gap/db test:backup-restore`, with
`pg_dump`/`pg_restore` 16 against a 16 server) reported: 69 tables, "schema fingerprint
identical after restore", "every table: same row count and same content hash after restore".
Still required before launch: the same run on the real server with the off-server copy, with
the rclone listing as proof.

## 2. Monitoring (free uptime and error tools)

**What exists today (2026-12-09): nothing is watching the site.** There is no uptime account
and no error-tracking account, and the workflow described below cannot run: GitHub Actions is
suspended for this repository (the private-repo allowance is used up until early January), so a
scheduled workflow never starts. Read this section as documentation of what has to be set up,
not as monitoring that exists.

- `/health` already answers 200 with `database: up`, or 503 `DATABASE_DOWN`.
- `.github/workflows/uptime.yml` calls `/health` every 15 minutes and a failed run emails the
  repository watchers. The job is skipped entirely while the repository variable `UPTIME_URL` is
  empty, so an unconfigured repository produces no runs and mails nobody. Once the variable is
  set, green always means a real probe of `<UPTIME_URL>/health` answered `status: ok` with
  `database: up`, and red means that probe failed. The step also fails on purpose if it ever
  runs with the variable empty, as a belt-and-braces guard.
- **Needs the owner (accounts), step by step in docs/ops/setup-uptime-monitoring.md and docs/ops/setup-error-tracking.md:** UptimeRobot free plan (50 monitors, 5-minute interval, keyword
  monitors and email alerts included, SMS/voice not included): add an HTTP(s) keyword monitor on
  `<api>/health` with keyword `"status":"ok"` and an email alert. For errors: the Sentry free
  plan (Developer: one user, 5,000 errors a month, 30-day retention, email alerts, no Slack
  integration and no API on that plan) with one project for the API and one for the web app;
  put the DSNs in the environment. The code does not send errors to Sentry yet; wiring the SDK
  is a small follow-up once a DSN exists, and the plan allows only one member, so the second
  person's alerts would have to be an email alias.
- **Evidence required before launch:** a test alert received (stop the API for 10 minutes, see
  the email) and one deliberate test error visible in the error tool.

## CI evidence

The `backup-drill` job in `.github/workflows/ci.yml` runs `tools/ops/backup-drill.sh` on every
push in a clean `postgres:16` service container: migrate, seed, encrypted backup, restore into
a scratch database, the all-tables count comparison, and a tampered backup that must be
refused. Its output is in the job log and in the run summary. Local run:
`DATABASE_URL=<an empty database> tools/ops/backup-drill.sh`.

**This job has not run in CI since 2026-12-04**, when the private-repo Actions allowance ran
out; the numbers above come from the same script run locally on 2026-12-09. A drill that only
runs when someone remembers is a script, not a control: the weekly cron in section 1 on the
server is what makes it a control.

## 3. MFA

Deferred to phase 2. Nothing in phase 1 depends on it.

## 4. Password recovery

Decision 2026-12-08: real user accounts are part of the first launch, so recovery is required
before public sign-up is switched on. **Public sign-up stays off** (there is no sign-up endpoint;
`apps/api/test/registration-closed.spec.ts` fails if one appears unnoticed) until the email
provider is set up and a real send has been tested. Recovery is built in a separate PR: a
one-time expiring link, invalidated after use, identical public answers whether or not the
email exists, all sessions revoked on change (use `revokeSessionsNow` in
`apps/api/src/auth/session-security.ts`), tested including expiry and reuse. The email
transport is the open piece: it needs a provider account and a sender domain.

Today accounts are created by an admin (`docs/ops/create-admin-user.md`); there is no public
sign-up endpoint and no recovery endpoint. A signed-in user can change the password
(`POST /auth/password`, which revokes all sessions, see docs/security/session-revocation.md).
**Rule:** do not enable real user accounts at launch until a recovery path exists (a one-time,
expiring, single-use reset link sent by email, which also revokes all sessions). If launch has
no real accounts, recovery waits. Which case applies is an owner decision not yet recorded.
