# Publish gates — staged safe publish (2026-12-31)

Branch `feat/vision-approved-design-parts`. Goal: a staged safe publish of
what is built, **not** waiting for the 2000-model goal. Nothing here merges
or publishes: that decision is the reviewer's, taken after notification.
Each gate is closed only with the evidence named; anything else is open with
its reason and its fix. No secret appears in this file.

## Why not publish this minute — the short answer

The code is built and the surfaces that must stay closed are closed in
production by flag. What is missing is not features; it is proof about the
live system: the final CI verdict on the exact head, the production
database's applied migration level, and a backup/restore proof against
production-shaped data. Community photo upload no longer waits on durable
storage to publish stage 1: by the reviewer's storage decision it is
hard-closed in production (branch review only) until a free durable store
is proven with supervision, deletion and backup, and temporary local disk
is never adopted as the durable answer. Part-photo upload is now closed the same way by the reviewer's
parts-storage decision, with external photo links verified before display. Publishing before the live-system proofs would
risk the live catalogue (595 models / 3063 configurations) that users
already see. The staged order below closes them in the fastest safe order.

## Gate table

| #   | Gate                                                           | State                                                                | Evidence / reason                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Fix and owner                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --- | -------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | CI on the exact head (unit, build, `test:db` on PostgreSQL 16) | **Open — red on `cc7095d3`; three causes fixed, awaiting green run** | Head `bbe7bb8c`: 5 workflow runs created 2026-12-31T21:50:36Z; Governance success, axe (ar+en) success, 3D jobs success, Vercel Preview Comments success; main CI run `53043922725` still pending/in progress when read at 21:54Z. Evidence refresh 2027-01-01 on head `d2307d8e` (bundle baselines for the account/garage API routes): web `test:unit` 390/390 locally (370+20, exit 0); the CI verdict for this exact head has not been read with the tools available here, so this gate stays open — a local pass is not a green run. Earlier head `d4e10384` CI was red (database job failed only on db-types drift; API, bundle, dataset, e2e steps failed) and those causes were fixed in later commits, but a fix is not a green run. Storage-lock head `cc7095d3` was read from GitHub Actions on 2027-01-01: Governance, 3D, Data CI and Accessibility workflows succeeded; main CI run `53046579340` completed **failure**. Its quality, web-build and compose jobs succeeded; dataset (regenerating-dataset step), database (final db-types drift step), API tests, axe/Lighthouse (Lighthouse step) and admin e2e jobs failed. Local passes do not override that verdict, and the failing-step logs were not readable without sign-in, so no cause is claimed here beyond the named steps. | 2027-01-01 fixes on this branch: dataset — `OPENPYXL_LXML=False` forced in `tools/dataset/export.py` (lxml present locally, absent in CI, different XML bytes for identical content) and `dataset.xlsx` regenerated (sha256 `96b5aecc…`, stable across reruns; validate/invariants/determinism green locally). database — `db-types.ts` fully regenerated with kysely-codegen against the migrated schema (99 interfaces, type lines unchanged; only ordering and 0064/0065 column comments), ending hand-appended drift; rule: generated only, never hand-edited. Lighthouse — `/ar/studio` CLS 0.378 deterministic (Arabic font swap wraps chooser heading/lead, pushing grid); RTL mobile min-heights reserve post-swap height in `globals.css`; a11y/BP/SEO were 1.00 on all URLs locally. API cause found and fixed 2027-01-01: the contract suite requires every documented operation and (operation, status) pair to be exercised, and the 8 account/garage/community-viewer operations added to `openapi.json` were never called (their surfaces are closed in the CI environment), leaving 30 documented pairs unexercised — a deterministic failure independent of coverage. `test/contract.spec.ts` now exercises all of them: successes with the surfaces explicitly opened for the non-production run, and 401/403-closed/400/404/409 in the error suite; API typecheck passes locally, full proof is the CI run (no local PostgreSQL here). Coverage threshold unchanged at 80%. Admin e2e: failing step/engine still unread; closed surfaces are not visited by any spec, so they are not a direct cause. Likely risks addressed without weakening assertions: CI expect timeout 15s (runner speed), keyboard Tab test no longer assumes Safari tabs through links (Chromium still asserts Tab order; WebKit asserts focusable + Enter). Remaining e2e risks if it stays red: studio memory test on software WebGL/WebKit, shared DB state between engines, search server budget. Then read a green run on the exact head that will merge. Owner: روكي. |
| 2   | Publishing source and whether merge auto-publishes             | **Partly proven**                                                    | Live site `global-automotive-platform-3a95.vercel.app/en` read 2026-12-31 21:54Z still serves the old design with 595 models / 61 brands / 158 workshops; `main` is `5548aac`, unchanged. The Vercel GitHub app builds a preview for this branch (preview check on `bbe7bb8c`), so Vercel is connected to the repo and a merge to `main` is expected to trigger a production web deploy — but the production branch setting inside Vercel has not been read, so auto-publish on merge is **not proven**. API publishing source is likewise unread.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Whoever holds the Vercel account reads the production-branch setting and the API deploy source, and reports them (no secret). Owner: account holder / reviewer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 3   | Production migrations 0055–0067                                | **Open — level unknown**                                             | Migrations on the branch run to `0067`; `production-migrate.yml` covers `0053`/`0054` only. The production applied level of `0055`–`0067` is not proven from the repository (`docs/review/acceptance-gate-schema-2026-12-31.md`). The files-only plan is prepared: `scripts/ci/production-migrate-plan.mjs` proves contiguity, down sections, fingerprints, and per-migration risks (0061 marks 9,521 claims; unique indexes in 0057/0058/0060/0062/0064 can fail on live duplicates; search function replaced in 0055/0056/0063).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Production-access holder reports the applied level (read-only count, no secret). Then one migration per dispatch with a verify stage between each, 0061 dry-run counts first. Owner: production-access holder; روكي prepares each step.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 4   | Fitment-claim marking (0061) in production                     | **Open**                                                             | Mechanism proven locally (reference-only flag, constraint, trigger); production row state not proven.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Owner dry-run counts before apply (gate 3 sequence). Owner: production-access holder.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 5   | «339 تاجر» claim                                               | **Closed**                                                           | No dealer-count claim in the UI; `apps/web/tests/dealers-approval-gate.test.ts` asserts the 339 collected rows publish no count until individually approved (approved count is what shows).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | None. Keep the test in `test:unit`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 6   | Backup and restore                                             | **Partly proven**                                                    | Backup/restore scripts exist (`scripts/backup/`) and CI's database job runs `test:backup-restore` on PostgreSQL 16; that proves the mechanism on CI data, not a restore of production-shaped data, and no production backup schedule is documented in the repo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | In the gate-3 sequence: take a production backup before the first migration dispatch and restore it into a scratch database as proof. Owner: production-access holder with روكي's checklist.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 7   | Durable image storage                                          | **Decided and closed for stage 1; durable proof open**               | Reviewer storage decision implemented: community photo upload is branch-review only (`VISION_COMMUNITY_PHOTO_UPLOAD`, closed by default, hard-closed in production whatever the variable says); the picker is not drawn while closed, the web proxy and API refuse with `FEATURE_CLOSED` before any write, and a new post cannot attach an uploaded community photo while closed. Existing-photo read/delete stay open for supervision/removal. The only driver is temporary local disk behind `StorageDriver` (`apps/api/src/media/storage.ts`), explicitly not durable; Part photos use the same driver and are now covered by the reviewer's parts-storage decision: part-photo upload is branch-review only (`VISION_PART_PHOTO_UPLOAD`, closed by default, hard-closed in production), the sell form hides the file picker while closed, the web proxy and API refuse with `FEATURE_CLOSED` before any write, and a new offer cannot attach an uploaded local-disk photo while closed. External photo URLs stay allowed; approving an offer that carries them requires the reviewer to confirm every link was verified (`externalPhotosChecked`, refused otherwise with `EXTERNAL_PHOTOS_UNVERIFIED`, recorded in the decision audit). Existing-photo read/delete stay open for supervision.      | Stage 1 may publish with community upload closed. Opening it later needs proof of a free durable store (no card, no money) with supervision, deletion and backup, plus a deliberate code decision — never a variable alone. Stage 1 may also publish with part-photo upload closed and external links verified at approval. Opening either upload later needs the same durable proof plus a deliberate code decision.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 8   | Moderation / supervision                                       | **Built, needs live proof**                                          | Admin moderation, penalties (0062), offer reports, pre-moderation and spam gates are implemented with admin UI; proof so far is local tests and PGlite, not the production database.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | After gate 3, one supervised pass on the preview deployment: report → resolve → penalty. Owner: روكي + reviewer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 9   | GLB / 3D studio                                                | **Partly proven**                                                    | Studio is built with the approved layout; generic GLB models ship in `apps/web/public/models/` and 3D CI jobs passed on `bbe7bb8c`. The Mazda 3 GLB is pushed and optimised but **not linked** in the studio pending visual/trademark/node review.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Reviewer visual decision on linking the Mazda model, or publish stage 1 with the generic models only. Owner: reviewer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 10  | Visual review, laptop and mobile                               | **Open**                                                             | Design images were approved by the owner; implementation screenshots exist under `docs/screenshots/` and `docs/evidence/screenshots/`, but a fresh laptop+mobile pass over the current head has not been recorded, and axe passing is not a visual review.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Capture current-head screenshots (1440 and 390) of home, catalogue, car, compare, parts, workshops/dealers, community, studio, login; reviewer accepts or returns. Owner: روكي captures, reviewer judges.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 11  | 595-model export (slugs/aliases)                               | **Open — documented blocker, not a publish blocker**                 | 595/3063 exist only in the live database, in no repo file; public export is blocked by the separate undeclared API origin. This gates model matching and spec filling for the 2000 goal, **not** a staged publish of the current site.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Read-only export by the production-access holder (assertions 595/61/3063, unique slugs, aliases) when matching resumes. Owner: production-access holder; matching stays with the reviewer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 12  | Closed surfaces stay closed in production                      | **Closed**                                                           | Account profile, garage, community viewer, community photo upload and part photo upload: closed by default, hard-closed in production whatever the variables say, evaluated at runtime, flagged HTML never cached; registration hard-closed in production; finance has no switch and stays closed. API endpoints and web proxies refuse with `FEATURE_CLOSED`; the community photo picker is not drawn while upload is closed, while existing-photo read/delete remain available for supervision. Re-verified 2027-01-01 on `d2307d8e`: targeted surface/dealer/cars gate tests 34/34 (finance never opens by variable, registration hard-closed in production, garage/account/community-viewer proxies refuse before the API call, flagged pages render per request). Storage-lock change re-verified locally: web surface tests 16/16 and full web `test:unit` 391/391 (371+20); API surface/community unit tests 20/20, including upload refusing before any storage write and production staying closed with the variable open; API+web typecheck pass. The contract suite now also asserts the closed 403 before explicitly opening upload for its non-production run, then serves/deletes the photo after restoring the closed state (CI/PostgreSQL proof still gate 1).                         | None. Opening any of them is a separate deliberate decision with the merge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## Audit update — 2027-01-01, head `c043d95e`

- **Gate 1:** local predictors found and fixed two deterministic reds that
  the exact-head CI run had not yet judged. The parts review unit spec had
  not been updated for the external-photo query added with the parts-storage
  decision, so approval crashed on a fake row without `url`; the spec now
  supplies the photo rows, asserts the query/audit fields, and covers refusal
  of unverified external links before publishing (targeted Jest: 26/26).
  `/ar/studio` Lighthouse CLS was still 0.112 in 5/5 local readings after
  the reserved-height fix; the studio route now preloads Barlow Condensed
  and, for Arabic, Noto Kufi Arabic (the car-page pattern), and the same
  five-reading local measurement reads CLS 0.000 in 5/5. Local performance
  and TBT on this shared VM are not claimed as CI evidence. Dataset steps,
  PGlite migration chain to 0067, web build, bundle budget (55/55), axe
  (28 checks, 0 violations) and Chromium e2e predictors passed locally;
  API coverage percentage, WebKit e2e and real-runner Lighthouse remain
  unproven until a green exact-head CI run is read. No threshold was
  weakened.
- **Gates 2/3/4/6:** the repository contains no deploy workflow and no
  `vercel.json`, so production-branch/auto-publish behaviour is dashboard
  state the repo cannot prove; merging before reading it risks deploying
  code that reads schema 0055–0067 before those migrations exist. The
  migration chain and files-only planner are prepared, but the production
  applied list (not only the newest name), 0061 dry-run counts, and a
  production backup restored into a separate scratch PostgreSQL 16 are
  still owner read-only facts. Extending `production-migrate.yml` for
  0055–0067 one-per-dispatch is safe only as inert preparation on this
  branch: dispatch requires the workflow on the default branch, so landing
  it is a reviewer-approved workflow-file-only change, never a merge of
  this feature branch, and only after gate-2 facts are known.
- **Gates 8/10:** a free local pass is feasible with the existing PGlite
  dev database, seed, synthetic test users, API/web production builds and
  Playwright/Chromium capture at 1440×900 and 390×844, including a
  moderation report → resolve → penalty chain. Seed state is honest but
  sparse (5 cars; parts/workshops empty; dealers intentionally 404 with
  0 approved), so captures must label honest-seed versus supplementary
  synthetic-fixture passes and never present fixture counts as live data.
  Local evidence de-risks both gates; closing them without the preview
  pass named above remains a reviewer decision.

- **Storage-lock spellings, restore and 595 export (after `ba38768c`):**
  uploaded-photo recognition is now canonical across API-relative, web-proxy,
  `/api/v1`, absolute-URL, query and percent-encoded spellings. Community and
  part creation refuse another owner's uploaded photo; part approval refuses
  an uploaded photo while upload is closed and no longer misclassifies those
  spellings as external. The part-photo web proxy returns binary photos and
  only explicit route shapes. Backup restore verifies dump size/sha256 before
  replay, `--force` uses `--clean --if-exists`, failed scratch restores are
  kept for inspection, and `--no-verify` no longer claims a manifest match.
  The documented rollback count is positional for node-pg-migrate 8. The 595
  export can hard-fail expected model/brand/configuration counts and duplicate
  brand/model slugs, records brands-with-models and migration head, and writes
  atomically at mode 0600. Exact-head CI remains gate 1 and is not claimed
  green from local tests.

- **Gate 9/7/12 qualifications:** “not linked” does not make a GLB unpublished:
  files under `apps/web/public/models/` are directly addressable, including
  the Mazda/test models, and the licence register records generic/test models
  as spike-only/not production-approved; stage 1 therefore needs a reviewer
  decision to remove/build-exclude unapproved GLBs or explicitly accept the
  generic set, rather than treating “generic only” as already safe. Admin
  vehicle-media upload is another local-disk writer outside the community/part
  storage locks and needs its own recorded decision before production use.
  “Hard-closed in production” means a production deployment as detected by the
  flag logic; a deliberately declared preview/private phase is reviewable by
  design, so preview origins and variables must be controlled accordingly.

- **Gate-hardening batch (after `272f46ab`):** three read-only audits found
  gates that existed on paper but were not wired or not enforced, now fixed
  on this branch: `OPENAPI_DOCS=off` actually unmounts Swagger in production
  and a configured `METRICS_SCRAPE_TOKEN` is actually required (constant-time
  bearer check); admin vehicle-media upload joins the production storage
  lock (`VISION_ADMIN_MEDIA_UPLOAD`, branch-review only; licence read/revoke
  stay open); external photo links must be public http(s) hosts (no
  private/loopback/credentialed URLs) in community and parts; the
  admin/studio/builds web proxies refuse traversal segments instead of
  joining them verbatim; `test:wave-zero` runs in CI; the bundle gate
  measures MB routes and fails stale baselines/exceptions; invalid
  generation rows fail `validate:generations`; the 3D catalogue gate refuses
  a threshold below the policy floor; the 595 export
  refuses unknown options instead of silently dropping a hard check;
  `verify:backup --latest DIR` works as documented and no longer compares
  against an ambient `DATABASE_URL`; and the preview-migration OIDC guard
  accepts this branch exactly (no suffix lookalikes). Still open by
  decision, not by oversight: unapproved GLBs under `public/models/` are
  directly addressable and need the reviewer's remove/exclude/accept
  decision (gate 9), and exact-head CI remains gate 1.

- **Gate-hardening batch (after `b6d60255`):** unknown deployment
  declarations now fail closed in API and web surface flags; Swagger stays
  off on declared preview/private deployments unless `OPENAPI_DOCS=public`;
  external-photo IP literals are parsed numerically, including mapped and
  compatible IPv6 spellings URL normalisation produces; an uploaded photo
  cannot cross between community and parts to bypass the other storage lock
  or ownership check, at creation or offer approval; dealer identity/contact
  edits return an approved dealer to pending, and availability confirmation
  requires an approved dealer outside suspension/ban; local-disk storage
  refuses sibling-prefix and symlink escapes and writes atomically; uploaded
  photos are served `private, no-store` with `nosniff` and a sandbox CSP;
  admin server actions allowlist locale/table/UUID targets; web responses
  deny framing and sniffing; Data CI also runs on `main`; the local quality
  gate includes `test:wave-zero` in CI order; and the 595 export includes
  active aliases only, distinct sorted model years per model (through the baseline generation chain or the 0053 direct production-year link), and an explicit aliases absent/present report so a pre-0064 export is never read as zero aliases. Exact-head CI, publishing settings, production facts,
  migrations, GLB disposition, visual/moderation preview, and reviewer
  merge/publish decision remain open as listed below.

- **Gate-hardening batch (after `32755d17`):** the preview-migration guard
  refuses connection-string query parameters that could override the
  allowlisted host; the 595 export requires all three expected counts and a
  non-secret source label, rejects duplicate/missing/positional arguments,
  and records source/environment/commit plus the full applied-migration list;
  CI now runs the candidate-pool/595 contracts, generation validation, and
  the OpenAPI breaking-change check (mirrored in the local gate); non-public
  community posts are no longer interactable by UUID (the owner can still
  read comments and delete); public part suggestions come only from live
  offers by approved dealers and offer detail no longer returns review/spam
  internals; logout deletes both session cookies at their real paths.
  Exact-head CI is still not claimed green from local runs.

- **Gate-hardening batch (after `b67f5796`):** a Vercel preview deployment
  now refuses every phase except `GAP_PHASE=preview`, so private/public
  labels cannot make it read production database/session variables; the
  OpenAPI breaking check requires an explicit base commit (CI supplies the
  PR/push base), fails closed on an invalid ref or malformed contract, and
  detects response-enum changes and newly required parameters, allowing a
  break only on a major version increase; the 595 export reads one
  repeatable-read snapshot from schema-qualified public tables, joins aliases
  through the model's current brand, and refuses orphan aliases; the local
  gate rejects positional/empty arguments instead of running everything;
  car JSON-LD escapes script-breaking characters; photo deletion detaches
  the `/api/v1` spelling as well. Exact-head CI is still not claimed green
  from local runs.

- **Gate-hardening batch (after `82c92946`):** `Ram Trucks` folds to Ram
  in every identity gate, so the held Ram Van cannot escape under that
  spelling; the candidate pool itself now refuses the pending ten in every
  identity spelling (brand+name, full name, slug, aliases), so a held model
  can neither be selected nor counted toward covering the 1405 need;
  manufacturer batches refuse trailing power qualifiers (`200 hp or more`)
  and state nothing for cylinder/fuel alternatives (`four or six
cylinder`, `hybrid or petrol`); the 595 export refuses impossible
  visibility splits (rejected/deprecated above the model's configurations,
  non-boolean active flags). Approved-design polish: studio design survives
  the 3D viewer round trip, cancelling a system share no longer forces a
  clipboard copy (studio and community), the compare board writes the same
  session tray the catalogue/garage read, the dealer brand radio can be
  cleared, community sign-in keeps its return destination, and error state
  blocks announce as alerts. Exact-head CI is still not claimed green from
  local runs.

## Fastest safe staged order

1. **CI verdict on the exact head** (gate 1). Fix reds on the branch only.
2. **Read the publishing settings** (gate 2) so merge behaviour is known
   before anyone merges: production branch in Vercel, API deploy source.
3. **Production facts, read-only** (gates 3, 4, 6): applied migration
   level, 0061 dry-run counts, backup taken and restore proven on scratch.
4. **Migrations one per dispatch** with verify stages, in number order,
   only after step 3. No web publish before the schema the new code reads
   exists in production.
5. **Storage** (gate 7): stage 1 publishes with community photo upload
   hard-closed in production; durable-store proof (free, with supervision,
   deletion and backup) is required only to open it later, and parts-photo
   upload likewise; external part-photo links are verified at approval.
6. **GLB disposition** (gate 9): remove/build-exclude unapproved public
   GLBs or record explicit reviewer acceptance. **Visual pass** (gate 10)
   and moderation pass (gate 8) on the preview deployment of the exact head.
   Backup operations proof: the daily timer, off-host copy and missing-backup
   alert named in `docs/ops/backup-policy.md` are running, or the reviewer
   explicitly accepts stage 1 without them.
7. **Reviewer decision**: merge and publish stage 1 (approved design,
   catalogue, comparison, parts/dealers, workshops, community base;
   account/garage/community-viewer/community-photo-upload/registration/
   finance stay closed),
   after notifying the reviewer. The 2000-model goal, matching, the 595
   export and GLB linking continue after stage 1 and do not block it.

## What remains exactly, before merge/publish

- Green CI on the exact head that will merge (gate 1).
- Vercel production-branch + API deploy source read and reported (gate 2).
- Production applied migration level reported; backup + restore proof;
  0061 dry-run counts (gates 3, 4, 6).
- Migrations 0055–0069 applied one per dispatch with verifies, or an
  explicit reviewer decision to publish a stage that does not need them.
- No pre-publish storage decision remains (gate 7): community and part
  photo uploads stay hard-closed in production and external part-photo
  links are verified at approval; opening upload later needs the durable
  proof named in gate 7.
- Reviewer GLB disposition for unapproved files under `public/models/`
  (gate 9): remove/build-exclude or explicit acceptance.
- Current-head visual pass and moderation pass (report -> resolve ->
  penalty) accepted by the reviewer (gates 10 and 8).
- Daily backup timer, off-host copy and missing-backup alert proven
  running, or explicit reviewer acceptance without them.
- Reviewer merge/publish approval, with notification before either.

## 2027-01-01 — approved missing designs and gate hardening

Abdo approved all 16 missing VISION designs («كله معتمد»). Audit: 3 implemented, 8 partial, 5 absent as surface/feature. Priority remains publish gates first: visual verification for tablet catalog/part offer/dealer/studio chooser, maintenance/error states, search autocomplete, workshop detail with honest fields, dealer dashboard/sell flow; closed-surface community/garage/moderation next; notifications/account recovery/interior after backend/GLB decisions. No merge or publish before reviewer approval and notification.

This batch also closes trailing-slash uploaded-photo classification, detaches all stored photo URL spellings on delete, displays uploaded photos through the proxy on part-offer and moderation pages, makes unmapped/partial/dirty local-gate runs non-ok with certificate metadata, ignores full backups/internal exports, and records unknown-year configurations plus duplicate-alias validation in the 595 export.

Next batch: web phase gate now refuses any non-preview GAP_PHASE on a
Vercel preview deployment (mirror of the API rule), so preview cannot skip
single-origin/no-registration/noindex restrictions via GAP_PHASE=private.
Approved design 12 maintenance page exists at /[locale]/maintenance
(noindex, unlinked; no automatic redirect — that stays an operational
reviewer decision). OpenAPI breaking detector now sees response
required-loss, oneOf/anyOf/allOf/not changes, path-item and $ref
parameters/bodies/responses, document-level security, format/constraint
and additionalProperties changes, and fails closed past its nesting limit;
the local gate compares against the merge-base with main instead of HEAD,
which exposed one real break versus main (moderation status enum gained
"held") — API contract version bumped 1.0.0 -> 2.0.0 with openapi.json
regenerated. Generated-file drift checks in CI and the local gate are
untracked-aware, gate drift tests read .yaml workflows and require
manual-excluded workflows to stay dispatch-only, and the 595 export now
refuses destinations outside gitignored data/internal/, non-name metadata,
alias brand mismatches and invalid model years, with pg_catalog first in
search_path.

Next batch (after `e9f20a89`): the `/cars/*` picture gate now requires every
`vehicle_images` row to be `published` **and** `displayed` — a published
`not_displayed` row (the column default) is refused at its direct URL like a
withheld one. The 595 export destination is exactly `data/internal/<file>.json`
relative to the repository root: prefixed paths into `apps/web/public/`,
absolute paths, and symlinked parents are refused, and a failed write leaves
no partial export. A Vercel production deployment must state
`GAP_PHASE=public` in both the web phase gate and the API mirror; private or
preview labelling no longer serves the public site. The performance-budget
gate refuses a partial measurement unless `--allow-partial` is explicit (CI
passes it, naming the bundle and Lighthouse jobs as the measurers of the
other surfaces), and the OpenAPI breaking check falls back to the merge-base
with main (then the parent commit) on workflow_dispatch/first push instead
of failing deterministically or comparing the contract with itself; the
local gate refuses a base that resolves to HEAD. Approved design 06 landed:
workshop detail pages at `/[locale]/workshops/[id]` from the 158 collected
official-locator rows (stable slugs, stated services/hours/phone/address/
source/verified-at, maps link only with coordinates, related workshops; no
rating/photo/booking invented), linked from the directory cards. Approved
design 01 tablet zone fixed: at 901–1024px the catalogue rail stays beside
the results instead of stacking below them. Remaining design priority:
parts visual batch (05/07/03/04), search autocomplete (11), compare tray
(10a), moderation detail (16), studio chooser dark theme (14), community
post detail (08); notifications (02), account recovery (13), favorites API
(10b) and studio interior (15) still need backend/GLB decisions. Exact-head
CI, publishing settings, production facts, migrations, GLB disposition,
visual/moderation preview, the actual 595 export, and the reviewer
merge/publish decision remain open as listed above.

Next batch (after `f4760c76`): reviewer compatibility decision implemented —
unreviewed fitments («غير مراجع», `dealer_claim`) no longer satisfy or veto
the buyer car filter, are not shown as confirmed compatibility on the public
offer page (counted and labelled unreviewed instead), and approving an offer
no longer upgrades every fitment on the shared definition: only fitments with
a documented `source_note` are raised, the rest stay explicitly unreviewed,
with counts in the audit row. Draft completeness is rechecked from stored
data at submit and at approval, self-review of dealer/offer is refused, a
published offer's mandatory photos cannot be deleted by its owner, external
community images are held for moderation, public community reads no longer
carry `user_id`, `VERCEL_ENV=development` no longer unlocks surfaces or
registration in a production runtime, the OpenAPI breaking gate compares
every media type plus request-enum narrowing and security-requirement swaps,
the 595 export validation recomputes counts from rows and refuses duplicate
model ids, parts re-import refuses to edit published/verified products,
trim-specific compatibility claims are refused instead of widened to the
generation and generation resolution never guesses the newest, and both
parts CLIs exit non-zero on refused/unresolved rows. Approved-design batch:
moderation reports show loading instead of false-empty (16), maintenance
page gains retry/contact actions without a duplicated title (12), dealer
«عروضي» shows Arabic status labels and a summary line (03), offer detail
shows quantity/delivery note and the unreviewed-fitment note (05). Exact-head
CI, publishing settings, production facts, migrations, GLB disposition,
visual/moderation preview, the actual 595 export, and the reviewer
merge/publish decision remain open as listed above.

Next batch (after `bb14946a`): unreviewed compatibility stays unreviewed on
every surface — free-text `other_fitments` is labelled «غير مراجع — ادعاء
تاجر» on the public offer page and triggers the unreviewed note, search
results carry `unreviewed_fitment_count` beside the strongest-reviewed trust
badge so the badge never implies every claim is confirmed, fitment dedupe
keys on generation/mounting/reference/trust so a distinct claim is not
silently dropped and a reference row cannot block a dealer claim, and a
blank-named fitment no longer satisfies the one-fitment submission gate
(DTO trim/min-length, domain check, stored-row count). Upload surfaces
refuse before Multer buffers the body (surface guard ahead of the
interceptor on community/part/admin-media uploads), and the web proxy no
longer stamps `Content-Type: application/json` on FormData, which broke
proxied uploads even while a surface was open for branch review. The 595
export refuses backslash `--out` paths that would land a trackable
literal-named file in the repo root, Data CI re-runs when its own workflow
file changes, the maintenance retry goes home instead of looping to itself
(design 12), and moderation loading failures surface with a retry instead
of a permanent skeleton (design 16). Exact-head CI, publishing settings,
production facts, migrations, GLB disposition, visual/moderation preview,
the actual 595 export, and the reviewer merge/publish decision remain open
as listed above.

Next batch (after `ede298bf`): approval no longer raises compatibility by
source-note presence alone. The reviewer selects exact documented
`dealer_claim` fitment IDs to raise to reviewed, and a separately selected
subset for OEM (still requiring the OEM number check); unselected claims
stay «غير مراجع», are counted beside trust badges, and never satisfy or veto
buyer car filters. Search trust is scoped to the searched car when car
filters are present, and a generation-only fitment without explicit years
cannot prove a model-year filter. Confirming «لسه متوفرة» rechecks stored
completeness and sends an incomplete published offer back to review instead
of extending it. Self-moderation is refused for own posts/comments, own
penalty revocation, and reports on own content/offers; community self-report
and duplicate open reports are refused, with migration `0068` adding the
partial unique index (existing duplicates, if any, need moderator resolution
before apply). Approved-design priority batch styles dealer/part-offer/my-
offers/sell surfaces, resolves guided-field labels, states when no reviewed
fitment exists, adds status filtering/public links to «عروضي», enforces used
defect-photo requirements in the sell form, adds native search suggestions
from loaded facets/part synonyms, and keeps community comment drafts per
post. Production surfaces remain hard-closed; exact-head CI, publishing
settings, production facts, migrations, GLB disposition, visual/moderation
preview, the actual 595 export, and reviewer merge/publish approval remain
open. No batch 184, no pending-ten import, no merge/publish.

Follow-up hardening after `a3a9be16`: uploaded part/community photos are
canonicalised at storage and matched by canonical ref on delete, so an
absolute/query/encoded spelling cannot strip a mandatory published photo or
leave a community image dangling; photo GET serves publicly only while a
live published reference exists (owner/admin-moderator keep preview access).
Admin media upload writes files before commit and deletes written files on
failure, so no committed row points at a missing file. External-photo IPv6
checks now cover IPv4-translated, local-use NAT64 and site-local ranges.
Model-year compatibility claims are refused instead of widening to a whole
generation. The OpenAPI breaking gate compares effective/inherited security,
optional-auth removal, schemas added where none existed, and
additionalProperties schemas. Preview migration allowlist entries are now
`host:port/database` identities; bare hosts refuse. Exact-head CI and the
production/reviewer gates above remain open; no merge/publish.

Next batch (after `a7428281`): web `build`/`start` run the phase gate (and
service-worker build) explicitly instead of relying on pnpm pre/post scripts,
which pnpm 10 skips by default. The local gate refuses duplicate flags and
certifies only the head/dirty state captured before it ran. The 595 export
requires `--environment` and a full deployed commit SHA, exports
`normalizedName`, and refuses normalized-alias collisions (including with a
model name/slug in the same brand). Fitment source evidence is now writable
end-to-end (sell form -> DTO -> stored `source_note`, updating an existing
unreviewed claim without duplicating a reviewed one); documented exclusions
can be raised to reviewed (never OEM), unreviewed counts include exclusions,
the admin trust filter matches any fitment at that trust so mixed offers stay
visible, and the admin detail shows alternate numbers, description, notes,
other fitments (labelled unreviewed) and guided fields before approval.
Approved design 03 landed as its own dealer dashboard at
`/[locale]/parts/my-offers`, linked from the account page; the sell page is
creation only. Unreviewed compatibility still never displays as confirmed and
never satisfies/vetoes the buyer car filter. Exact-head CI, publishing
settings, production facts, migrations, GLB disposition, visual/moderation
preview, the actual 595 export, and reviewer merge/publish approval remain
open. No batch 184, no pending-ten import, no merge/publish.

Next batch (after `55a263ee`): the admin parts review no longer wipes the
reviewer's fitment selection when opening approve for the same offer (the
selection is bound to its offer and only sent for that offer), so documented
unreviewed claims can actually be raised to reviewed/OEM from the UI; a
dealer submission can no longer overwrite an existing fitment `source_note`
(fill-only, so review evidence cannot be replaced by another dealer); the
admin trust filter compares the same strongest-non-exclusion rank it
displays, and the public offer detail counts unreviewed exclusions like
every other surface, so unreviewed compatibility is always labelled and
never passes as confirmed. The 595 export refuses production years whose
`model_id` disagrees with their generation instead of misattributing
years/configurations while totals match. Readiness compares applied
migration names with the shipped set (not just the count) and returns 503
on mismatch. Preview database identity keeps database-name case, Data CI
re-runs on seed/package/lockfile changes, and the manual-workflow gate
rejects further automatic triggers. Approved design 03 gains dealer stat
cards (including sold and expiring-within-a-week), search, sorting, a
completeness bar and days-left from existing my-offers data; design 12
loses its duplicate home button. Exact-head CI, publishing settings,
production facts, migrations, GLB disposition, visual/moderation preview,
the actual 595 export, and reviewer merge/publish approval remain open.
No batch 184, no pending-ten import, no merge/publish.

Next batch (after `d25918e6`): the CI database job now runs every
`packages/db/tests` suite (TypeScript and `.mjs`) plus the backup unit suite,
mirrored in the local gate and pinned by `gate.test.mjs`, so the 0061
reference-only marking of the 9,521 transferred fitment claims and the
0063-0067 migration behaviour are actual publish gates instead of suites
nobody ran. The five web proxies that attached the preview OIDC token by
hand (login, logout, register, contact, newsletter) now go through
`authorizedApiFetch`, so a preview redirect cannot carry the token or the
credentials to another host. The OpenAPI breaking gate compares security
scheme definitions and parameter serialization/content. A scratch backup
restore strips libpq query overrides (`dbname`, `host`, ...) that could
redirect it into a real database. The external-photo gate reads the RFC
8215 local-use NAT64 embedding at its real bit positions. Community
moderation re-runs the photo gates on first publication (held -> published),
and parts approval revalidates stored external photo URLs as public, so
neither legacy rows nor the reviewer checkbox bypass the public-host check.
The 595 export refuses normalized Arabic alias collisions. The catalogue
category label reads «بوجيهات». Unreviewed compatibility still never
displays as confirmed and never satisfies/vetoes the buyer car filter.
Exact-head CI, publishing settings, production facts, migrations, GLB
disposition, visual/moderation preview, the actual 595 export, and reviewer
merge/publish approval remain open. No batch 184, no pending-ten import, no
merge/publish.

Next batch (after `cb0dbfeb`): compatibility records can no longer be
bulk-approved, and their individual review label carries scope, source and
reference-only state, so transferred unreviewed claims cannot pass the
general admin gate unseen. Dealer-submitted fitments earn no completeness
or ranking points (photo evidence carries that weight instead); dealer
description/notes are labelled unreviewed dealer claims; sibling offers
show trust plus unreviewed count; «بوجيهات <number>» searches the number
columns (including Arabic-digit alternate numbers) instead of excluding the
exact part as free text; and the sell form blocks review submission without
the directed full/label/mounting photos (plus defect for used). Migration
readiness compares shipped names even when MIGRATIONS_EXPECTED is set and
fails closed when the shipped set is unreadable; public-phase `/metrics`
fails closed without a scrape token. Backup retention counts only
manifest-verified dumps (partial dumps cannot displace documented backups),
dry-run works before the output directory exists, libpq credentials travel
in the child environment rather than argv, and restore replay is a single
transaction. The 595 export validator refuses null-alias documents with
attached aliases, false status/body distributions, unknown-year counts above
the model's configurations, normalized model-identity collisions, and
alias presence/status disagreement. Exact-head CI, publishing settings,
production facts, migrations, GLB disposition, visual/moderation preview,
the actual 595 export, and reviewer merge/publish approval remain open.
No batch 184, no pending-ten import, no merge/publish.

Next batch (after `8da5860b`): exact part-number search now reads the number
as buyers write it — separators, a maker or market word beside it
(«NGK ILZKR7B-11», «بوجيهات ILZKR7B-11», «تيل فرامل ATE 12345», Arabic digits)
— instead of gluing the whole query into one candidate that never matched;
ranking stays exact number > trust > completeness > proximity > freshness >
price, with a stable id tiebreaker. Mounting position is enforced at
submission and again on stored data for types that filter by it, reversed
fitment years and zero prices are refused, currency is EGP-only so price
ranking never compares unlike amounts, and completeness is scored from the
stored definition a buyer sees when a fingerprint already exists. A reviewed
exclusion with no mounting position vetoes a mounting-filtered search, and
the admin fitment list shows generation scope before trust is raised.
Unreviewed compatibility still never displays as confirmed and never
satisfies the buyer car filter. Backup dump and manifest digests now share
one exported REPEATABLE READ snapshot, so a same-row-count update mid-dump
cannot produce a manifest describing the live database instead of the dump;
retention counts only size-and-sha256-verified manifests, and the backup
integration fixtures match that policy. The 595 export validator refuses
missing provenance, fabricated/inconsistent migration lists, aliases without
0064, and alias identity collisions across the Latin/Arabic fields; the read
refuses production-year rows with no model_id instead of silently dropping
their years. Approved-design audit (16 designs): suggestions show market
names only («بوجيهات»/«تيل فرامل», synonyms search-only), EGP displays as
«جنيه» in Arabic, the dealer dashboard duplicate heading is gone, a failed
moderation-report load shows an error with retry instead of an empty queue,
and offline retry reloads the wanted page. Still absent and not claimed:
notifications centre (02), account recovery (13), favourites/compare tray
(10), and a community post detail route (08) — each needs its API/data
behind it before its surface. Exact-head CI, publishing settings, production
facts, migrations, GLB disposition, visual/moderation preview, the actual
595 export, and reviewer merge/publish approval remain open. No batch 184,
no pending-ten import, no merge/publish.

Next batch (after `a70d70d0`): the manufacturer-batch importer's loopback
gate can no longer be bypassed with libpq override parameters
(`?host=prod` on a localhost URL now refuses before any write, verified by
running it), unknown flags refuse instead of silently turning a convert
run into a database write, and a non-`.json` batch name cannot overwrite
itself with the converted file. The catalogue importer imports only rows
explicitly marked `catalogue_eligible: true` — a missing/null/string flag
no longer imports a draft. Moderation first-publication photo gates now
also cover held -> hidden -> published for a post with no recorded
publication, and the moderation queue can filter the held state. A
suspended dealer cannot create offers (creation touches the shared
definition before review). Reviewer-rejected/deprecated vehicles and
parts leave the public catalogue instead of passing without a warning;
unverified rows stay listed and labelled. Scratch/test database URLs
strip libpq override parameters like the backup path already did. The
595 export validator refuses aliases with absent migration provenance
(the null case no longer bypasses the 0064 gate), an aliasesReport that
contradicts the document, and a future exportedAt. Unreviewed
compatibility still never displays as confirmed and never satisfies the
buyer car filter. Exact-head CI, publishing settings, production facts,
migrations 0055-0068, GLB disposition, visual/moderation preview, the
actual 595 export, absent designs 02/08/10/13, and reviewer
merge/publish approval remain open. No batch 184, no pending-ten import,
no merge/publish.

Next batch (after `bfdc2d84`): guided part fields are whitelisted to the
declared keys of the part type before any dealer/definition write, so an
invented key cannot present an unreviewed compatibility claim as a buyer
fact; unknown stored keys are not displayed raw, and a zero-quantity offer
cannot enter review, be approved, or confirm availability. Migration
`0069` closes the search side of the publish gate: `search_catalog`
excludes rejected/deprecated configurations and published products in
every branch, while unverified rows stay searchable and labelled. The
candidate-pool duplicate check keys on normalized brand+name (id checked
separately), so opaque ids cannot inflate the pool or suppress a needed
batch, and same-name models under different brands stay distinct.
Approved design 10 gains its compare tray inside the garage: selection by
configuration id (duplicate garage rows count once), capped at four, with
clear/add-car/compare-now actions over the existing compare board; the
favorites/parts tab stays deferred until a real favorites API exists.
Exact-head CI, publishing settings, production facts, migrations
0055-0069, GLB disposition, visual/moderation preview, the actual 595
export, absent designs 02/08/13, and reviewer merge/publish approval
remain open. No batch 184, no pending-ten import, no merge/publish.

Next batch (after `09e40d7f`): dealer profile update is partial — an omitted
field keeps its stored value, so selling a part no longer erases
address/description or bounces an approved dealer to pending for fields the
sell form never sent. An exclusion-only fitment no longer satisfies the
one-fitment submission/approval gate; unreviewed compatibility still never
displays as confirmed and never satisfies the buyer car filter. The public
vehicle-image gate now requires `display_status='displayed'` on both the
vehicle image and its media asset in list/detail level, the image join, and
trim media, so a published licensed but withheld picture leaks no storage
key and raises no content level. Camera presets answer only for a published,
licence-approved 3D model. The catalogue importer refuses
`identity_structure_mismatch` when a known source record returns with a
changed trim/engine-configuration/transmission/drivetrain/body structure
(whole-run rollback), and engine-configuration matching now compares torque.
Still open and documented, not claimed fixed: manufacturer seeding commits
outside the importer transaction, four divergent identity normalizations
with aliases not yet wired into import lookup, stale admin JWT after role
revocation, absent designs 02/08/13, exact-head CI, publishing settings,
production facts, migrations 0055-0069, GLB disposition, visual/moderation
preview, the actual 595 export, and reviewer merge/publish approval. No
batch 184, no pending-ten import, no merge/publish.

Next batch (after `94a7eb5b`): access-token roles are no longer trusted as a
snapshot — strict and optional JWT guards reload current roles and require an
active account, so demotion/suspension applies immediately. Generated-image
licence spellings are normalized (`PROJECT-GENERATED`, `project generated`)
before the catalogue/media gates. Generic and bulk admin approval only move
pending rows, so archived/rejected/deprecated rows cannot be resurrected;
legacy hidden community posts get first-publication photo checks even without
`held_at`. Part submit/confirm/sold updates are conditional on the read state,
only an approved dealer can fill an existing fitment source note, and deleting
a mandatory published-offer photo suspends that offer. Workshops/contact
feature flags now close their public API routes, VDV audit/reviewer identity is
admin/moderator-only, and the manufacturers admin section calls
`/admin/manufacturers`. Approved design 04 is now three mounted steps
(information, photos/price, review) with numeric bounds, fitment/photo caps,
draft-minimum validation and no resubmit after success; design 11 hero search
reuses catalogue facets as suggestions with no new request. The 595 validator
refuses absent aliases beside a 0064 migration record; manufacturer import
validates its loopback target before writing the converted file, signed source
URLs and invented power/cc figures are refused, and engine-configuration
reimport treats unstated power/torque as unstated rather than changed.
Unreviewed compatibility still never displays as confirmed and never satisfies
the buyer car filter. Still open: exact-head CI, publishing settings,
production facts, migrations 0055-0069, GLB disposition and direct
`public/` not-displayed files, visual/moderation preview, the actual 595
export, absent designs 02/08/13, fitment staging provenance, and reviewer
merge/publish approval. No batch 184, no pending-ten import, no merge/publish.

Next batch (after `bc177aad`): hidden-surface matching now normalizes case
and dot segments the way Express routing serves them, so
`/API/V1/CONTACT` and `/api/v1/./contact` cannot bypass a closed
contact/workshops surface. First-publication photo gating applies to
hidden posts only when they were actually held (`held_at` set) with no
recorded publication; a post that was public, hidden, and republished is
not misclassified. A pending dealer can no longer plant a documented
`source_note` on a new shared-definition fitment — new rows store it only
for approved dealers, mirroring the existing-row rule; unreviewed
compatibility still never displays as confirmed and never satisfies the
buyer car filter, approval, or ranking. The 595 validator refuses a brand
split by case/form into two literal slugs, while same-model Arabic aliases
in different markets pass. Manufacturer source URLs refuse bare `key`/`sig`
parameters, signed/zero/negated engine figures stay unstated instead of
becoming positive facts, candidate-pool identity folds accents and
full-name vs brand+name spellings, and trim identity trims whitespace and
folds blank to NULL. Approved design 16 community reports now page past
the first 25 and open a report detail view from loaded fields. Still
open: exact-head CI, publishing settings, production facts, migrations
0055-0069, GLB disposition and direct `public/` files, visual/moderation
preview, the actual 595 export, absent designs 02/08/13, login-throttle
account lockout, newsletter ownership proof, and reviewer merge/publish
approval. No batch 184, no pending-ten import, no merge/publish.

Next batch (after `ded6cbc3`): web login/register/logout/refresh proxies now
forward the visitor address like contact, so the API login limit is
per-visitor instead of one shared web-server bucket (10/minute for the whole
site); the rate-limit store-error policy classifies the path Express actually
serves (case/dot-segment normalized, `/auth` as a whole segment), and the
quota edge exclusion covers only the eight read shapes, so deeper 404s under
quota prefixes stay counted. Manufacturer batch import refuses non-postgres
protocols (`socket:`) and `PGOPTIONS`/`PGSERVICE` environment overrides,
removes exactly the model keys it seeded when the catalogue importer refuses,
never writes the converted file or import report through a planted symlink,
refuses a ready record that also appears in a held array, refuses qualified
or contradictory power figures and alternative engine statements instead of
inventing the first figure, and shares one public-https source-URL gate
(signed CloudFront/session/JWT parameters and private hosts refused) across
the batch converter, generation sources, evidence URLs, and catalogue
importer sources. Model lookup and batch seeding now resolve active 0064
aliases, so an alias name cannot seed a second distinct model. Candidate-pool
identity registers aliases/slug/modelId and refuses id-only candidates. The
595 export counts only active trim/configuration lifecycle rows when 0057
columns exist, folds identity harder for collisions (Citroën/Citroen,
Arabic diacritics) while keeping the stored normalized_alias mirror,
validates the aliases report text exactly plus publish_status/alias_type
enums, and refuses to read inside a writable caller transaction. The
catalogue importer validates its frozen counters before connecting, no
longer counts duplicate-structure matches as imported, refuses engine
identity conflicts under one import key, and matches engine configurations
exactly on stated/unstated hp/kW/torque. Approved designs: catalogue search
suggestions from loaded facets (11), a full sell review summary from the
form itself (04), report-detail actions with the linked loaded post (16),
plus RTL/i18n fixes (phone/WhatsApp direction isolation, page-locale dates,
translated photo alt text, no dead account anchors, one-way community
like/save disabled once done, locale-aware studio exit arrow, workshop
service-key fallback). Unreviewed compatibility still never displays as
confirmed and never satisfies the buyer car filter, approval, or ranking.
Still open: exact-head CI, publishing settings, production facts, migrations
0055-0069, GLB disposition and direct `public/` files, visual/moderation
preview, the actual 595 export, absent designs 02/08/13, login-throttle
account lockout, newsletter ownership proof, fitment staging provenance, and
reviewer merge/publish approval. No batch 184, no pending-ten import, no
merge/publish.

Next batch (after `0d458bc0`): the shared part definition can no longer be
poisoned by a blank draft — identity fields trim and refuse blank even for
drafts, optional identity text stores absent instead of empty, and a later
approved dealer's submission fills only blank stored identity fields (never
dealer prose, never overwriting non-blank identity). Rejected/deprecated
engine-configuration and dimensions rows leave list/detail/facets instead of
publishing their figures, and the admin manufacturer switch is real:
inactive brands/manufacturers leave list, detail, facets and, via migration
`0070`, search — production facts must therefore report any inactive
brand/manufacturer rows carrying live cars before apply, because those cars
leave the public catalogue by design. Role replacement is serialized so two
admins cannot demote each other into zero admins; a post owner can withdraw
their own held/hidden post; push endpoints must be https on a public host
before storage and before every send. Identity folds diacritics
(Citroën = Citroen) in batch ids, brand/model slugs and model lookup while
the pre-0051 legacy engine code and import-key stem stay byte-for-byte;
candidate-pool aliases register every name field, and Arabic-Indic digits
and Persian ی/ک fold in pool, export and lookup identity. The catalogue
importer itself now refuses manufacturer-batch / `market: 'missing'` records
outside a loopback URL authority with no libpq override, so the converted
file cannot bypass the wrapper gate into production. The 595 export records
its `countingMode`, refuses one-sided lifecycle drift and migration/schema
disagreement (0053/0057), refuses to settle a caller transaction, requires
plain slugs and non-empty brand identity, and can hard-expect
brands-with-models. Approved design 10 gains the catalogue compare tray:
card toggle, session-only selection across pages/filters, removable chips,
clear, and compare-now at two or more; the favorites half stays undrawn
until a real favorites API exists. Unreviewed compatibility still never
displays as confirmed and never satisfies the buyer car filter, approval, or
ranking. Still open: exact-head CI, publishing settings, production facts
(including inactive brand/manufacturer rows), migrations 0055-0070, GLB
disposition and direct `public/` files, visual/moderation preview, the
actual 595 export, absent designs 02/08/13, login-throttle account lockout,
newsletter ownership proof, fitment staging provenance, and reviewer
merge/publish approval. No batch 184, no pending-ten import, no
merge/publish.

Next batch (after `8c3d8893`): approved design 08 exists — a community
post detail page (`/[locale]/community/[id]`) over a new
`GET /community/posts/:id` read with exactly the feed row shape and
visibility (published public, or the owner's own held/hidden post;
author/viewer columns only while the community-viewer surface is open,
never `user_id`), proxied by explicit shape, comments open, and feed
share links now point at the detail page instead of a `#post-` hash no
page handled, so a post outside the first feed page opens. Vehicle detail
no longer cites rejected/deprecated specification or field-provenance
sources, including rejected parent dimensions/engine rows. The catalogue
importer's loopback gate treats reserved-market spellings (`Missing`,
`missing `) as the declared absence they are. A held manufacturer record
with missing year or trim blocks its ready twin (missing parts are
wildcards). Candidate-pool slug/alias identity is brand-scoped, so
Renault and Dacia Duster stay distinct. The shared source-URL gate parses
IPv6 literals properly (URL.hostname keeps the brackets, so `[::1]`
previously passed): loopback, unspecified, unique-local, link-local,
multicast, documentation, IPv4-mapped and NAT64-embedded private
addresses are refused. Unreviewed compatibility still never displays as
confirmed and never satisfies the buyer car filter, approval, or ranking;
the pre-review shared-definition staging/provenance risk from audit stays
documented for a reviewer decision, not silently redesigned. Still open:
exact-head CI, publishing settings, production facts (including inactive
brand/manufacturer rows), migrations 0055-0070, GLB disposition and
direct `public/` files, visual/moderation preview, the actual 595
export, absent designs 02/13 and the favorites half of 10, login-throttle
account lockout, newsletter ownership proof, fitment staging provenance,
and reviewer merge/publish approval. No batch 184, no pending-ten
import, no merge/publish.

Next batch (after `af155960`): approved design 16 report detail now carries
the reported post body, image and author on the report row itself, so a
moderator never decides blind when the post is outside the loaded queue page.
Catalogue parts routes carry no public cache, so a rejected/deprecated part
disappears on the next request. Availability renewal («لسه متوفرة») re-runs
the stored-photo gate, so local-disk photos cannot stay live forever while
upload is hard-closed, and approval now also requires an uploaded photo to
belong to the seller. A suspended offer resubmitted for review is marked
stricter, and a report-driven suspension records stricter review plus the
resolution comment as the review note. The web mirrors
`FEATURE_WORKSHOPS=false` / `FEATURE_CONTACT=false`: workshops and contact
pages answer 404 and their links leave header, footer, home and maintenance.
Held manufacturer identity folds spaces/hyphens (`500 X` blocks `500X`,
`CRV` blocks `CR-V`); candidate-pool non-array aliases fail closed; the
source-URL gate refuses TEST-NET documentation ranges, local-use NAT64 and
6to4 embedded private addresses, and `private_key` parameters; loopback
import gates accept bracketed `[::1]` and uppercase localhost; same-model
alias fields in the 595 export give one verdict in either order. Unreviewed
compatibility still never displays as confirmed and never satisfies the
buyer car filter, approval, or ranking. Still open: exact-head CI,
publishing settings, production facts (including inactive
brand/manufacturer rows), migrations 0055-0070, GLB disposition and direct
`public/` files, visual/moderation preview, the actual 595 export, absent
designs 02/13 and the favorites half of 10, login-throttle account lockout,
newsletter ownership proof, fitment staging provenance, and reviewer
merge/publish approval. No batch 184, no pending-ten import, no
merge/publish.

Next batch (after `c933c0bf`): the store module mounts only behind
`FEATURE_STORE` (the unconditional import that would have mounted any
future store controller in production is gone); generic admin
display/publish updates map database guard refusals to named errors
instead of a bare 500; `INCOMPLETE_OFFER` field errors reach the client
as `details`; guided-field values must be text (an object no longer
stores as "[object Object]" in the fingerprint), dealer display names
are trimmed and non-empty, and parts search brand/model/city/query are
trimmed. Candidate-pool identity strips a separately carried brand only
at a word boundary, including full-name aliases ("Toyota Corolla" alias
collides with Toyota + Corolla; MG's MG5 stays distinct from a model
named "5"). The 595 export accepts decimal count expectations only
(`0x253`/`5.95e2` refused). Approved designs: share buttons on part
offer (05), workshop detail (06) and dealer page (07) with copy-link
fallback, the dealer's stored `rating_avg` displays when present, and
«عروضي» (03) exports the visible offers as CSV. Unreviewed
compatibility still never displays as confirmed and never satisfies the
buyer car filter, approval, or ranking. Still open: exact-head CI,
publishing settings, production facts (including inactive
brand/manufacturer rows), migrations 0055-0070, GLB disposition and
direct `public/` files, visual/moderation preview, the actual 595
export, absent designs 02/13 and the favorites half of 10, login-throttle
account lockout, newsletter ownership proof, fitment staging provenance,
and reviewer merge/publish approval. No batch 184, no pending-ten
import, no merge/publish.

Next batch (after `84e3c474`): withheld public image groups (section
cards, AI renders and their manifest, world map) now pass a direct-URL
gate like `/cars/*`, so `not_displayed` files are not downloadable at
their own URL; the service worker evicts a cached asset on a decisive
404/410/private/no-store refresh instead of serving it forever (cache
v5). Metrics fail closed without a scrape token in preview as well as
public. Newsletter unsubscribe refuses until a signed-link ownership
proof exists (an email alone let anyone unsubscribe anyone). The
unreviewed-fitment count now includes the `other_fitments` text claim
on every list surface, so a reviewed badge never hides it. Stated
diesel/electric/hydrogen fuel survives manufacturer-batch conversion
(converted files regenerated for fuel only); unknown held containers,
non-text trim/identity fields, future generation retrieval dates, an
end year without a start year, semicolon credential parameters,
non-https or bare internal evidence addresses, an empty applied-
migration list, and non-text export identity fields all fail closed;
the batch importer resolves its converted file absolutely. Approved
designs: dead disabled finance/garage buttons removed (reason text
stays), the unsourced dealer `rating_avg` no longer displays, the
dead favorites counter leaves the garage until a favorites API exists,
and the car page discloses the studio opens a generic body. Unreviewed
compatibility still never displays as confirmed and never satisfies
the buyer car filter, approval, or ranking. Still open: exact-head
CI, publishing settings, production facts, migrations 0055-0070, GLB
disposition, visual/moderation preview, the actual 595 export, absent
designs 02/13 and the favorites half of 10, newsletter ownership
proof, fitment staging provenance, and reviewer merge/publish
approval. No batch 184, no pending-ten import, no merge/publish.

Next batch (after `30747de6`): a seller under an active suspend/ban
penalty no longer keeps previously published offers in buyer search,
suggestions, offer detail, sibling offers, or the public dealer page, and
another offer cannot be approved while that penalty is live. Reviewed
compatibility now proves only the scope it explicitly states: a blank
year/engine/trim reviewed fitment does not satisfy that specific buyer
filter or raise its trust rank, while reviewed exclusions keep their
broader veto. Punctuation-only or overlong part numbers are refused at
draft, submission, and completeness scoring, so they cannot poison the
shared part definition or fingerprint. Approved designs: sell-part (04)
can remove an accidentally added fitment and its review step now shows
the full submitted snapshot, detailed fitments, guided fields, and photo
kinds; the language switch preserves the current page, query, and hash;
cancelling native share no longer forces a clipboard copy; empty brand
badges leave workshop/dealer cards. Candidate-pool and 595-export
identity now fold all Unicode letters/numbers, brandless full names
register token splits instead of a boundary-free concatenation
(Land Rover + Defender stays distinct from Land + Rover Defender),
impossible-dimension documentation must be text, held manufacturer
records block model/trim split spellings and unstated ready trims, the
595 export strips a brand prefix at a word boundary from model/slug/
alias identity, and distribution counters survive `__proto__`/
`constructor` values. Unreviewed compatibility still never displays as
confirmed and never satisfies the buyer car filter, approval, or
ranking. Still open: exact-head CI, publishing settings, production
facts, migrations 0055-0070, GLB disposition, visual/moderation preview,
the actual 595 export, absent designs 02/13 and the favorites half of
10, newsletter ownership proof, fitment staging provenance, and reviewer
merge/publish approval. No batch 184, no pending-ten import, no
merge/publish.

Next batch (after `539fbfed`): a known part-photo URL now follows the
seller-penalty gate, so a suspended/banned dealer's previously published
photo is no longer publicly servable while the offer itself is hidden
(owner/admin preview remains). Metrics fail closed without a scrape token
in every production runtime, including one declared private; `API_PORT`
and `RATE_LIMIT_PER_MINUTE` are validated at boot instead of becoming
`NaN`; community/catalogue/parts offsets and admin/moderation pages are
bounded before PostgreSQL sees them. The web phase gate is shared by the package script, `next.config.ts` on Vercel/public/preview builds, and production server startup, so a direct `next build`/`next start` cannot bypass it. Two-axis mounting types (shock
absorbers, control arms) keep axle and side as separate directed fields,
the fitment stores the composite («أمامي يمين»), buyer mounting filters
match token-exact components, and stored legacy composites read back into
the two axes. Unreviewed dealer description/notes text earns no
completeness or ranking points, so a compatibility claim written there
cannot outrank an equal-trust offer. Approved designs: moderation (16)
gains a report-status filter, report number/copy, resolution
by/at/reason/comment, post and penalize-author links, and open-only
actions; workshop detail (06) preserves multiline hours, links
directions instead of a maps search, and copies the address; the offline
bar (12) retries by reloading the requested page; dealer page (07) and
sibling offers (05) show condition and expiry the API already returned.
Manufacturer batches refuse qualified power symbols (`≥`/`≈`), negated
fuel/hybrid forms and trim-name hybrid claims, ready folded duplicates,
and held year-range/model-trim-split bypasses; engine import identity
folds make/model spelling with legacy-key adoption and trim lookup folds
case. Candidate-pool brandless bare identity collides with the branded
model in either order while Renault/Dacia Duster stay distinct, and the
595 export lists a model year only where a counted (active, when the
lifecycle chain applies) configuration exists. Unreviewed compatibility
still never displays as confirmed and never satisfies the buyer car
filter, approval, or ranking. Still open: exact-head CI, publishing
settings, production facts, migrations 0055-0070, GLB disposition,
visual/moderation preview, the actual 595 export, absent designs 02/13
and the favorites half of 10, newsletter ownership proof, fitment staging
provenance, and reviewer merge/publish approval. No batch 184, no
pending-ten import, no merge/publish.

Next batch (after `ef3138e5`): gated public image groups
(`/images/sections/*`, `/images/vehicles/ai/*`, the world map, including
through `/_next/image`) bypass the service worker like `/cars/`, cache v6,
so a withheld picture cannot answer from the device. A reviewed exclusion
vetoes only the same brand/model as a qualifying positive fitment, so a
Camry/Hyundai exclusion no longer hides a Corolla/Toyota offer in a
partial filter; blank scope on that same car still vetoes. Engine identity
keeps Unicode letters (Arabic makes no longer merge), blank engine names
fall back to trim, legacy fabricated-code adoption covers spelling/case
variants and runs in the same identity pool as keyed rows with the
stated-facts check; slug conflicts verify the returned manufacturer/brand
identity and empty slugs refuse; trim lookup refuses non-text and folded
ambiguity; structural configuration ownership is system+record, not the
record id alone; transmission/drivetrain codes fold case. Held manufacturer
records nested in metadata, stated held years (`MY2022`), and ready
`trim: "missing"` no longer bypass or invent a trim; the 595 validator
refuses one brandSlug carrying two brands and rolls back its own
transaction if the read-only probe fails; candidate-pool legal brand
suffixes («Toyota Motor») do not create a second brand. Approved designs:
offer search pages independently (`offerPage`) with condition/quantity/
delivery/pickup/warranty on cards, part numbers copy, «لا يوجد رقم ظاهر»
shows, WhatsApp carries the part, the workshops map button lists real
directions for visible rows with coordinates, and the dealers dead map
button is gone (no coordinates in its data). Unreviewed compatibility
still never displays as confirmed and never satisfies the buyer car
filter, approval, or ranking. Still open: exact-head CI, publishing
settings, production facts, migrations 0055-0070, GLB disposition,
visual/moderation preview, the actual 595 export, absent designs 02/13
and the favorites half of 10, newsletter ownership proof, fitment staging
provenance, and reviewer merge/publish approval. No batch 184, no
pending-ten import, no merge/publish.

Next batch (after `1c1d858f`): the buyer-search trust badge/rank now applies
the same reviewed-exclusion veto as the qualifying fitment, so an excluded
OEM claim cannot lend its badge to an offer that qualified through another
reviewed fitment in a partial car filter. The service worker bypasses gated
`/cars/` pictures through the image optimizer as well as directly, including
absolute optimizer spellings, cache v7. One part photo repeated under several
directed kinds or URL spellings is one distinct file: it cannot satisfy the
three-photo gate or earn repeated completeness/ranking points, and duplicate
submission is refused. Dealer approval now sees a live suspend/ban penalty in
the admin queue, disables approval in the UI, and the API refuses approval
during the penalty (`DEALER_PENALIZED`) while suspension remains available.
The 595 export validator accepts the real dotted migration name
`0001_baseline_v1.3.1`; candidate-pool, export, manufacturer-batch and engine
identity now agree on corporate suffixes/full names (Toyota Motor Corporation
/ Toyota Motor Corolla, Kia Corporation) and Latin special letters
(Æon/Aeon, Straße/Strasse, Łódź/Lodz), while Renault/Dacia Duster stay
distinct. Legacy engine adoption de-accents make/model only and never squashes
engine punctuation, so Citroën can adopt a Citroen legacy code but `1.6L`
cannot adopt a `16L` row. Manufacturer parsing refuses malformed figures
(`100.5.2 hp`, `1e2 hp`, `1.6.2L`, `4.5-cylinder`), net power above gross, and
litres/cc contradictions outside nominal rounding; source/evidence gates
refuse credential path segments/JWT-shaped segments and bare shorthand or
IPv6 internal addresses. Approved designs: catalogue filters stay beside the
results at the specified 768px tablet width (design 01), and home/search/
catalogue use grouped make/model instant suggestions with keyboard navigation
from already-loaded facets, preserving the GET `q` field, 64-character limit,
`dir=auto`, and a native datalist fallback before hydration (design 11).
Unreviewed compatibility still never displays as confirmed and never satisfies
the buyer car filter, approval, completeness, or ranking. Still open:
exact-head CI, publishing settings and client-IP edge behaviour, production
facts, migrations 0055-0070, GLB disposition, visual/moderation preview, the
actual 595 export, partial designs 09/10/15, absent designs 02/13,
newsletter ownership proof, fitment staging provenance, and reviewer
merge/publish approval. No batch 184, no pending-ten import, no
merge/publish.

Next batch (after `0701c4cc`): the trust badge/rank derivation is one
shared expression, so a reviewed exclusion with overlapping scope vetoes
the positive claim in no-car-filter search, sibling offers, the dealer
page and the admin queue too — not only inside a car filter. Approving a
suspended dealer is refused as an invalid transition instead of silently
lifting the suspension, and reporting an offer now applies the same
seller-penalty gate as every buyer read. Closed workshops/contact
surfaces no longer leak their counts/categories through home, sign-in or
services, and the contact proxy checks its own kill switch. Approved
designs: the garage shows its real favorites count and removable
compare chips with empty slots (10), and dealer-dashboard stat cards
filter the list including expiring-soon (03). Manufacturer batches: a
pure EV is electric and not hybrid, component «electric» states no fuel,
negated electric motors and diesel-electric parse honestly, `Gas I4` /
`V-6` / spelled inline cylinders state their figures, decimal-cc and
cross-unit alternatives state no size, and converted batches were
regenerated. Source gates refuse credential-shaped parameter values and
bare/protocol-relative signed evidence; identity folding agrees on œ
across engine/model lookup; the 595 validator requires its counts; a
candidate alias declaring another brand collides under that brand; an
over-long import source URL refuses instead of truncating provenance.
Unreviewed compatibility still never displays as confirmed and never
satisfies the buyer car filter, approval, completeness, or ranking.
Still open: exact-head CI, publishing settings and client-IP edge
behaviour, production facts, migrations 0055-0070, GLB disposition,
visual/moderation preview, the actual 595 export, partial designs
09/10/15, absent designs 02/13, newsletter ownership proof, fitment
staging provenance, and reviewer merge/publish approval. No batch 184,
no pending-ten import, no merge/publish.

Next batch (after `3ca941ba`): deployment declarations are case-insensitive
in every gate (`VERCEL_ENV=Preview`/`GAP_PHASE=Preview` meet the same preview
isolation surface flags already applied, instead of opening review surfaces
on production variables). Registration and garage doors on static/ISR pages
(layout, car page) now read per-request surface state, so a preview build
cannot bake open doors into production HTML. Fitment claims carry creator
and source-note attribution (migration `0071`): a reviewer who also deals
cannot raise their own claim through another dealer's offer on the shared
definition, and unattributed legacy claims wait for re-declaration.
Dimensions resolution classifies each field once, conflict first (migration
`0072`), so category counts sum to eight. Identity: legal suffixes and
brand prefixes fold in model lookup/seeding/import, candidate-pool
dimension totals are the fixed 0067 eight, alias-brand suffixes collide,
manufacturer placeholder identities refuse, bare two-label signed evidence
refuses, the 595 brand total is recomputed from exported brand slugs, and
drivetrain/market/generation case folds in the importer. Approved designs:
sell-part review shows dealer phone/WhatsApp, no-visible-number and
pickup/delivery (04); offer and my-offers show last availability
confirmation and part identity (05/03); garage cars/builds link to their
car page (10); comment handle and «أنت» both show (08); dealer page shows
the unreviewed count (07); studio cabin is the stage for interior/seats and
the summary counter no longer double-counts (15); recent searches with
clear on an empty field (11). Unreviewed compatibility still never displays
as confirmed and never satisfies the buyer car filter, approval,
completeness, or ranking. Still open: exact-head CI, publishing settings
and client-IP edge behaviour, production facts, migrations 0055-0072, GLB
disposition, visual/moderation preview, the actual 595 export, partial
designs 09/10/15, absent designs 02/13, newsletter ownership proof, and
reviewer merge/publish approval. No batch 184, no pending-ten import, no
merge/publish.

Next batch (after `ec0021a0`): trust derivation now has an explicit
`none` state — an offer whose only reviewed claim is vetoed by a reviewed
exclusion, with no dealer claim, no longer wears the «غير مراجع — ادعاء
تاجر» badge, and the admin dealer_claim filter requires an actual claim.
The mounting veto uses token containment, matching the buyer filter, so a
front-left claim is not vetoed by a front-right exclusion. Guided mounting
values state only their axle/side components (a compatibility claim
smuggled into a mounting field refuses), and guided fields on the offer
page are labelled dealer claim like description/notes. Migration `0073`
closes the database approval door: `fn_approve_verified` approves pending
rows only (`unverified`/`in_review`) with a non-empty reason, so
rejected/deprecated rows cannot be resurrected to verified. Admin fitment
raise checkboxes disable for unattributed claims. Source gates refuse
private IPv6 compatible/translated/site-local/discard forms and bare
signed evidence after any prefix; manufacturer conversion scans every
converted field for non-public URLs and refuses placeholder identities
(`---`, `TBD`), trim placeholders fold to missing; the importer treats
placeholder markets as declared absence under the loopback gate and
refuses empty markets; the 595 validator requires years/configuration
counts to agree. Workshop/contact kill switches read per request and
services/maintenance are dynamic. Approved designs: catalogue cards show
trim/fuel/transmission from the record and a 3D Studio entry (01),
my-offers stats include expired/suspended and search covers city/condition
(03), workshop related cards show services/hours/phone when stated (06),
dealer offer images carry the market name as alt (07), offline page links
home/cars in both languages with one h1 (12). Unreviewed compatibility
still never displays as confirmed and never satisfies the buyer car
filter, approval, completeness, or ranking. Still open: exact-head CI,
publishing settings and client-IP edge behaviour, production facts,
migrations 0055-0073, GLB disposition, visual/moderation preview, the
actual 595 export, partial designs 09/10/15, absent designs 02/13,
newsletter ownership proof, and reviewer merge/publish approval. No batch
184, no pending-ten import, no merge/publish.

Next batch (after `71a41488`): an unreviewed dealer claim keeps its explicit
«غير مراجع — ادعاء تاجر» badge/filter rank but maps to zero in buyer search
and sibling-offer ordering, so it cannot outrank an offer with no qualifying
claim merely for existing; it still never displays as confirmed and never
satisfies the car filter, approval, or completeness. Cross-kind uploaded
photos (community photo on a part offer, part photo on a community post)
refuse at write time instead of being accepted then 404ing at the serving
gate, deleting an offer photo recomputes completeness in the same
transaction, an archived 3D model is terminal from every target state, and
admin fitment selection no longer carries across offers. Source gates refuse
nested redirect URLs, fragment credential paths, signing/encryption/
passphrase parameters, bare userinfo/encoded/zone-id/numeric-IP/single-label
internal evidence, while measured decimals («10.1 sec», ratio «10.5:1») are
not shorthand addresses; the importer scans every stored text field, refuses
non-object sources/evidence, placeholder-market spellings and `servicefile`
overrides before connecting, and engine re-import folds name/layout case and
whitespace. Manufacturer identity folds Arabic-Indic digits, placeholder
phrases and contradictory held states refuse, and the 595 validator refuses
an empty duplicate brand identity, placeholder brand/model/alias and a
non-UUID modelId. Approved designs: garage compare tray clears the mobile
bottom nav and explains the disabled compare at one car (10), community
load-more stays reachable when loaded pages filter to zero (08/09), sell-part
errors render beside the actions on every step (04), my-offers CSV is
formula-injection safe, price sort groups by currency and days-left shows
only for published offers (03), instant search matches words in any order
with non-tabbable options (11), maintenance/error states carry an h1 (12),
moderation details name their row and show type/status (16), market prices
use thousands separators with labelled dealer phone/WhatsApp (03/05/07), and
workshop verified dates are locale-formatted (06). Still open: exact-head
CI, publishing settings and client-IP edge behaviour, production facts,
migrations 0055-0073, GLB disposition, visual/moderation preview, the actual
595 export, partial designs 09/10/15, absent designs 02/13, newsletter
ownership proof, fitment staging provenance, and reviewer merge/publish
approval. No batch 184, no pending-ten import, no merge/publish.

Next batch (after `066d7846`): part-definition fingerprints keep number
namespaces apart — an alternate (cross-reference) number equal to another
part's manufacturer number no longer inherits that definition's reviewed
fitments, OEM and manufacturer numbers are distinct identities, and guided
discriminators (mounting side above all) count in numbered identities too,
so front/rear variants sharing a number never merge; existing definitions
keep their stored fingerprints and old offers stay on them. The public offer
page applies the reviewed-exclusion veto to its fitment list like the badge,
filter and ranking already did. Legacy/imported hidden posts with no recorded
publication re-run the first-publication photo gate even when never held.
The ten pending-identity models are now held in code at both importers
(seeding included), not only by instruction; the catalogue importer's
loopback gate recognises batch likeness in notes/missing lists and wider
placeholder-market spellings, its frozen `complete_count` is recomputed, and
placeholder trim/transmission/drivetrain/generation values import as declared
absence, never invented rows; generation retrieval dates cannot postdate the
current year. Manufacturer batches refuse explicit rejection states
(including string "false"), candidate-pool and 595-export identities fold
UUID case and refuse placeholder brand/model in Arabic or English. Approved
designs: catalogue mobile single-column cascade fixed (01), studio viewer
mode hides dead design tools with a way back (14/15), community detail empty
state links back instead of focusing a missing composer, post deletion
confirms, dates follow page language and the draft warns its photo is not
kept (08/09), garage and catalogue share one compare tray (10), sell-part
success links to my-offers and sell-another (04), instant search follows the
URL (11), share/copy fall back to showing the value (05/06/07), offer photos
open full-size (05), my-offers search folds Arabic spelling (03), and the
root error page links home in both languages (12). Still open: exact-head
CI, publishing settings and client-IP edge behaviour, production facts,
migrations 0055-0073, GLB disposition, visual/moderation preview, the actual
595 export, partial designs 09/10/15, absent designs 02/13, newsletter
ownership proof, fitment staging provenance, and reviewer merge/publish
approval. No batch 184, no pending-ten import, no merge/publish.

Next batch (after `c733ad3d`): the buyer car-filter exclusion veto now
compares the exclusion's scope with the positive claim's own scope, exactly
as the trust badge does — a front-only reviewed exclusion vetoes a
front-right claim even in a right-only search, and a generation-only
exclusion vetoes a same-generation claim in a year search; an exclusion for
another engine/trim/generation no longer hides the claim in a brand-only
search. The badge veto in a car-filtered search is scoped to the buyer's
requested scope, so a partial-year exclusion no longer strips the reviewed
badge from a year it does not touch. Unreviewed compatibility still never
displays as confirmed and never passes the car filter, approval, completeness
or ranking. Sibling offers carry their first photo and the dealer page shows
member-since from the stored creation date (no invented rating). The pending
ten also hold when a trim or year is folded into the model field («Optra
LS», «ASX 2024»). Candidate-pool identity registers nameAr, modelSlug, alias
brandSlug and both modelId spellings (disagreement refuses). Ready
manufacturer records are allowlisted to the nine documented fields plus the
known state fields; unknown fields refuse. The 595 export records its
visibility breakdown — models under inactive brands/manufacturers and
rejected/deprecated configurations — recomputed by the validator, so a
total reached only with publicly invisible rows is visible in the document.
Approved designs: offer breadcrumb, photo counter and thumbnail strip, and
sibling-offer photos (05); dealer member-since (07); instant-search spare
parts group from real part types with market synonyms, opening the parts
market (11). Still open: exact-head CI, publishing settings and client-IP
edge behaviour, production facts, migrations 0055-0073, GLB disposition,
visual/moderation preview, the actual 595 export, partial designs 09/10/15,
absent designs 02/13, newsletter ownership proof, fitment staging
provenance, and reviewer merge/publish approval. No batch 184, no
pending-ten import, no merge/publish.

Next batch (after `c6ab3365`): a dealer claim now moves the public trust
badge and unreviewed count only when its author is an approved dealer with a
live published offer on the same definition — a pending dealer's profile or
anyone's draft writing the shared definition no longer flips another
dealer's published offer to «غير مراجع» (the claim stays recorded and
admin-visible; reviewed/OEM unchanged, and unreviewed compatibility still
never displays as confirmed or passes the car filter, approval, completeness
or ranking). The pending ten hold under any suffix («Optra LS» with a
different stated trim, «Optra Magnum», body variant «Optra Sedan») and under
brand aliases (Chevy=Chevrolet, VW=Volkswagen, Mercedes=Mercedes-Benz),
which the candidate pool also folds; Arabic held names («أوبترا» in nameAr)
hold in the pool. Placeholder lists are unified (na/test/tba/unassigned,
Arabic مجهول checked in pool nameAr and export aliases). The source-URL gate
refuses Akamai hdnea/hdacl and imgix-style hex signatures under s/hash/code,
relative nested private/token values, and shorthand/octal evidence hosts.
The catalogue importer's frozen counters are required, not optional.
Approved designs: held comments are not shown as published (08/09), dealer
address/description are enterable in the sell form and shown in its review
summary (04/07), guided fields stay readable when labels fail and dealer
phone/WhatsApp fall back to the profile (05), moderation lists step back
from an emptied later page (16), my-offers search matches words across
fields and the displayed condition label (03), compare options carry trim
(10), fitment years carry the API bounds (04), and empty separators are gone
from offer/dealer lines (05/07). Still open: exact-head CI, publishing
settings and client-IP edge behaviour, production facts, migrations
0055-0073, GLB disposition, visual/moderation preview, the actual 595
export, partial designs 09/10/15, absent designs 02/13, newsletter ownership
proof, fitment staging provenance, and reviewer merge/publish approval. No
batch 184, no pending-ten import, no merge/publish.

Next batch (after `b3cd14a7`): the free-text `other_fitments` claim is now
qualified like every dealer claim — it counts and shows publicly only when
the definition's creator is an approved dealer with a live published offer
on that definition, so a pending dealer's draft text no longer rides onto
another dealer's published offer (admin reads keep the raw text; unreviewed
compatibility still never displays as confirmed or passes the car filter,
approval, completeness or ranking). Approval/rejection/moderation/penalty/
report reasons are trimmed before validation, so a spaces-only reason is
refused instead of writing an empty audit reason. The pending ten also hold
under a glued suffix («OptraLS», «ASX2024», «ContinentalGT») and under
Arabic spelling paired with its brand in every gate (importers and pool; a
Toyota «فان» is not held), brand aliases fold in the 595 export validator,
manufacturer-batch identity and importer brand seeding (Chevy/VW/Mercedes
never split a brand or escape a hold). Approved designs: catalogue card
actions wrap instead of clipping at tablet width (01), my-offers submit
shows the API's missing-fields list instead of a sign-in message (03),
community search folds Arabic and matches the author (08/09), a recent
parts search reopens the parts market instead of submitting as a car query
(11), electrification and body subtype reach the compare board (10), the
studio stage offset applies only while the category panel is open and never
in viewer mode (14/15), workshop dealer services stated in the locator row
(parts/new cars/servicing) are drawn (06), sibling offers link the dealer
page (05), and the moderation detail shows the recorded automated-hold
score/reasons (16). Still open: exact-head CI, publishing settings and
client-IP edge behaviour, production facts, migrations 0055-0073, GLB
disposition, visual/moderation preview, the actual 595 export, partial
designs 09/10/15, absent designs 02/13, newsletter ownership proof, fitment
staging provenance, and reviewer merge/publish approval. No batch 184, no
pending-ten import, no merge/publish.

Next batch (after `8ff6c946`): an unqualified dealer claim no longer
completes another dealer's stored submission/approval gate — the stored
check counts only reviewed/OEM, the seller's own authored or
source-documented claim, or a qualified claim, so a pending dealer's
draft write on the shared definition cannot publish another dealer's
offer with no declared fitment (unreviewed compatibility still never
displays as confirmed or passes the car filter, approval, completeness
or ranking); re-declaring an unqualified unsourced claim adopts its
attribution. Brand-prefix identity is unified in pending-models:
alias (Chevy/VW/Mercedes), Arabic (شيفروليه) and glued
(«ChevroletOptra», «RamVan») brand spellings strip in the pending hold,
candidate pool, 595 export, manufacturer batch and ingestion lookup, an
Arabic brand pairs with a Latin held model, and a brandless held name
(«Optra», «أوبترا», «Van», slug «optra», unbranded alias) is held in the
pool instead of counted toward the need. Approved designs: the studio
stage is no longer crushed by the panel offset on mobile (14/15),
studio option search folds Arabic, the design summary carries one row
per category with edit, and the cabin ambient strip draws the chosen
lighting colour (15); catalogue compare chips carry trim and empty
add-slots, and the garage tray always shows with empty slots and a
one-car message (10); community create-post hides «add photo» once a
photo is chosen, clears alt text on remove/replace/draft-delete, and a
publish retry reuses the uploaded photo URL instead of orphaning a
copy (09). Still open: exact-head CI, publishing settings and
client-IP edge behaviour, production facts, migrations 0055-0073, GLB
disposition, visual/moderation preview, the actual 595 export, partial
designs 09/10/15, absent designs 02/13, newsletter ownership proof,
fitment staging provenance, and reviewer merge/publish approval. No
batch 184, no pending-ten import, no merge/publish.

Next batch (after `228ca4f6`): a draft or in-review write no longer fills
blank identity fields on a definition that already has a live published
offer — an approved dealer's unreviewed OEM/alternate/model number cannot
move another dealer's public identity, exact-number search or ranking
before review (filling still works where nothing is live, so the reviewer
sees it before first publish; unreviewed compatibility still never
displays as confirmed or passes the car filter, approval, completeness or
ranking). Bulk approval trims its reason before validation like single
approval, so a spaces-only reason cannot publish with an empty audit
reason. Approved designs: community feed/photo reads are sequence-guarded
so a slow earlier response cannot overwrite the chosen sort, append its
page to the new list, resurrect a replaced photo or overwrite a newer
draft (08/09); the compare tray re-reads on pageshow/focus and toggles
from the newest stored selection instead of a restored page's stale state
(10); interior/seats/lighting studio options each draw a distinct visual
instead of cycling duplicate colours/intensities, and dragging the custom
colour picker is one undo step (14/15). Still open: exact-head CI,
publishing settings and client-IP edge behaviour, production facts,
migrations 0055-0073, GLB disposition, visual/moderation preview, the
actual 595 export, partial designs 09/10/15, absent designs 02/13,
newsletter ownership proof, fitment staging provenance, and reviewer
merge/publish approval. No batch 184, no pending-ten import, no
merge/publish.

Next batch (after `3e4d7894`): the reviewed-exclusion veto now
normalises stored values everywhere it compares — a blank stored
engine/trim vetoes generally like NULL in the buyer car filter, and
brand/model compare trimmed in the filter, trust badge/ranking and
offer detail, so a legacy exclusion row cannot be stepped around
(unreviewed compatibility still never displays as confirmed or passes
the car filter, approval, completeness or ranking). The bulk-approval
table list no longer offers `compatibility_records`, which the API
always refuses so the 9,521 transferred claims cannot pass unseen.
Identity: a brandless glued brand+held name («ChevroletOptra»,
«RamVan») is held in the candidate pool; a glued long brand prefix
(«ChevroletCruze», «ChevyCruze») resolves to the existing model in
lookup, the manufacturer held-twin gate and the 595 export validator
instead of seeding/counting a second model (short prefixes like MG5
and Rampage stay whole); the cars-pass importer folds Chevy/VW/
Mercedes and known Arabic brand spellings onto the stored brand.
Approved designs: studio lighting edits on the cabin stage (15),
moderation reason capped at the API's 500 with a counter (16), and
sell-part required photo kinds are checked when leaving the photos
step, not only at final submit (04). Still open: exact-head CI,
publishing settings and client-IP edge behaviour, production facts,
migrations 0055-0073, GLB disposition, visual/moderation preview,
the actual 595 export, partial designs 09/10/15, absent designs
02/13, newsletter ownership proof, fitment staging provenance, and
reviewer merge/publish approval. No batch 184, no pending-ten
import, no merge/publish.

Next batch (after `d84fd9da`): the buyer car filter trims stored
brand/model like every other veto comparison, so a padded legacy
reviewed exclusion cannot be stepped around; creator prose and guided
fields are qualified like `other_fitments` in the public offer detail
and earn completeness only for a qualified creator (or the seller
themselves), so an unqualified first writer cannot ride another
dealer's published offer or buy its ranking (unreviewed compatibility
still never displays as confirmed or passes the car filter, approval,
completeness or ranking); the public unreviewed count counts positive
claims only, not exclusions. `NODE_ENV` is normalised in every phase
gate and the session-cookie secure check, matching surface flags.
Identity: the second held model per brand holds in Arabic (Erga-J,
Colt), the longest brand spelling strips («Mercedes-Benz GLC» under
Mercedes is GLC, not «benz glc»), the candidate pool applies glued
brand stripping like manufacturer/export/lookup, the manufacturer
held-twin prefix sees the glued-stripped model, and Arabic glued
brand spellings («شيفروليهكورولا») collide in pool/export identity.
Approved designs: offer photos render whole (`contain`) with sized
thumbnails and sibling cards (05), «عروضي» gains an expiry-alerts
panel with «لسه متوفرة» and 6-per-page pagination (03), community
comments sort newest/oldest (08), and parts search uses instant
suggestions with synonyms as keywords only while recent searches stay
visible while typing (11). Still open: exact-head CI, publishing
settings and client-IP edge behaviour, production facts, migrations
0055-0073, GLB disposition, visual/moderation preview, the actual 595
export, partial designs 09/10/15, absent designs 02/13, newsletter
ownership proof, fitment staging provenance, and reviewer
merge/publish approval. No batch 184, no pending-ten import, no
merge/publish.

Next batch (after `a26342e8`): an approved dealer re-declaring a pending
dealer's documented «غير مراجع» claim adopts its authorship (source note
and its attribution preserved), so the unqualified write no longer blocks
that dealer's approval gate forever while still never displaying as
confirmed or passing the buyer filter/ranking; guided fields earn
completeness and complete the stored approval gate only for a qualified
creator or the seller, including after photo deletion; non-axial mounting
types (fuel filter/pump, lambda sensor, wiper) accept their declared
mounting values and still refuse free compatibility prose. Identity: the
held ten hold across field boundaries (full name in the model or brand
field, model+trim split), «Ram Trucks» folds to Ram in model lookup, the
candidate pool refuses a non-text alias brand, cars-pass holds identity
fields (aliases/nameAr/slug), and the 595 export validator requires the
visibility split and provenance fields instead of passing a stripped
document (builder invents no active/zero visibility). Approved designs:
alternate numbers copy individually, reviewed fitments fold after four,
days-left beside expiry (05); stated-services count (06); clear-input,
per-recent removal and keyboard hints in instant search (11); changed
category dot on the studio dock (15); expiry progress bar in «عروضي»
(03). Still open: exact-head CI, publishing settings and client-IP edge
behaviour, production facts, migrations 0055-0073, GLB disposition,
visual/moderation preview, the actual 595 export, partial designs
09/10/15, absent designs 02/13, newsletter ownership proof, fitment
staging provenance, and reviewer merge/publish approval. No batch 184,
no pending-ten import, no merge/publish.

Next batch (after `a01e4a76`): dealer-written country/warranty/delivery
note and dealer description/address are shown to the reviewer labelled
«غير مراجع — ادعاء تاجر» and labelled as dealer claims in public, so a
compatibility claim cannot hide in free text; completeness is recomputed
at approval and at «لسه متوفرة» renewal with guided fields counting only
for a qualified creator or the seller, so stale points stop ranking.
Approved designs: direct compare visit seeds from the tray instead of
wiping it (10); studio viewer opens the chosen coupe/SUV (14/15); Enter
in the sell flow advances a step instead of submitting, API refusal
reasons surface, phone fields are tel inputs (04); parts search resets
to page one (11); WhatsApp links normalise Egyptian local numbers and
unknown condition is no longer shown as new (05/07); community actions
disable consistently while busy (08/09); moderation confirmation shows
the content/author and list loads are sequence-guarded (16); recent
searches are scoped cars vs parts (11); offline retry disabled while
offline (12); incomplete tab roles removed in catalogue/garage (01/10).
Identity: held ten hold under parent-company brand prefixes («Dodge
Ram», «GM Chevrolet») and qualifier prefixes («New Optra», «2024
Optra»); pool holds nameAr full names, model+trim and alias slugs;
cars-pass holds alias slugs; a record resolving through an alias onto
a held row is refused as pending in lookup, cars-pass and manufacturer
seeding. The 595 export carries Arabic model names from translations,
binds the document to a database-instance fingerprint, refuses an
absent migration record claiming production or a non-legacy counting
chain, and treats «New Corolla»/«Corolla» as one identity. Still open:
exact-head CI, publishing settings and client-IP edge behaviour,
production facts, migrations 0055-0073, GLB disposition,
visual/moderation preview, the actual 595 export, partial designs
09/10/15, absent designs 02/13, newsletter ownership proof, fitment
staging provenance, and reviewer merge/publish approval. No batch 184,
no pending-ten import, no merge/publish.

Next batch (after `72b1985b`): Swagger hard-closed in production even with
a leaked `OPENAPI_DOCS=public`; `COOKIE_SECURE=false` cannot strip Secure
on a real production deployment (API and web); a suspended dealer cannot
submit offers for review; a cancelled newsletter address is never
reactivated without ownership proof. Identity: the held ten hold under
«The Optra», «الاوبترا» and homoglyph spellings («Оptra»), and under a
parent-company suffix («Chevrolet GM»); «GM Chevrolet» and Arabic brand
spellings (تويوتا and the common makers) fold to one brand in pool,
manufacturer and export identity; «The Corolla» and body variants
(«Corolla Sedan») collide with the base model instead of inflating the
595/2000 count. Approved designs: suspended offer can be resubmitted
from «عروضي» (03); parts search cards show no-visible-number, photo
count and expiry from data already returned (05); catalogue power slider
ceiling comes from facets' real maximum (01); instant search shows a
no-suggestions row instead of closing silently (11); offer-report queue
shows who resolved it (16). Still open: exact-head CI, publishing
settings and client-IP edge behaviour, production facts, migrations
0055-0073, GLB disposition, visual/moderation preview, the actual 595
export, partial designs 09/10/15, absent designs 02/13, fitment staging
provenance, and reviewer merge/publish approval. No batch 184, no
pending-ten import, no merge/publish.

Next batch (after `1610bf10`): `COOKIE_SECURE=false` cannot strip
Secure on any production deployment, not only Vercel (`GAP_PHASE=public`
off Vercel included), in API and web; an approved dealer re-declaring a
documented unqualified claim without a source of their own adopts its
authorship (source and attribution preserved), so it no longer blocks
approval forever while still never displaying as confirmed or passing
the buyer filter/ranking. Identity: held ten hold with a trim/qualifier
in front («LS Optra», «GT Continental», «جديد أوبترا»), leet/homoglyph
and Arabic spelling variants («0ptra», «شيفروليت», «أوبتيرا»);
year/trim/body folded into a model name («Corolla 2024», «Corolla LS»,
«Sedan Corolla») folds to the base model in pool/export/lookup instead
of inflating the count; manufacturer seeding folds parent-company
brand spellings like the importer. Approved designs: compare tray
carries the catalogue thumbnail (10), composer states posts are public
read-only (09), moderation report detail names reporter/author/resolver
from profiles instead of raw UUIDs (16); pre-existing i18n/bidi
violations fixed. Still open: exact-head CI, publishing settings and
client-IP edge behaviour, production facts, migrations 0055-0073, GLB
disposition, visual/moderation preview, the actual 595 export, partial
designs 09/10/15, absent designs 02/13, fitment staging provenance, and
reviewer merge/publish approval. No batch 184, no pending-ten import,
no merge/publish.

Next batch (after `cad0fc0a`): session renewal actually reachable — the
refresh cookie stays scoped to `/api/auth`, a CSRF-guarded
`POST /api/auth/refresh` renews it, and the client asks before the
15-minute access token expires, serialised across tabs so reuse never
revokes the family; community spam assessment and insert serialise per
author under an advisory lock, so parallel identical posts cannot all
assess against an empty history. Identity: held ten hold under
small-caps lookalikes («ᴏᴘᴛʀᴀ»), digit-for-l spellings («Co1t») and
Persian ی/ک; conflicting slug/alias-brand fields in the candidate pool
register every spelling instead of shadowing a held model, and an alias
slug is brand-scoped identity; model lookup folds homoglyphs like the
export and pool. The 595 export validator requires the Arabic identity
fields and every alias field the builder emits, refuses contradictory
nameAr/nameArValues and placeholder alias markets, and treats
`Production`/`prod` as the production claim they are. Approved designs:
offline retry is no longer a dead button (12), instant-search
clear/recent buttons are keyboard-reachable (11), catalogue filters
announce their state and the power slider commits on Enter/blur instead
of navigating per arrow press (01), card actions name their car (01/10),
sibling offers never invent a condition and unlabelled guided fields
stay hidden (05), dealer page gains a breadcrumb (07), parts condition
filter says «كل الحالات» (05), community sort/filter announce pressed
state and post text carries its own direction (08/09), compare share
shows the link when the clipboard refuses (10), studio dock is labelled
as modification categories (14/15). Still open: exact-head CI,
publishing settings and client-IP edge behaviour, production facts,
migrations 0055-0073, GLB disposition, visual/moderation preview, the
actual 595 export, partial designs 09/10/15, absent designs 02/13,
fitment staging provenance, stale guided-field completeness points
after a definition creator loses eligibility, and reviewer
merge/publish approval. No batch 184, no pending-ten import, no
merge/publish.

Next batch (after `81cab75c`): a reviewer who sells the same part cannot
raise its fitment trust through another dealer's offer on the shared
definition (`SELF_REVIEW`), so the reviewed/OEM badge and buyer-filter
eligibility of their own live offer are never self-awarded; unreviewed
claims still never display as confirmed or pass any gate. Identity: the
held ten hold under ligature spelling («Æolus») and extended-Arabic
letters («ڤان», «بيكاپ», «ارجا چي», «شيڤروليه»), which fold in hold,
pool, export and lookup alike; `name_ar` registers as identity and in
the pending hold like `nameAr`, and the cars-pass importer checks every
alias-brand spelling instead of the first. Approved designs: sell-part
missing fitment returns to step 0 and field lengths mirror the DTO (04),
compare board keeps tray thumbnails (10), moderation confirmation names
the author instead of a raw UUID (16). Still open: exact-head CI,
publishing settings and client-IP edge behaviour, production facts,
migrations 0055-0073, GLB disposition, visual/moderation preview, the
actual 595 export, partial designs 09/10/15, absent designs 02/13,
fitment staging provenance, and reviewer merge/publish approval. No
batch 184, no pending-ten import, no merge/publish.

Next batch (after `680123e3`): saved-build comparison is behind the
garage surface in API and web proxy, so production closure has no side
door; service-worker flagged navigations include sell-part and
cars-compare (cache v8). Identity: qualifier/body before the brand and
trailing brand («2024 Toyota Corolla», «Corolla Toyota») resolve to the
base model in export and import lookup, so a held alias row cannot be
bypassed by seeding a second model; short brand abbreviations
(Chev/Benz/Alfa/GWM) fold to one brand; candidate-pool alternate
brand/model fields and malformed cars-pass aliases fail closed instead
of shadowing the held ten. Approved designs: sell-part steps actually
hide (04), selected catalog tab and dealer stat card are visible
(01/03), part-offer facts keep label/value pairs together (05),
offline bar sits above the mobile bottom nav (12). Still open:
exact-head CI, publishing settings and client-IP edge behaviour,
production facts, migrations 0055-0073, GLB disposition,
visual/moderation preview, the actual 595 export, partial designs
09/10/15, absent designs 02/13, fitment staging provenance, stale
guided-field completeness after creator eligibility loss, export
live-definition/relations decisions, and reviewer merge/publish
approval. No batch 184, no pending-ten import, no merge/publish.

Next batch (after `3baa4da6`): a reviewer-dealer's own offer blocks
fitment raising in ANY status, so a draft/expired offer submitted after
the raise cannot inherit a self-awarded reviewed/OEM badge; the same
external photo spelled with the default port or a trailing-dot host is
one photo, not three gate-satisfying kinds; dealer-written address,
manufacture year and metadata description carry the «غير مراجع — ادعاء
تاجر» label like their neighbours. Identity: the parent company alone
in the brand field («GM»/Optra, «Stellantis»/Voyager, «FCA»/Van) stays
held, inside the pending hold only; a brandless candidate's alias slug
is held like its name. The 595 export validator requires Arabic script
in `nameArValues`, a model name that itself carries identity, no
placeholder brand in `brandSlugs`, token-level placeholder alias
markets, and treats `production-eu` as the production claim it is.
Approved designs: parts search cards never invent «new» for an unknown
condition and label warranty as a dealer claim with no empty separators
(05), workshop service count includes the stated-services list it heads
(06), catalogue year chips say from/to (01). Still open: exact-head CI,
publishing settings and client-IP edge behaviour, production facts,
migrations 0055-0073, GLB disposition, visual/moderation preview, the
actual 595 export, partial designs 09/10/15, absent designs 02/13,
fitment staging provenance, stale guided-field completeness after
creator eligibility loss, export live-definition/relations decisions,
session-refresh single-flight across web replicas, parallel offer
spam serialisation, hero image direct-link gate, and reviewer
merge/publish approval. No batch 184, no pending-ten import, no
merge/publish.

Next batch (after `bf5d356c`): the reviewed-exclusion veto in buyer
search no longer compares the exclusion with the mounting-position
filter itself, only with the qualifying claim's own scope, so a
front-only exclusion vetoes a front-right claim in a right-only search
and an exact front-right exclusion vetoes in a front-only search; the
excluded claim cannot show a reviewed/OEM badge. Identity: swapped
brand/model fields («Optra»/«Chevrolet») stay held, DFM/MMC fold to
Dongfeng/Mitsubishi, «كونتنتال» is held, corporate suffixes
automotive/auto/cars/vehicles/mobility fold in every identity list,
generation/door suffixes («Golf Mk8», «Corolla 5-door») are
configurations not second models, and `--expect-brands-with-models`
is a required hard count so empty brands cannot inflate the 61.
Approved designs: an uploaded part photo's relative path no longer
fails the sell form's URL check (04), the offline retry cannot reload
away a working page while still offline (12), member-since year has
no thousands separator and breadcrumb separators point with the
reading direction (05/07), offer dates use ar-EG consistently (05),
maintenance's home button says home (12), and community shows
«تم الإبلاغ», an empty-comments state and auto-direction comments
(08/09). Still open: exact-head CI, publishing settings and
client-IP edge behaviour, production facts, migrations 0055-0073,
GLB disposition, visual/moderation preview, the actual 595 export
(now also `--expect-brands-with-models`), partial designs 09/10/15,
absent designs 02/13, fitment staging provenance, stale guided-field
completeness after creator eligibility loss, export
live-definition/relations decisions, session-refresh single-flight
across web replicas, parallel offer spam serialisation, hero image
direct-link gate, and reviewer merge/publish approval. No batch 184,
no pending-ten import, no merge/publish.

Next batch (after `f9a08ae2`): community and part photo uploads are
re-encoded with all EXIF/GPS metadata stripped and orientation applied
before storage, and a suspended/banned account can no longer like,
save, report (post or offer) or upload; a moderator cannot penalize a
staff account nor revoke a staff penalty (admin decision); a suspended
dealer can be returned to pending for a fresh audited review
(`reinstate`, never straight to approved, queue and admin UI included);
availability confirmation of an incomplete offer that changed
mid-request answers 409 instead of a false success; newsletter
subscribe answers `received` and never reveals the address's stored
state. Identity: the full held name after a qualifier in either field
(«New Chevrolet Optra» under Toyota, Arabic and glued forms) stays
held; canonical body variants (pickup/van/truck/mpv/sportback/avant/
combi/variant/targa/spyder/spider) and trim-first spellings
(«LS Corolla») are configurations of one distinct model in pool,
export and import lookup, while a lone «Van»/«Pickup» stays a model
name; alternate identity fields (`model`/`make`/…) join the pool
collision set; an export claiming migration 0064 with non-canonical
`bodyStyle`/`segment` is refused. Approved designs: the part page
shows the market category name («بوجيهات») in page and metadata with
an explicit image-unavailable state (05), suggested comparisons no
longer claim popularity, the offline bar stays after reconnect so its
retry is reachable and dismissible (12), workshop services are not
triple-counted in the heading (06), catalogue category names are the
market names (طنابير/مساحات/فلتر تكييف/مساعدين), workshop/dealer
search folds Arabic (06/07), community save shows only where the
saved list can be read back (08/09), and «عروضي» search matches the
market type name and part numbers (03). Still open: exact-head CI,
publishing settings and client-IP edge behaviour, production facts,
migrations 0055-0073, GLB disposition, visual/moderation preview, the
actual 595 export, partial designs 09/10/15, absent designs 02/13,
fitment staging provenance, stale guided-field completeness after
creator eligibility loss, export live-definition/relations decisions,
session-refresh single-flight across web replicas, parallel offer
spam serialisation, hero image direct-link gate, access-token
revocation lag (15 min), unbounded comments/review-queue lists,
web-proxy request-body caps, studio duplicate exterior options, and
reviewer merge/publish approval. No batch 184, no pending-ten
import, no merge/publish.

Next batch (after `6301a9ba`): offer spam assessment is serialised per
seller with an advisory lock held across assessment + insert on both
creation and submit-for-review, so parallel identical offers cannot all
assess against an empty history; a suspended/banned account cannot
write a dealer profile; a reversed fitment year range is refused even
for a draft instead of failing the insert, and the price DTO caps at
the `numeric(12,2)` ceiling; external photo links refuse non-default
ports. Identity: Armenian/Coptic/Cherokee lookalikes («ԱSX», «Ⲟptra»,
«Ꮯolt», «Ꮙan») stay held, legal suffixes `sa/ag/bv` fold in the shared
pending module like the export/pool/lookup lists, and an Arabic model
or alias name that is tatweel/digits/placeholder only («ـ», «١٢٣»,
«مجهول») no longer passes the export validator as a present matching
input. Approved designs: instant-search cursor resets when a recent
search is removed (11), sell-part cannot advance/submit/save during a
photo upload (04), a deleted community photo cannot resurrect from a
replacement still being read and community search matches words in any
order (08/09), the moderation reports queue stays visible when the
content queue fails and resolution comment/resolver alone still show
(16), studio summary edit clears the inherited option search (15),
compare share link/copied mark retire on selection change (10), the
catalogue model chip names the model from the facets (01), offer-report
sign-in returns to the offer (05), and empty guided fields no longer
render as blank dealer-claim rows (05). Still open: exact-head CI,
publishing settings and client-IP edge behaviour, production facts,
migrations 0055-0073, GLB disposition, visual/moderation preview, the
actual 595 export, partial designs 09/10/15, absent designs 02/13,
fitment staging provenance, stale guided-field completeness after
creator eligibility loss, export live-definition/relations decisions,
session-refresh single-flight across web replicas, hero image
direct-link gate, access-token revocation lag (15 min), unbounded
comments/review-queue lists, web-proxy request-body caps, studio
duplicate exterior options, and reviewer merge/publish approval. No
batch 184, no pending-ten import, no merge/publish.

Next batch (after `ff8291bc`): offer approval serialises against a
parallel dealer suspension/penalty (seller-row lock + the penalty
advisory lock createPenalty now takes, gated state re-read) and against
a parallel fitment raise (definition lock); fitments the seller raised
as reviewer can never badge their own offer at publication, however
sequenced. One external photo file spelled with query/scheme variants
is one photo for the three-photo gate and completeness. Identity:
Coptic/Greek lookalikes («Ⲥolt», «Oⲣtra», «Aeoluς»), Mitsu/Merc and
BMW's legal name, Arabic long-vowel spellings («بوون», «كوولت»,
«ارجا جاي», «دونغفينغ») stay held/one brand; pool reads
brandName/brand_name alternate fields including the split held pair;
manufacturer held-twin identity strips body/year/generation/trim folded
into the model; «Hilux Pick-Up»/«Double Cab», «Corolla Hatch», «308
SW», «Golf Mk 8»/«Gen8», «Corolla MY2024» are configurations, not
second models. Approved designs: offer refusal details are translated
(03/04, quantity required in the form), moderation resolution/spam
codes carry labels (16), the shared Modal traps focus with Escape and
focus restore, community viewer arrows follow RTL (08), offer-report
loads are sequence-guarded (16), out-of-range parts pages recover the
last page instead of a false empty state, and the studio saved notice
clears on any design change (14/15). Still open: exact-head CI,
publishing settings and client-IP edge behaviour, production facts,
migrations 0055-0073, GLB disposition, visual/moderation preview, the
actual 595 export (its validator proves internal consistency, not
origin — live-definition/origin remains a reviewer decision), partial
designs 09/10/15, absent designs 02/13, fitment staging provenance,
stale guided-field completeness after creator eligibility loss,
session-refresh single-flight across web replicas, hero image
direct-link gate, access-token revocation lag (15 min), unbounded
comments/review-queue lists, web-proxy request-body caps, studio
duplicate exterior options, and reviewer merge/publish approval. No
batch 184, no pending-ten import, no merge/publish.

Next batch (after `78ce1d78`): dealer approval serialises against a
parallel penalty creation (owner read unlocked, penalty advisory lock,
then seller row lock and gated re-read), availability renewal
(«لسه متوفرة») re-reads seller eligibility under the same locks
before extending the 30-day window, penalty create/revoke take the
`vision:admin-roles` lock so staff eligibility cannot be read stale
against a parallel role change, and refresh/logout/issue/revoke-all
share a per-user session advisory lock so no live refresh token
survives revoke-all. Revoking or rejecting a licence now also sets
`media_assets.display_status='not_displayed'` (and drafts vehicle
images), so displayed registry records stop being served. Identity:
alias `make`/`manufacturer` and `name_ar` fields cannot hide a held
model in the pool or the cars-pass importer, the candidate trim pairs
with slug/alias spellings (Erga + trim J), a field boundary shifted
one token into the full held name («Daihatsu Erga»/«J») stays held,
prefix generation/door/body configurations («Mk8 Golf», «5-Door
Corolla», «Double Cab Hilux») count once, and Arabic Alfa Romeo /
Great Wall / BYD brand spellings fold to one brand. Approved designs:
the shared Modal no longer re-runs its focus effect on every render
(onClose in a ref) and its close button carries a translated label,
the moderation action modal cannot close mid-request, a draft alt
text restored without its photo is not inherited by the next photo,
comment loads are sequence-guarded per post, electrification /
body-subtype / other_documented values resolve to labels in compare,
home body chips/options print labels while submitting raw values,
workshop/dealer search matches words in any order, and list
separators follow the page locale. Still open: exact-head CI,
publishing settings and client-IP edge behaviour, production facts,
migrations 0055-0073, GLB disposition, visual/moderation preview, the
actual 595 export (validator proves internal consistency, not
origin), partial designs 09/10/15, absent designs 02/13, fitment
staging provenance, stale guided-field completeness after creator
eligibility loss, session-refresh single-flight across web replicas,
hero image direct-link gate, access-token revocation lag (15 min),
unbounded comments/review-queue lists, web-proxy request-body caps,
studio duplicate exterior options, and reviewer merge/publish
approval. No batch 184, no pending-ten import, no merge/publish.

Next batch (after `cfaa3aac`) — priority changed by the owner (2027-01-01):
finish VISION to a high-quality first publish; closing publish gates with
evidence outranks accumulating small fixes, and exact-identity cases enter
only when P1 or blocking publish/import. Reviewer decisions recorded and
executed where they are ours to execute: (1) the Mazda 3 Hatchback GLB in
`public/models` is now connected to the studio (chooser card, `?car=`
entry, viewer model option) with its CC-BY-4.0 attribution beside the
model and no catalogue-specs claim; locally proven loading and rendering
at laptop and mobile widths (ready, 186,811 triangles, no load error,
credit line present; software-GL fps is not claimed). It returns to
closed if it breaks performance or shape on the preview pass. (2) "Live"
means the production publishing database at 595 models / 61 brands /
3063 configurations, never files or snapshots; the authentic read-only
export (source/environment/time/commit when known, name/slug/aliases/
years/configurations, no pg_dump, no accounts) is the production owner's
to run, and public-page scraping does not settle identity. (3) The ten
pending models stay held until that export; no identity merge, deletion,
redirect or import before aliases/slugs, and approved deletions retire
and redirect to the survivor, never hard-delete. (4) CI alone is not
backup proof: production (or equivalent documented) backup **and restore**
evidence is required before production migrations, otherwise no
migrations and no publish. (5) Community/part photo upload stays
hard-closed in production until free durable storage with moderation,
deletion and backup is proven; external links only after verification/
approval; this does not block a first publish when the lock is proven and
the remaining gates close. Also fixed in this batch: the reviewed
composite mounting exclusion («أمامي وخلفي» / «يمين وشمال») now vetoes
per axis in trust rank, buyer search and offer detail (proven against
PGlite SQL cases), so unreviewed compatibility still never displays as
confirmed and passes no gate; licence reject/revoke also drafts
`assets_3d`, `vehicle_3d_models` and `product_images` so revocation
cannot fail whole and leave content live; availability renewal locks in
approval's order (offer row, then penalty) so the two cannot deadlock;
dealer forms read the API refusal `code`/`message` (reversed year range,
penalised/unapproved dealer) instead of blaming sign-in/photos, with a
client year-range check on the fitment step; dotted i18n keys that made
next-intl raise INVALID_KEY on every page are nested properly; the
community page no longer overflows/clips at 390px. Identity P1s only:
alternate brand/name fields cannot hide a held model in the pool or the
cars-pass importer (fixture-proven refusal before any connection), leet
spellings of held names stay held, generation/facelift/cab/door forms
count once, and the 595 export validator refuses brand/slug
contradictions and gapped-migration counting claims. Still open, in
closing order: (a) green CI **read** on the exact fixed head — not yet
read by any free route available here, never claimed; (b) production
owner facts: authentic 595 export, publishing source/live commit and
whether merge auto-publishes (web and API), applied migration level and
0061 state over the 9,521 claims, backup+restore proof; (c) migrations
0055–0073 one per dispatch only after (b); (d) laptop/mobile visual and
moderation pass on the exact-head preview (local dev pass done for
studio/home/login/parts/community; home needs the API, so preview is
still the closing evidence); (e) partial designs 09/10/15 and absent
02/13 pending their backend decisions; (f) reviewer merge/publish
decision after notification. No batch 184, no pending-ten import, no
merge/publish, no money, no secret; sensitive surfaces stay hard-closed
in production.

Local batch after `eb8dc431` (NOT pushed — head pinned while exact-head CI
is read, so cancel-in-progress cannot cancel it; one later push carries
this batch): reviewer GLB clarification recorded in
`docs/licenses/3d-models.json` (`productionApprovalPolicy` + Mazda
`approvalStatus`). No blanket GLB approval: a production GLB asset is
approved for studio publish only with a complete per-asset licence and
source record; any asset with an incomplete record or a
spike/candidate/not-approved status is out of studio publish until its
record is completed and the reviewer approves that asset individually.
Mazda 3 Hatchback (CC-BY-4.0, Antonis_zks) is studio-only with clear
visible attribution beside the model and no catalogue-vehicle claim;
local load/render proof exists at `eb8dc431`, exact-head preview
load/render/performance proof is still required, and missing attribution
or proof means the studio does not publish with it. A draft PR is being
opened from the browser with no merge. Still open: exact-head CI read on
`eb8dc431`, production-owner facts (595 export, publishing source/live
commit/auto-publish, applied migrations + 0061 state, backup+restore
proof), migrations 0055–0073 one per dispatch after those facts,
exact-head preview visual/moderation pass, partial designs 09/10/15 and
absent 02/13 pending backend decisions, reviewer merge/publish decision
after notification. No batch 184, no pending-ten import, no
merge/publish, no money, no secret; sensitive surfaces stay hard-closed
in production; unreviewed compatibility never displays as confirmed.

CI/Vercel evidence read on exact head `eb8dc431` (2027-01-01, Draft PR
#346; checks at read time: 8 failed, 13 running, 1 skipped, 9 passed;
Data/3D/Governance green, Visual skipped). Failed: Accessibility, Admin
e2e, API coverage (Required), axe/Lighthouse, Database (Required),
Lint/format/types (Required), Web+Storybook, Vercel web deployment.
Log causes, each being fixed locally in one batch with no gate weakened
and no push until the batch is complete, then one push: Lint =
Prettier on `docs/migrations-numbering.md`; Database = 13
model-brand-lookup failures, container id not passed; API =
`openapi:breaking` doubled `--`, so the breaking check/tests never ran;
Web build = next/image loopback fetch of audi-a6.webp; axe/Admin =
API health not ready in 60s (level-50 log); Accessibility = web not
ready in 90s on port 3100. Vercel facts now read: production branch is
`main` for both projects and pushing/merging to `main` auto-publishes
Production; other branches get previews. Web preview at `eb8dc431`
failed because `GAP_PHASE=private` is not allowed on a preview
deployment (preview requires `GAP_PHASE=preview`); API preview is
Ready. API publishing source is this same repo, `apps/api`, build
`pnpm build`, install frozen; web is `apps/web` Next. Production web
and API are both on `main` (`5548aac` for web). Consequence recorded:
merge to `main` IS publish, so no merge before reviewer approval and
notification, and the preview `GAP_PHASE` environment must be corrected
(owner/Vercel setting, or a code guardrail that keeps production
fail-closed) before preview evidence can close. Still open after the
fix batch: green CI read on the new exact head, production-owner facts
(595 export, applied migrations + 0061 state, backup+restore proof,
client-IP edge), migrations 0055–0073 one per dispatch after those
facts, exact-head preview visual/moderation pass, partial designs
09/10/15 and absent 02/13 pending backend decisions, reviewer
merge/publish decision. No merge/publish, no money, no secret.

Studio design-match (2027-01-01, local only, no push/commit): the owner
compared the Mazda GLB proof with the approved studio design («يعني ده هو
ده؟؟») and it was not a match — the design stage was a light SVG
illustration and the real GLB sat behind ?viewer=1 with no design
controls. The studio is now the approved dark luxury layout on the real
model: generated night-city backdrop (code-drawn, no photo claim), VISION
header, left panel with 42 exterior colours + 5 finishes + custom colour
applied to the GLB body material (the Mazda's generic Material.023 shell,
previously unrecognised by the paint detector), right panel with the
Mazda 3 Hatchback name, quick look, 360/front/side/rear cameras,
exterior/interior section list, engine/sound honestly disabled (no data
linked to the model, no catalogue specs claimed), and real model facts
(186,811 triangles, 1.60 MB, Antonis_zks CC-BY-4.0 with the visible
credit line kept). Bottom dock keeps all 16 categories; paint, wheels
(3 real designs × rim colours/finishes, corner-anchored swap), tyres,
tint, lights, interior, grille, splitters, bumpers, exhaust, environment
and lighting change the GLB/scene for real (unit-tested: no dead option),
while spoiler/mirrors/roof/seats — and trim/interior on coupe/SUV — show
an honest "not available on this model" panel because the shipped GLBs
have no separate geometry for them; they need licensed part geometry or
a model that separates those parts. Actions all work: view details
(summary), save configuration (localStorage + saved list), compare
(current vs default, in-page), favourite (localStorage), download PNG
snapshot composited over the backdrop with credit, share link encoding
the full design including finish. Verified locally at 1440 and 390
(RTL Arabic screenshots, red paint + aero wheels, side camera, drag
rotate, download, favourite persistence; typecheck clean; studio-stage +
studio-design-state unit tests 12/12). Remaining gaps vs the design
reference: the reference car (BMW M4 Competition) is not the shipped
model and is never claimed — a licensed BMW-class GLB would be a new
asset decision; engine/sound/dimensions need real catalogue linkage the
licence record forbids asserting from this model; spoiler/mirrors/roof/
seats need part geometry; exact-head preview proof still required
before publish. No production hard-close was weakened, no merge/publish.

Final-launch decision (2027-01-01, supersedes staged/expanded first launch):
the owner and reviewer cancelled every partial launch. VISION launches once,
complete, at 2,000 distinct models with every documented category/configuration
and classified spec resolved as verified, derived, not published by source, or
not applicable; 8 inventoried pictures per model; complete catalogue, studio,
parts/dealers, workshops, community, account, garage and moderation surfaces;
storage uploads only on proven free durable storage or explicitly accepted
closed; green exact-head CI, exact-head Preview visual/moderation proof,
production facts, backup+restore proof and migrations one per dispatch. The
single gate list with documented counts and gaps is
`docs/review/final-launch-gates-2027-01-01.md`. No merge/publish/import or
production variable change before every gate closes and the reviewer explicitly
approves after notification. Account/garage/community-viewer code now admits an
explicit variable only on a recognised production declaration (undeclared
production stays closed); that code path is for the final launch, not a partial
launch. Registration and finance remain closed absent a separate decision.
