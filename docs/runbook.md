# Runbook

**بالعربي:** دورات العمل اليومية والأسبوعية، وما يُشغَّل قبل أي PR وقبل أي دمج، وقواعد قاعدة البيانات والصور والنشر، وما يُفعل في الطوارئ. أي أمر هنا يُنفَّذ من جذر المستودع.

Everything below runs from the repository root. If a command needs a database it says so.

## Daily

1. **Know where you are.** `git status -sb`, `git log --oneline -3`. You must not be on `main`, and you must not be about to push to it.
2. **Read the open pull requests and their CI state.** A run that was cancelled is not a pass. A green run on a different head is not a pass for yours.
3. **Run the gates that need nothing.** `pnpm check:bidi`, `pnpm check:contrast`, `pnpm check:licenses`, `pnpm typecheck`. These four catch most breakage in under a minute.
4. **Leave the tree clean.** No `.env`, no scratch database file, no downloaded image without a licence record in the same commit.

## Weekly

1. **Dependencies.** `pnpm audit --prod` (non-blocking in CI, so read it). A dependency that needs a licence record gets one in `docs/licenses/dependencies-s03.md`.
2. **Licences.** `pnpm check:licenses`, then read `docs/licenses/3d-models.json` for records that are still marked spike-only or unverified. A record is not an approval.
3. **Full local set on a clean clone.** `pnpm install --frozen-lockfile`, then `pnpm verify`, `pnpm test:db`, `pnpm build`. CI runs these, but a clean clone catches a machine-specific dependency the CI image hides.
4. **Generated types.** `pnpm db:types` then `git diff --exit-code packages/db/src/generated/db-types.ts`. Drift means a migration changed the schema without regenerating the types.
5. **Numbers in docs.** Any document that quotes a count gets re-measured against the tree. `README.md` records how each of its numbers is measured; do the same when you add one.

## Before any PR

1. **Branch from the base the PR will target.** Do not stack a phase on another phase's branch unless the order says so.
2. **Commit in Conventional Commits** (`feat:`, `fix:`, `docs:`, `ci:`, `chore:`, `build:`, `perf:`, `test:`). A hook enforces it; a message that describes the evidence beats a message that describes the intent.
3. **Run the seven gates.**

   ```bash
   pnpm verify        # lint, format, types, API tests, contrast, licences
   pnpm test:db       # constraint suite, 87 rows expected
   pnpm check:phase   # the phase gate (also runs at prebuild and prestart)
   pnpm build         # api tsc, web next build, ui
   ```

4. **Check what you are about to commit.** `git status` shows only intended files; `.env` is ignored and must never appear. Read `git diff --cached` once, in full, before pushing: a secret pasted into a config or a test is the one mistake that cannot be undone by a follow-up commit.
5. **A UI change needs a screenshot** at 390, 768 and 1440, in Arabic and English, and `scrollWidth == clientWidth` recorded. A number measured from the DOM, not an impression.
6. **Put the command and its output in the PR body.** "Do not claim something works unless you ran it" is a repository rule, not a preference.
7. **Open the PR against the intended base and stop.** Do not merge, do not tag, do not publish a preview.

## Before any merge

A merge is the owner's decision and nobody else's. When he gives it, check:

- CI is green on **that exact head**, all 8 jobs, and the run is not cancelled.
- The PR says what was measured and how; nothing in it is labelled PROPOSED but described as done.
- No migration in the PR has been applied to a shared or production database.
- The phase is still `private` and no public origin was introduced.
- The base is the branch the owner named, and the branch has been rebased on it rather than merging the base into itself.
- Conflicts were resolved by rebasing or by editing the branch's own files, never by editing an applied migration.

## Database

**Local, with Docker**

```bash
docker compose up -d              # PostgreSQL 16 on 5432, Redis on 6379
set -a; . ./.env; set +a
pnpm db:migrate:deploy
pnpm db:seed                      # 5 vehicles; "seed skipped" on a re-run
```

**Local, without Docker** (an in-process PGlite engine that speaks the Postgres protocol):

```bash
node scripts/dev-db.mjs                       # data dir /tmp/vision-db, port 55432
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55432/postgres \
  node packages/db/scripts/import-cars-pass.mjs
```

This is a local verification database. It is not shared and it is not production.

**Migrations**

- A schema change is a **new file** in `packages/db/migrations` with an Up and a Down block. Never edit a migration that has been applied anywhere.
- Numbering is sequential and collides easily: `0009` is taken by `feat/display-status`. The next free number is a decision for the owner, not a guess by whoever writes the file.
- Prove a migration before it travels: `node scripts/verify-migration-000X.mjs`, with the output kept in `docs/evidence/migration-000X-verify.txt`. The proof is: the chain applies, the new rule accepts what it should, rejects what it should, and the Down migration restores the schema byte for byte.
- `pnpm db:rollback:test` rolls the whole chain down to zero tables and back up, and compares the fingerprint.
- `pnpm test:db` builds a scratch database **from the migrations alone** and expects exactly 87 result rows; a missing row is a failure with no named FAIL line, so read the output.
- `pnpm --filter @gap/db test:seed` and `pnpm --filter @gap/db test:backup-restore` (the second needs `pg_dump` 16 on the PATH).
- Import the catalogue with `node packages/db/scripts/import-cars-pass.mjs`. It is idempotent; `LICENCE_VERIFIER_EMAIL` must match an existing account or it approves no picture licence.

**Applying to a real environment** is a separate step that needs the owner's word on environment and timing. It has not happened.

## Images

- A new image, font or 3D file needs a licence record in `docs/licenses/` **in the same PR**, then `pnpm check:licenses`. The gate proves a record exists; it never proves the asset is cleared.
- A catalogue picture reaches a card only when its licence is approved **and** it is not a project-generated stand-in for a real manufacturer's model (`servablePictureSql()` in `apps/api/src/vehicles/vehicles.service.ts`, with `FICTIONAL_BRAND_IDS` empty).
- The 24 generated catalogue pictures are withheld by the decision of 2026-12-10 15:56. Their files, `media_assets` rows, `vehicle_images` rows and licence record stay for review; nothing was deleted.
- To serve a picture again you need, in this order: a licence source document, its commercial scope, a human review of both, then a display decision. The display axis is proposed in `docs/adr/ADR-0001-display-status-vs-license.md` (DRAFT) and is **not** in this tree.

## Deploy

- **There is no deploy pipeline.** CI builds and tests; nothing publishes. `main` is not deployed anywhere.
- The only published surface is the GitHub Pages preview on the `gh-pages` branch. Republishing it needs the owner's explicit approval, and a 200 from that URL is never evidence that a branch change shipped.
- A public build is refused unless `GAP_PHASE=public`, `GAP_LICENSED_ASSETS_CONFIRMED=true` and every web origin is https and not localhost. The gate enforces the flag; the decision is the owner's.

## Emergency

- **Something shipped that should not have.** Stop. Do not force-push `main`. Report the commit and what it changed to the owner, then open a PR that undoes it with the reason on the record.
- **A secret reached a commit.** Rotate the credential first (the GitHub token, the database password, the JWT secret), then agree the history rewrite with the owner. Assume the value is public from the moment it was pushed.
- **A shared database was damaged.** Stop writers, take a backup before any repair (`docs/ops/backup-and-restore.md`), then report. Never repair first and back up later.
- **CI is red on a head you did not touch.** Check whether the failure is a known flake before assuming your change caused it: `docs/reports/CI-RELIABILITY-AUDIT.md`.
- **A page shows a number the data does not have.** The page must show an unavailable state. Do not add a silent fallback to the data file: a fallback hides the outage the state was built to expose.
