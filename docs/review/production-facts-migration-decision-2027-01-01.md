# Production facts + migration workflow draft + GLB review (2027-01-01)

Branch `feat/vision-approved-design-parts` at `eb8dc431`. Draft/checklist only:
nothing here was run against production, no workflow was edited, nothing was
pushed, merged or published, and no secret value appears in this file.
Repo facts verified locally at that head: `main` is `5548aac2` and already
carries migrations up to `0057_trim_categories` (42 migration files); this
branch adds `0058`–`0073` (58 files total) and the Mazda GLB. The production
applied level is **not** proven by any of that — only the owner queries in §1
prove it.

---

## 1. Checklist for the production-permission owner

Rules for every item: run from the owner's own shell/dashboard, never paste a
connection string, token or dump into chat/ticket/PR (the repo is public);
report only the named outputs (counts, names, SHAs, timestamps, yes/no facts).
Each item states its acceptance criterion; an item without its evidence stays
open.

### 1.1 Authentic live-catalogue export (595 models / 61 brands / 3063 configurations)

Tooling already in repo: `packages/db/scripts/export-live-models.mjs`
(`export:live-models` script in `@gap/db`). It opens a READ ONLY transaction,
reads baseline columns only (so it works before or after 0053/0057/0064 —
it picks the query chain by which columns exist), never prints the connection
string, refuses to overwrite without `--force`, and writes mode `0600` to
exactly `data/internal/<file>.json` (symlink-checked, git-ignored internal
tree). Exact command shape (owner fills the two bracketed values locally):

```bash
# in a clean checkout of the reviewed commit, after: pnpm install --frozen-lockfile
DATABASE_URL='<production connection string — owner shell only, never reported>' \
  pnpm --filter @gap/db run export:live-models -- \
  --out data/internal/live-models.json \
  --source-label live-catalogue \
  --environment production \
  --commit <full 40-char SHA of the checkout the export was run from> \
  --expect-models 595 \
  --expect-brands 61 \
  --expect-brands-with-models 61 \
  --expect-configurations 3063
```

Acceptance:

- Exit 0 and the one summary line reports `595 model(s), 61 brand(s),
3063 configuration(s)` plus the aliases report. Any other count = the
  export refuses (validator checks rows, not just claimed totals: duplicate
  identities, brand/slug contradictions, gapped-migration counting claims are
  all refused) — report the refusal text, do **not** re-run with lowered
  `--expect-*` values to force a pass; a count mismatch is a finding for the
  reviewer, not a flag to tune.
- The JSON's `source.environment` is `production`, `source.commit` is the
  full SHA above, `migrationHead`/`appliedMigrations` are present (they double
  as evidence for §1.3), and `aliasesStatus` is explicit (`present` with a
  count, or `absent` = 0064 not applied — never silently empty).
- Deliver the file itself through the reviewer's internal channel only (it is
  matching input for the 2000 pool, not a publication file; do not commit it).
  Report its sha256 (`sha256sum data/internal/live-models.json`) so the
  received copy can be matched byte-for-byte.

### 1.2 Publishing source, live commit, auto-publish (web and API separately)

Repo state: no `vercel.json`/`netlify.toml` in the tree; docs describe two
independent Vercel deployments (web + API) with a `preview` phase
(`docs/ops/preview-deployment.md`), and governance docs forbid manual
dashboard publishing. What the repo cannot prove is how the two production
projects are actually wired. Owner reports, **for web and for API each**:

| Fact                                                                                                                                                                        | Where to read it (dashboard, no secret)                                             | Acceptance                                                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vercel project name + root directory                                                                                                                                        | Project → Settings → General                                                        | Root dir matches the app (`apps/web` / `apps/api`) or is explained                                                                                                                           |
| Connected Git repo + production branch                                                                                                                                      | Project → Settings → Git                                                            | Repo is `global-automotive-platform`; production branch named exactly                                                                                                                        |
| Auto-publish on push/merge to that branch: on/off                                                                                                                           | Settings → Git (deploy hooks / ignored build step / auto-assign) + Deployments list | Explicit yes/no per project; "merge to main publishes production automatically" answered, not assumed                                                                                        |
| Current production deployment: commit SHA (full), branch, created-at, source (Git push / CLI / dashboard / redeploy)                                                        | Deployments → current Production → commit + "Source"                                | Full SHA reported; if it is not on `main`, that is stated plainly                                                                                                                            |
| Preview deployments: which branches trigger them                                                                                                                            | Settings → Git                                                                      | Confirms branch previews exist for the visual/moderation pass, and that preview env has no production `DATABASE_URL`/`JWT_ACCESS_SECRET` names (preview phase refuses to boot if they exist) |
| Production env var **names** only (never values): presence of `GAP_PHASE`, `DATABASE_URL`, `TRUST_PROXY_HOPS`, `BUILD_SHA`, `MIGRATIONS_EXPECTED`, `VISION_*` surface flags | Settings → Environment Variables (names visible)                                    | Name list reported; values never reported                                                                                                                                                    |

Cross-check the owner can run without dashboard access: the API health
endpoint reports `build` (from `BUILD_SHA`, default `dev`) and a migrations
check comparing applied names vs the shipped set
(`apps/api/src/monitoring/health.service.ts`):

```bash
curl -s https://<api-host>/health   # shape: {status, build, checks:[{name:'migrations',status,detail}]}
```

Acceptance: `build` is a real SHA matching the dashboard's production commit
(not `dev`), and the migrations check detail (`N applied, M expected`) is
reported verbatim. If `/health` is not public, report that instead of
working around it.

**Decision this unlocks:** whether merging this branch to `main` would
auto-publish web and/or API before migrations 0058–0073 are applied. If yes
for either, merge and migration order must be sequenced by the reviewer
(schema-first dispatches, or auto-publish paused) — merging first and hoping
is not an option, because the API health check fails closed when applied ≠
shipped migration set.

### 1.3 Applied migration level in production

Read-only queries (owner shell; `psql` shape, no value printed by the query
itself):

```sql
-- newest applied + total count
SELECT count(*) AS applied_count FROM pgmigrations;
SELECT id, name, run_on FROM pgmigrations ORDER BY id DESC LIMIT 5;
-- full applied list (names only) for set comparison against the branch
SELECT name FROM pgmigrations ORDER BY id;
-- database identity/size context (no credentials)
SELECT current_database(), pg_size_pretty(pg_database_size(current_database())),
       current_setting('server_version');
```

Acceptance: the full name list is reported (58 names at branch head is the
target set; `main` ships 42). The reviewer diffs it against
`packages/db/migrations/` at `eb8dc431`: every applied name must exist in the
branch set (an applied name the branch does not ship = stop, investigate
before any dispatch), and the pending set must be a contiguous suffix
starting at some `00NN` — gaps inside the applied range (note the file set
itself skips 0017, 0020, 0021, 0029–0039, 0043, 0049 by design) must match
the file set exactly, not be "filled".

### 1.4 0061 state over the 9,521 transferred claims

0061 marks the NGK (7,260) + ATE (2,261) transferred claims in
`compatibility_records` as `is_reference_only`, identified by provenance
(`source_url` prefix or registered `data_sources` row), never demoting
`verified` rows; it also adds `ck_compat_reference_not_verified`, the
clear-on-verify trigger and two partial indexes. State query — safe before
0058 (column absent → first query errors, which itself proves 0058/0061 not
applied; report that), meaningful after:

```sql
-- does the column/constraint/trigger exist yet?
SELECT column_name FROM information_schema.columns
 WHERE table_schema='public' AND table_name='compatibility_records'
   AND column_name='is_reference_only';
SELECT conname FROM pg_constraint WHERE conname='ck_compat_reference_not_verified';
SELECT tgname FROM pg_trigger WHERE tgname='trg_compat_reference_clears_on_verify'
   AND NOT tgisinternal;

-- the claims themselves, by provenance and state
SELECT
  count(*) FILTER (WHERE cr.is_reference_only)                       AS marked_reference_only,
  count(*) FILTER (WHERE NOT cr.is_reference_only
                     AND cr.verification_status <> 'verified')      AS unmarked_unverified,
  count(*) FILTER (WHERE cr.verification_status = 'verified')        AS verified,
  count(*)                                                           AS provenance_total
FROM compatibility_records cr
WHERE starts_with(cr.source_url,
        'https://www.ngkntk.com/fileadmin/general_content_all_countries/catalogues/2026/ngk_catalogue_sparkplugglowplug_2026-2027_en.pdf')
   OR starts_with(cr.source_url,
        'https://www.ate-brakes.com/media/6559/catalogue-ate-drum-brakes-trommelbremsen-2026.pdf')
   OR cr.source_id IN (SELECT ds.id FROM data_sources ds WHERE ds.url IN (
        'https://www.ngkntk.com/fileadmin/general_content_all_countries/catalogues/2026/ngk_catalogue_sparkplugglowplug_2026-2027_en.pdf',
        'https://www.ate-brakes.com/media/6559/catalogue-ate-drum-brakes-trommelbremsen-2026.pdf'));

-- invariant that must hold at all times after 0061 (expect 0)
SELECT count(*) FROM compatibility_records
 WHERE is_reference_only AND verification_status='verified';
-- the 979 draft parts must be untouched by all of this (report the count)
SELECT status, count(*) FROM products GROUP BY status ORDER BY status;
```

Acceptance: numbers reported as-is. Expected shape after 0061 is applied:
`unmarked_unverified = 0`, invariant count `0`, constraint + trigger present.
`provenance_total` need not equal 9,521 (claims that never resolved to a
catalogue vehicle were never inserted; the migration deliberately does not
assert the feed count) — but any shortfall vs 9,521 must be reported, not
rounded up, and no bulk approval of these claims is authorised by this
checklist. Before 0061: `marked_reference_only` may be 0 with the column
present (0058 applied, 0061 pending) — that is the expected pre-state, and
buyer search must already exclude them via trust rules, which is a code
property, not something this query proves.

### 1.5 Backup + restore proof

Policy already written: `docs/ops/backup-policy.md` (daily 02:00 UTC, RPO
24h, RTO 60m, 30-day retention, newest 7 never deleted, mode `0600`, dump =
production data) with recorded gaps: no timer installed, no automated
off-host copy, no PITR, no automated alerting. Tooling:
`scripts/backup/{backup,verify,restore}.ts` (`pnpm backup`,
`pnpm verify:backup`, `pnpm restore:backup`). Proof required **before the
first 0055+ dispatch**, all free/local:

```bash
# 1. fresh backup immediately before the migration window (owner host)
BACKUP_DIR=<owner-chosen dir> pnpm backup --label pre-migrate-0055
# 2. integrity + freshness of the newest backup
pnpm verify:backup --latest "$BACKUP_DIR" --max-age-hours 26
# 3. restore drill into a throwaway database (created, checked, dropped)
pnpm restore:backup --latest "$BACKUP_DIR" --scratch
```

Acceptance — report only these facts, never the dump/manifest contents
(manifest holds table row counts/hashes; treat as production data):

- Backup: file name, size, sha256 (printed by the script), table count, row
  total, migration head recorded in the manifest — and that head equals the
  §1.3 newest applied migration. A backup whose head is behind production
  proves nothing about the migration window.
- Verify: exit 0 (all six checks; drift vs live reported, `--require-no-drift`
  only immediately after the backup).
- Restore drill: exit 0 with all 3 checks PASS (tables, rows+content md5,
  migration head) and the scratch database dropped; restore duration
  recorded (feeds the RTO claim with a production-shaped number, replacing
  the 2026-12-15 seed measurement).
- Timer/off-host facts stated explicitly: is the daily cron/systemd timer
  installed (show the schedule line, no secrets), and does a second copy
  leave the host, where, and how often? "Not yet" is an acceptable answer;
  silence is not. The `restore_point` input of every production-migrate
  dispatch (§2) must name this backup/branch + ISO-8601 timestamp.
- Client/server version match confirmed (`pg_dump --version` major ≥
  `server_version` major from §1.3), per `docs/ops/backup-and-restore.md`.

### 1.6 Client-IP / edge facts (rate limiting correctness)

Code posture: API keys limits on Express `req.ip`, honouring
`TRUST_PROXY_HOPS` (0–5, default 0; production + 0 logs a loud warning).
Web forwards the visitor address to the API for the contact form as a single
`x-forwarded-for` (`apps/web/src/lib/client-ip.ts`: `x-real-ip` if the
platform sets it, else leftmost parseable entry). Client bucket 100/min/IP,
server bucket 1000/min/source-IP, throttler 60/min, auth 10/min
(`docs/ops/rate-limit.md`). Owner reports:

| Fact                                                                                                                  | How                                                                                                                                          | Acceptance                                                                                       |
| --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| How many proxies sit in front of the API in production (Vercel edge only? CDN in front of that? web→API hop counted?) | Deployment topology from §1.2 + any CDN/DNS proxy in front                                                                                   | A number, with the chain named hop by hop                                                        |
| `TRUST_PROXY_HOPS` value set in production API env                                                                    | Dashboard env list (§1.2; this one value is not a secret and may be reported)                                                                | Equals the hop count above; specifically `1` if only the web tier/platform proxy forwards        |
| Whether the platform sets `x-real-ip` / appends `x-forwarded-for` on web requests                                     | One request to a header-echo route if one exists, else platform docs for the actual plan; do not add a debug endpoint to production for this | Stated as observed or as platform-documented, labelled which                                     |
| Startup log line check                                                                                                | API production logs at last boot                                                                                                             | Presence/absence of the `TRUST_PROXY_HOPS=0 while NODE_ENV=production` warning reported verbatim |
| Web→API path: same project/region or public internet; does the API see the web tier as one source IP                  | §1.2 topology                                                                                                                                | Confirms server bucket (1000/min) is sized for aggregate site traffic, not per-visitor           |

Failure meaning, stated so the reviewer can judge: hops too low → all
visitors share the proxy/web bucket (contact form limit becomes global,
edge ceiling can 429 the whole site); hops too high → a client can spoof
`x-forwarded-for` entries and mint fresh buckets (auth limit weakened).
Either mismatch is a publish blocker for the contact/auth surfaces, not a
tuning detail.

---

## 2. Draft decision: extend `production-migrate.yml` to 0055–0073, one per dispatch

**Status: draft for reviewer decision. The workflow file is not edited by
this document.** Current workflow covers 0053/0054 only: manual
`workflow_dispatch`, confirmation phrase, declared restore point
(shape-checked, recorded in job summary), `PRODUCTION_DB_URL` environment
secret on `production-db` scoped to DB steps only, files materialised from a
pinned reviewed commit and sha256-checked before any DB connection,
next-pending-name guard, `node-pg-migrate up 1`/`down 1`
`--single-transaction`, per-migration verify stage, rollback only when the
migration is the newest applied. The draft keeps every one of those guards
and generalises the stage list. A files-only planner already exists and was
run for this draft (no DB, refuses if `DATABASE_URL` is set):

```bash
env -u DATABASE_URL node scripts/ci/production-migrate-plan.mjs        # human plan + fingerprints
env -u DATABASE_URL node scripts/ci/production-migrate-plan.mjs --json # machine plan
```

It proves at `eb8dc431`: 0055–0073 contiguous, one file each, registered
"in use" in `docs/migrations-numbering.md`, non-empty up **and** down
sections, no `CONCURRENTLY`/in-file transaction control (incompatible with
`--single-transaction`). Fingerprints below are its output; they must be
re-generated at whatever commit the reviewer pins, and any later edit to a
migration file invalidates its fingerprint and this draft's row.

### 2.1 Proposed workflow shape (decision points marked ◆)

- Inputs: `migration` (choice `0055`…`0073`), `action` (choice
  `measure|run|verify|rollback`), `confirm` (`APPLY-<NNNN>` for
  measure/run/verify, `ROLLBACK-<NNNN>` for rollback — phrase names the
  migration so a stale dispatch form cannot apply the wrong one),
  `restore_point` (`"<name> <ISO-8601>"`, as today). ◆ Alternative: 58
  stage options like today (`run-0055`, `verify-0055`, …) — rejected in
  this draft: unwieldy and error-prone; two small choices encode the same
  one-per-dispatch rule.
- Source of files ◆: 0055–0057 are already on `main`; 0058–0073 exist only
  on this branch. Two honest options: (a) merge first, then checkout `main`
  and verify all 19 fingerprints against the merged tree — only safe if
  §1.2 proves merge does not auto-publish ahead of the schema, or
  auto-publish is paused; (b) keep the 0053/0054 pattern: checkout `main`
  full-depth, materialise 0058–0073 from the pinned reviewed branch commit
  (`eb8dc431` or its successor) with `git show`, fingerprint-check before
  connecting. Draft recommendation: **(b) until §1.2 is answered**, because
  it does not depend on publishing behaviour; switch to (a) only with the
  auto-publish facts in hand. Either way the pinned commit + all 19 sha256
  values live in the workflow `env:` exactly as `SHA_0053/SHA_0054` do now.
- Guards unchanged, generalised: confirmation phrase; restore-point shape +
  summary record; secret present-check without printing; fingerprint check
  before DB connection; before `run`, next pending (branch file set minus
  `pgmigrations`) must be exactly the chosen migration — if production is
  behind 0055 (e.g. still pre-0053), the run prints every pending migration
  and stops: 0053/0054 stages run first, this plan does not skip them;
  before `rollback`, newest applied must be the chosen migration.
- Execution: `pnpm --filter @gap/db exec node-pg-migrate up 1 -m migrations
--migration-file-language sql --check-order false --single-transaction`
  (and `down 1` for rollback) — positional `1`, never bare `up`.
- `measure` (once, before 0055, and re-runnable any time): pgmigrations
  count + last 5, every pending name, DB size, plus the §1.4 0061 block and
  row counts of tables the next migration touches. Read-only.
- `verify` is a separate dispatch after every `run`, never skipped, never
  combined. Verify = generic assertions (pgmigrations row exists exactly
  once; next pending is the following migration) **plus** the per-migration
  assertion in the table. A failed verify stops the chain: no next `run`
  until the reviewer decides (fix-forward vs rollback of the newest only).
- Concurrency group `production-migrate`, `cancel-in-progress: false`,
  `permissions: contents: read`, environment `production-db` — unchanged.
  Owner setup from the current file header still applies (environment
  secret, allowed deployment branch `main`, optional required reviewers ◆
  — draft recommends enabling required reviewers for the 0058+ chain since
  several downs are destructive, see rollback classes).

### 2.2 Per-migration table (purpose from file headers; risks from the planner)

Rollback classes: **F** function/view replace — down restores prior body, no
data loss. **D** down exists but drops tables/columns — destroys anything
written after apply; only safe before the feature writes. **G** down is
guarded in-file and refuses once new-shape data exists. **N** marking/data
correction deliberately not undone by down. **I** index-only.

| #    | File                                            | Purpose (header)                                                                                                                                                                    | sha256 (at `eb8dc431`) | Apply risks                                                                                                                           | Verify assertion (beyond generic)                                                                                             | Rollback                                                                              |
| ---- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 0055 | `0055_search_dash_normalize.sql`                | `search_normalize` folds dashes (owner stage first), `search_catalog` folds query terms; 5 trigram indexes rebuilt                                                                  | `9689e246…c5182f`      | replaces-function                                                                                                                     | `search_catalog(array['بي-ام-دبليو'],…)` and unhyphenated spelling return same hits; one `search_catalog` signature           | F                                                                                     |
| 0056 | `0056_search_keeps_null_powertrain.sql`         | LEFT JOIN transmissions/drivetrains in search; null-safe powertrain match text (0047/0048 regression fix)                                                                           | `b83821c6…b51e4d`      | replaces-function                                                                                                                     | a configuration with NULL transmission still returned by search; LEFT JOINs present in functiondef                            | F                                                                                     |
| 0057 | `0057_trim_categories.sql`                      | Trim category holds many configurations; config key = (trim, engine, transmission, drivetrain) NULLS NOT DISTINCT; lifecycle columns                                                | `ba278bbb…fc4da22`     | unique-index, check, FK, drops-index                                                                                                  | new unique index present, old `uq_trim_name` shape gone, lifecycle columns exist, config count unchanged vs measure           | G (refuses if multi-config/retired/sourced rows exist)                                |
| 0058 | `0058_parts_dealers_marketplace.sql`            | Final parts/dealers system: part_types/definitions/fitments/offers/photos, fingerprint dedupe, trust levels, 30-day expiry; 979 drafts + 9,521 claims marked reference-only columns | `594e1dbd…68813`       | unique-index                                                                                                                          | new tables exist and are empty (offers/definitions/fitments), `products` count unchanged, `is_reference_only` columns present | D (drops marketplace tables + columns)                                                |
| 0059 | `0059_service_center_hours_services_badges.sql` | Service-centre hours/services/badges + reviewer uuid links, 2 indexes                                                                                                               | `74c162ec…4f6d`        | none flagged                                                                                                                          | 4 columns on `service_centers`, defaults `'{}'`, row count unchanged                                                          | D (drops columns)                                                                     |
| 0060 | `0060_community_newsletter.sql`                 | Community photo columns, saves/reports tables, newsletter subscriptions, unique like index                                                                                          | `9b30a2ca…ace4fa9e`    | unique-index (fails if duplicate likes exist — pre-check in measure)                                                                  | tables exist empty, `ux_likes_user_post` present                                                                              | D                                                                                     |
| 0061 | `0061_mark_transferred_fitment_claims.sql`      | Mark 9,521 NGK/ATE claims reference-only by provenance; check constraint + clear-on-verify trigger + 2 partial indexes                                                              | `2b3d428c…df02`        | updates-rows, check, replaces-function                                                                                                | §1.4 block: `unmarked_unverified=0`, invariant `0`, constraint+trigger present, verified count unchanged vs measure           | N (guards removed, marking stays — by design)                                         |
| 0062 | `0062_moderation_penalties_offer_reports.sql`   | Held status + spam score/reasons, user penalties, part-offer reports                                                                                                                | `60aad7f4…209e5`       | unique-index, check                                                                                                                   | `user_penalties`/`part_offer_reports` exist empty, held-status checks present                                                 | D (held→hidden rewrite, then drops)                                                   |
| 0063 | `0063_active_catalogue_search.sql`              | Search serves active trims/configs only; provenance pair/source/alias checks                                                                                                        | `e96e0ad2…2767a`       | check (fails on half-written provenance rows — pre-check counts in measure), replaces-function                                        | retired config absent from search; 7 new constraints present                                                                  | F+ (function + constraint drops; no data loss)                                        |
| 0064 | `0064_car_spec_nine_schema.sql`                 | Nine-decision car-spec schema: field_provenance, model_aliases, identity relations, quarantine, spec gates/reports. Imports nothing                                                 | `fc9b2abb…96558`       | updates-rows, unique-index, check, replaces-function                                                                                  | new tables exist empty, alias/provenance constraints present, catalogue counts unchanged (595/3063 shape)                     | G (refuses once provenance/alias rows exist)                                          |
| 0065 | `0065_vehicle_specification_qualifiers.sql`     | Spec qualifiers: fuel/octane trigger + fail-closed pre-check, octane raw/scale, parking/CarPlay/Android-Auto fields                                                                 | `7d285c26…2f12a41`     | updates-rows, check, drops-view (pre-check stops apply if octane sits on non-petrol rows — that stop is a data decision, not a retry) | trigger present; octane-on-non-petrol count = 0                                                                               | G (refuses once qualifier values filled)                                              |
| 0066 | `0066_report_resolution_comment.sql`            | Report resolution: reason = decision type, optional `resolution_comment`, community resolver columns; moves existing comments                                                       | `565c07ce…2a428`       | updates-rows, check                                                                                                                   | closed offer reports: reason ∈ {resolved,dismissed}, old comment text preserved in `resolution_comment` (count vs measure)    | D− (reason restored from comment; community resolver data lost)                       |
| 0067 | `0067_dimensions_resolution_official_check.sql` | Official-check kind/scope on `not_published_by_source` provenance; NOT VALID requirement                                                                                            | `ff04211d…fab`         | check, not-valid-constraint (pre-existing rows unvalidated — debt recorded, later VALIDATE is its own decision ◆)                     | columns + NOT VALID constraint present (`pg_constraint.convalidated=false` expected and reported)                             | G (refuses once official-check evidence recorded)                                     |
| 0068 | `0068_community_report_open_unique.sql`         | One open community report per reporter/post (partial unique index)                                                                                                                  | `93a2a3c7…699d`        | unique-index (fails if duplicate open reports exist — moderator resolves first; migration deletes nothing)                            | index present; duplicate-open count = 0                                                                                       | I                                                                                     |
| 0069 | `0069_search_rejected_gate.sql`                 | Search obeys publish gate: rejected/deprecated configs + products absent from all branches                                                                                          | `8d12310e…7616`        | replaces-function                                                                                                                     | known rejected config absent from search; unverified still searchable                                                         | F                                                                                     |
| 0070 | `0070_search_active_brand_gate.sql`             | Search honours manufacturer/brand `is_active` in every vehicle branch                                                                                                               | `8112368b…178`         | replaces-function                                                                                                                     | deactivated-brand model absent from search (test on a brand already inactive; do not toggle production data to test)          | F                                                                                     |
| 0071 | `0071_fitment_creator_attribution.sql`          | `part_fitments.created_by_user_id` + `source_note_by_user_id` (separation of duties); legacy NULL                                                                                   | `563d45cc…950`         | none flagged                                                                                                                          | both columns exist, all existing rows NULL                                                                                    | D (drops columns; attribution written meanwhile is lost)                              |
| 0072 | `0072_dimensions_single_category.sql`           | `car_spec_dimensions_resolution` view: one category per dimension field, conflict first                                                                                             | `db8e29f4…04298`       | none flagged                                                                                                                          | view returns one row per configuration; category sums ≤ 8                                                                     | F (view replace)                                                                      |
| 0073 | `0073_approve_verified_pending_only.sql`        | `fn_approve_verified` approves pending only, non-empty reason (0023 resurrection hole closed)                                                                                       | `2757493b…d17`         | updates-rows, replaces-function                                                                                                       | functiondef refuses non-pending; approving an already-verified row in a rolled-back transaction raises                        | F (down restores permissive 0023 body — rolling back reopens the hole; reviewer-only) |

Full sha256 values: regenerate with the planner command above at the pinned
commit; the workflow must carry the full 64-char values, not these prefixes.

### 2.3 Stop conditions (any one halts the chain; nothing auto-retries)

1. Fingerprint mismatch, pinned commit absent, or file set ≠ 19 expected.
2. Next pending ≠ chosen migration (including production behind 0055, or an
   applied name the branch does not ship).
3. Restore point missing/malformed, or §1.5 backup proof not on record for
   this window; backup migration head ≠ §1.3 head.
4. Any verify assertion fails, or counts move unexpectedly vs `measure`
   (catalogue 595/3063 shape, `products` drafts, verified-claim count).
5. Pre-check failures that are data decisions: duplicate likes (0060),
   half-written provenance (0063), octane on non-petrol (0065), duplicate
   open reports (0068). Resolve data first, with reviewer approval; never
   edit the migration to force it through.
6. Rollback requested for a D/G/N-class migration after its feature has
   written production rows, or rollback of anything that is not the newest
   applied. G-class downs refuse on their own; D-class downs do not — the
   human gate is the only protection, hence required reviewers ◆.
7. §1.2 shows merge auto-publishes and the code/schema order for the next
   migration is not yet decided; or API health migrations check is red for
   an unexplained reason.
8. Lock waits / statement timeouts on the big tables (0055 index rebuilds,
   0057/0064 ACCESS EXCLUSIVE locks): abort the dispatch, do not re-dispatch
   in a loop; schedule a quiet window. `--single-transaction` means a failed
   apply leaves no partial schema — confirm with `measure` before deciding.

Sequencing note for the reviewer: search-function migrations
(0055/0056/0063/0069/0070) and additive schema are safe ahead of the new
code; 0058/0062/0071 only matter once dealer/moderation code deploys, and
their D-class downs argue for applying them in the same window as that
deploy, not weeks before. 0061 should land before any parts surface opens
publicly. None of 0055–0073 imports catalogue data or touches the 2000-model
gate.

---

## 3. GLB review — `apps/web/public/models/`

Inventory at `eb8dc431` (6,357,543 bytes total in the directory; everything
under `public/` is served statically at `/models/<file>` with no auth, so
"referenced by the studio" vs "directly reachable" is about discoverability
and intent, not access control — every file below is fetchable by URL once
deployed, referenced or not):

| File                                      |                    Bytes | Triangles (manifest) | Referenced by                                                                      |
| ----------------------------------------- | -----------------------: | -------------------: | ---------------------------------------------------------------------------------- |
| `coupe.high.glb`                          |                2,053,300 |               36,178 | StudioViewer LOD 0 (`coupe`), MeasureRunner                                        |
| `coupe.medium.glb`                        |                  794,132 |               13,237 | StudioViewer LOD 1                                                                 |
| `coupe.low.glb`                           |                  360,840 |                5,450 | StudioViewer LOD 2                                                                 |
| `mazda-3-hatchback.high.glb`              |                1,597,540 |              186,811 | StudioViewer/StudioApproved (`mazda-3-hatchback`, high only — no medium/low exist) |
| `suv.high.glb`                            |                  564,408 |                7,951 | StudioViewer LOD 0 (`suv`)                                                         |
| `suv.medium.glb`                          |                  368,960 |                2,922 | StudioViewer LOD 1                                                                 |
| `suv.low.glb`                             |                  176,004 |                2,086 | StudioViewer LOD 2                                                                 |
| `test_sport_001.{high,medium,low}.glb`    | 13,944 / 11,668 / 10,360 |  1,940 / 1,140 / 644 | StudioViewer + studio/build (selectable test model)                                |
| `test_suv_001.{high,medium,low}.glb`      | 13,904 / 11,656 / 10,352 |  1,940 / 1,140 / 644 | StudioViewer + studio/build (selectable test model)                                |
| `wheel-aero.glb`                          |                   44,820 |                1,472 | StudioViewer wheel swap (`/models/wheel-${wheels}.glb`)                            |
| `wheel-spoke.glb`                         |                   51,280 |                1,820 | StudioViewer wheel swap                                                            |
| `asset_manifest.json`                     |                   24,635 |                    — | StudioViewer (`loadAssetManifest`, geometry contract for all 7 assets)             |
| `poster-coupe.webp` / `poster-suv.webp`   |            6,964 / 7,716 |                    — | WebGL fallback poster (Mazda reuses coupe poster), StudioLaunch                    |
| `stage-hero.webp` / `stage-hero-840.webp` |          19,627 / 36,486 |                    — | studio stage hero                                                                  |
| `mazda-3-hatchback.license.txt`           |                    2,304 |                    — | not linked from UI; served at `/models/mazda-3-hatchback.license.txt`              |

Findings:

- **No unreferenced GLB.** All 14 GLBs are reachable through studio code
  paths (model select includes the two `test_*` models in the production
  UI, not just dev). The exposure question is therefore not "orphan files"
  but "test models and full-res files are public by design": anyone can
  fetch `/models/coupe.high.glb` etc. directly, bypassing LOD choice.
  That is normal for a public 3D studio, but it means licence attribution
  must travel with the files themselves (it does for Mazda: `asset.extras`
  in the GLB + the `.license.txt` beside it), not only in page copy.
- **Mazda licence/attribution state: in order for CC-BY-4.0, trademark
  question still open.** `mazda-3-hatchback.license.txt` records work,
  author (Antonis_zks), Sketchfab source, CC-BY-4.0, retrieval provenance
  (TokyoRT assets-1 archive, hashes), VISION's changes (rename +
  glTF-Transform optimise 6,062,788 → 1,597,540 bytes, attribution
  preserved), and explicitly flags that CC-BY covers copyright, not Mazda
  trademarks/badges. Register entry exists (`docs/licenses/3d-models.json`:
  `mazda-3-hatchback`, CC-BY-4.0, Antonis_zks), the viewer renders the
  credit beside the model (`model-credit.ts` reads the same register), and
  StudioApproved shows the localised credit line (ar/en) stating it is
  visual customisation not linked to catalogue specs. File sha256 verified
  locally: `5fcfe77c…d7f5b`, matching the licence file. Remaining decision
  is the reviewer's: named-marque model with possible badges in a public
  catalogue-adjacent studio — keep, badge-strip, or restrict to
  branch-review. Coupe/SUV are CC-BY-4.0 generic models (mk2design /
  Comrade1280) with register credits; wheels and test models are
  project-generated.
- **Performance budget:** `apps/web/performance-budget.json` caps `models/`
  at 2,200 KB per file / 384 KB average (measured 2026-12-15, pre-Mazda).
  Largest file `coupe.high.glb` ≈ 2,005 KiB passes per-file; Mazda
  ≈ 1,560 KiB passes per-file but is the triangle outlier: 186,811 tris at
  the only LOD, vs coupe high 36,178. On the auto-LOD path
  (deviceMemory/connection-aware) a low-end phone still downloads the full
  1.6 MB / 187k-tri Mazda because no medium/low exists — the manifest
  `lodFor` falls back to level 0. That is the one real perf gap: generate
  `mazda-3-hatchback.medium/low.glb` (simplify + meshopt, same pipeline as
  the high) or accept and record the exception ◆. Directory average is
  pulled up by the two >1.5 MB highs; if the budget gate counts all 21
  files it should be re-measured at this head before publish rather than
  assumed green. Service worker treats `/models/` as revalidate-prefix
  (not precached), and `next.config.ts` sets no long-cache header for
  `/models/*` — repeat studio visits revalidate multi-MB GLBs; immutable
  caching is unsafe with unhashed filenames, so either hash filenames or
  accept revalidation ◆ (bandwidth vs staleness decision, free either way).
- **Manifest drift check:** `asset_manifest.json` byte counts match the
  files on disk for every asset (spot-verified against `ls -l`); it is
  generated by `apps/web/scripts/gen-asset-manifest.mjs` — regenerate, don't
  hand-edit, if any GLB changes.

---

## 4. Decisions needed

From the **production-permission owner** (facts, §1): authentic 595 export

- sha256; web/API publishing wiring + live SHAs + auto-publish yes/no;
  applied migration name list; 0061 counts; backup/verify/restore-drill
  evidence + timer/off-host facts; proxy chain + `TRUST_PROXY_HOPS` value.

From the **reviewer** («المراجع»): (1) migration file source option (a)
merge-first vs (b) pinned-commit materialise, in light of auto-publish
facts; (2) required reviewers on `production-db` for the D/G/N-class chain;
(3) apply-window grouping (search/additive first vs parts/moderation with
their deploy); (4) 0067 NOT VALID validation debt — schedule or accept;
(5) Mazda trademark posture for public studio; (6) Mazda medium/low LOD
generation or recorded budget exception; (7) `/models/*` cache policy.
No merge/publish/migration dispatch is authorised by this document.
