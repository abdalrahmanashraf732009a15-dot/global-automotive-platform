# VISION reviewer batch — evidence and open decisions (2026-12-31)

Branch `feat/vision-approved-design-parts`. No merge, no publish, no money,
no secret in this batch. Everything below was checked on 2026-12-31 against
remote head `3cd8733` (local equivalent `2c16911`, which additionally holds
the Mazda GLB binary that cannot be pushed through the text-only connector).

## CI: no runs existed for this branch — trigger fixed in this batch

- GitHub API: workflow runs for the branch = 0, runs for head `3cd8733` = 0,
  no PR ever opened. Every push-triggered workflow excluded this branch
  (`ci.yml` push branches were `[main, fix/stage-02-1, feat/vision-phase-a]`).
  The green CI on `main` (`5548aac`) does not cover this batch.
- This batch adds `feat/vision-approved-design-parts` to `ci.yml` push
  branches, so the push of this batch itself produces the first real CI
  result (quality, dataset, database with `postgres:16` service, API tests,
  web build). Until that run finishes, CI for this batch is **documented as
  not yet green**, not claimed green.

## test:db on real PostgreSQL

- Locally impossible in this environment: no `psql`/`pg_isready`/`docker`
  binaries; `pnpm test:db` fails `ECONNREFUSED 127.0.0.1:5432` before any
  test. `test:db` needs a real server with CREATEDB (`createScratchDb`).
- The intended proof is the CI `database` job (`postgres:16` service,
  migrations + constraint tests + rollback + seed), which the trigger fix
  above now runs for this branch.
- Local substitute that did run: PGlite (WASM Postgres) migration chain
  46/46, constraints 164/164, full rollback, and the 0061 marking test 1/1.
  That is not claimed as a server `test:db` pass.

## Marking production rows (migration 0061, 9,521 transferred claims)

- Mechanism proven locally: 0061 marks only non-verified NGK/ATE
  `compatibility_records` by provenance, idempotent, CHECK + trigger,
  979 draft parts untouched; PGlite test passes.
- Production row state is **not proven** and cannot be from here: no
  production credential exists in repo/CI by design, and
  `production-migrate.yml` is hard-scoped to migrations 0053/0054 only —
  it does not cover 0058–0061.
- Proof path without handing out access: owner runs
  `scripts/parts/mark-transferred-fitments.ts` dry-run against production
  and shares `transferred / alreadyMarked / markedNow / verifiedLeftAlone`
  (`alreadyMarked == transferred`, `markedNow == 0` proves marking), or a
  read-only measure stage is added to the manual workflow pattern.

## Durable storage (decision needed)

- Today: `LocalDiskDriver` under `MEDIA_DIR` for catalog, community and
  part photos; community/part controllers hard-instantiate it, bypassing
  DI. No volume/backup for `.media` in compose; on ephemeral or
  multi-instance hosting, uploads are lost or split while DB rows keep
  pointing at them. Local disk is development-only, not production-durable.
- Recommendation: Cloudflare R2 (S3-compatible, 10 GB + free egress) behind
  the existing `StorageDriver`, injected into both photo controllers,
  public prefix for community/parts vs private signed-URL prefix for
  licence evidence, identical keys so DB URLs survive a one-time copy,
  plus in-code quota before the free tier ends, EXIF strip/downscale, and
  file deletion on removal. No account/card without the owner's step;
  stop before any payment step. Backblaze B2 is the second choice;
  Supabase Storage (1 GB) is too small.
- Fixed in this batch: part-photo upload now sniffs magic bytes like
  community photos instead of trusting declared mimetype.

## Moderation / supervision

Exists: community moderation API+UI with audit logs; parts review/dealer
queues with constrained transitions and 30-day expiry.
Fixed in this batch: moderation list now returns `image_url` and open
`report_count` per post (reports were write-only and invisible); parts
review queue now returns photo `kind`+`url` list, not just a count.
Fixed in the follow-up batch (same branch, 2026-12-31): reports resolve
endpoint/UI (`GET/PATCH /admin/moderation/reports[/:id]`, open queue oldest
first, resolved/dismissed exactly once with reason + audit row in one
transaction; moderation UI shows open-report count, post photo thumbnail and
the reports queue with resolve/dismiss), and audit-log rows for parts
decisions (`parts.offer.approve/reject/suspend`, `parts.dealer.approve/
suspend` written in the same transaction as the status change; dealer review
now carries the reviewer's id).
Still open: pre-moderation/spam controls, file deletion on removal, user
sanctions, parts admin UI (placeholder page), buyer report intake for
offers, dealer phone/WhatsApp exposure to moderator role (confirm intended).

## GLB linking (Mazda 3 Hatchback, CC-BY-4.0)

- Licence/attribution/manifest are ready; the model is registered
  candidate-only, not approved for production, `logoCheck` not visually
  reviewed. CC-BY covers model copyright, not Mazda trademarks.
- Not a one-line link: needs model-id unions, selectors+labels (ar/en),
  approved-shell chooser entry, medium/low LODs or explicit high-only pin
  (6 MB/187k tris otherwise on every phone), poster image, and — the real
  blocker — paint/wheel/interior node mapping (nodes are `Object_*`, so
  customization controls would silently do nothing), then visual/trademark
  review and reviewer approval flip. Until then it stays unlisted, and the
  binary still cannot be pushed (text-only connector; deploy key read-only).

## Visual review

- Playwright is configured and e2e specs write screenshots, but existing
  `docs/screenshots` are from `main` (`5548aac`) and predate the approved
  design; no browser binaries are installed in this environment, so no
  fresh screenshots were taken. Path: `playwright install chromium`
  (free), serve web+API locally, screenshot to `/tmp` at 1440/768/390 so
  review shots never pollute the repo.

## «339 تاجر» claim

- The literal claim is absent from code/messages/docs. `dealers.json`
  still holds exactly 339 rows and `DealersBrowser` renders
  `{results.length} معرض في الدليل`, but the directory is off
  (`FEATURES.DEALERS: false`, page 404s, nav/CTA conditional, noindex).
- Residual risk: flipping `DEALERS` on re-publishes "339 معرض في الدليل"
  before any row is an approved dealer. Before re-enabling, filter to
  approved/published records or drop the count label. This file is the
  standalone record of that decision.
- Fixed in the follow-up batch (2026-12-31): approval gate in code. A row is
  publishable only when explicitly marked `extra.approved: true` in
  `dealers.json` (`verified_at` is not an approval); the page passes
  `APPROVED_DEALERS` only, `DealersBrowser` filters to approved rows before
  rendering/counting whatever it is handed, and brands/cities derive from
  the approved set. Today 0 of 339 rows are approved, so flipping `DEALERS`
  on would show an empty directory with count 0, never «339». Guarded by
  `apps/web/tests/dealers-approval-gate.test.ts`.

## Publishing source, live commit, auto-publish

- Live site checked 2026-12-31: `X-Gap-Build-Sha:
5548aac2820ec5a78d82dbf2f55aea2f0f91b1d8` = `origin/main` HEAD. The live
  site is main; none of this branch is live.
- Production DB rows come only from scripts run by whoever holds the
  production `DATABASE_URL` (migrations, seed of 5 cited vehicles,
  ingestion/import pipelines, parts compatibility builder). No workflow
  writes production automatically; migrate workflows are manual with
  confirmation phrases. Actual production contents/migration level are
  unknown from the repo.
- Merge to main likely auto-publishes the web app via Vercel Git
  integration (no `vercel.json`/deploy workflow in repo; live SHA tracks
  main). Treat merge as publishing until the owner confirms the Vercel
  setting. A merge would not run production migrations — merging before
  0058–0061 are applied risks new code reading schema production lacks.

## Manufacturer batches (goal: 2000 distinct models)

Ready counts by strict gate (official manufacturer document stating model
year + power + engine identity; nothing invented): A=10, B=2, C=4, D=6,
E=4 — 26 ready total. Batch C (Kia Sorento 2021, Jeep Cherokee 2019, Land
Rover Evoque S P250 2020, Volkswagen Jetta 2022), batch D (Kia Soul 2023,
Jeep Wrangler 2024, Fiat Punto 2012, MINI Cooper 2025, Subaru XV 2015,
Suzuki Dzire 2020) and batch E (Proton Saga 2022, Jeep Liberty Renegade
2010, Mercedes-Benz S 500 4MATIC 2022, Hyundai Creta 2021; 13 partial, 8
without a sufficient manufacturer document) were import-verified twice each
on loopback PGlite (idempotent, draft/unverified, market and image declared
missing; nothing published, nothing in any shared/production DB). Market
assignment and images for all batches remain reviewer decisions.
