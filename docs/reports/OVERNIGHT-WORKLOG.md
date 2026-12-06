# Overnight sprint worklog — state of the work

Live document. Updated at the end of each run so the next run starts from facts, not from memory.

Branch: `sprint/vision-reports` (reports only, no code change to main).
Baseline: `8525b8b4c18edcd13fd02e0564873cd7418bb0f2`.

## Phase status

| Phase                     | State                                                                                                                                                                                                                                                            | Where the work is                                                                           |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 0 Baseline                | **done**                                                                                                                                                                                                                                                         | `docs/reports/OVERNIGHT-BASELINE.md`                                                        |
| 1 PR investigation        | **done for all 14 PRs** (table, diffs, merge tests, CI per head, dependency graph, classification)                                                                                                                                                               | `OVERNIGHT-BASELINE.md` §4–§7                                                               |
| 2 Data model              | **done**                                                                                                                                                                                                                                                         | `docs/reports/DATA-MODEL-AUDIT.md`, `docs/reports/DATA-DICTIONARY.md`                       |
| 3 Automotive data quality | **done**: gate written, self-tested, and now wired into the `dataset` CI job on `sprint/vision-data-quality` (head `b8ec925`, PR #70). 0 errors, 10 review items on the committed dataset                                                                        | `tools/dataset/quality.py`, `tools/dataset/quality_selftest.py`, `.github/workflows/ci.yml` |
| 4 Backend / API audit     | started: vehicles module read end to end; findings in `DATA-MODEL-AUDIT.md` §7                                                                                                                                                                                   | —                                                                                           |
| 5 Database and seed       | **done (static)**: seed read end to end, 9 findings, 7-step test plan for CI. Nothing executed against Postgres                                                                                                                                                  | `docs/reports/DATABASE-SEED-AUDIT.md`                                                       |
| 6 CI reliability          | not started (ci.yml read for the baseline)                                                                                                                                                                                                                       | —                                                                                           |
| 7 Studio architecture     | not started                                                                                                                                                                                                                                                      | —                                                                                           |
| 8 3D asset rights         | not started (PR #46 carries the sourcing audit)                                                                                                                                                                                                                  | —                                                                                           |
| 9 Frontend quality        | not started (#62 unread beyond its body)                                                                                                                                                                                                                         | —                                                                                           |
| 10 Security               | not started                                                                                                                                                                                                                                                      | —                                                                                           |
| 11 Performance            | not started                                                                                                                                                                                                                                                      | —                                                                                           |
| 12 Test coverage          | partial: the new dataset quality gate is a real test with a self-test                                                                                                                                                                                            | —                                                                                           |
| 13 PR recovery            | **partial**: #48 replayed clean as `sprint/rec-48` (`ef66fb3`, 3 own commits + a CI step that runs its label test); #54 replayed clean as `sprint/rec-54` (`919d794`, 3 commits, one union conflict in `apps/web/package.json`). #53/#51/#41/#42/#55 still to go | those branches                                                                              |
| 14 Documentation          | started (data dictionary, this worklog)                                                                                                                                                                                                                          | —                                                                                           |
| 15 Final validation       | not started                                                                                                                                                                                                                                                      | —                                                                                           |
| 16 Delivery package       | not started                                                                                                                                                                                                                                                      | —                                                                                           |

## What this environment can and cannot prove

- Can: git, node 22, pnpm (warm store, `pnpm install --frozen-lockfile` takes ~18 s), python3, lint, format,
  typecheck, the node:test suites, the python dataset gates.
- Cannot: anything needing PostgreSQL (no server binary), docker, or a browser. Migrations, constraint tests,
  rollback, seed idempotency, API tests, Playwright, axe and Lighthouse are **NOT RUN** here and must be proven
  by CI.
- Push works. The fine-grained token is in the vault under "GitHub fine-grained token (global-automotive-platform)";
  `tools vault write-file --key password --name "GitHub fine-grained token (global-automotive-platform)" --return-channel whatsapp`
  materialises it at `/home/sandbox/.vault/github-fine-grained-token-global-automotive-platform-d42ca0/password`
  in the workspace box. Use it as a base64 `http.extraheader`, never in a URL and never printed.

## Next run, in order

1. **Fix the sprint branch's own format gate.** `pnpm format:check` fails on the four `docs/reports/*.md` files as
   written by the phase 0–3 run, so PR #70's "Lint, format, types" job is red for a reason that has nothing to do
   with the code. Run `pnpm exec prettier --write 'docs/reports/*.md'` and commit; do it before reading the CI
   result as evidence about anything else. (Done in this run: commit `8be0f0a`-series on both sprint branches.)
2. **Phase 13 — done, see `PR-LANDING-EVIDENCE.md`.** #53 is the only head on which `verify.py` passes (1223 fields);
   #51, #41, #42 and #55 all leave it failing. #51+#53 and #41+#53 conflict only in the binary
   `data/export/dataset.xlsx`, and regenerating it with `export.py` makes the tree reproducible and the gate green.
   #42's rebase is one hunk (re-add the two dataset steps inside its rewritten `ci.yml`). #62 still stops: owner visual
   decision.
3. **Phase 5 follow-through**: turn the four cheap assertions of `DATABASE-SEED-AUDIT.md` §"Test plan" (items 1, 2, 4, 6) into SQL in the `database` job. They need a Postgres service, so they belong in the same job that already has one.
4. **Phase 4/6/10**: read `apps/api/src/{auth,admin,common}`, `.github/workflows/ci.yml`, and the security surface
   listed in the order.

## Findings that must not get lost

- #57 is already on main (head `a75ee8d` is an ancestor of `8525b8b`, merged via #61).
- `tools/dataset/verify.py` fails on main and CI never runs it (`ci.yml` runs only `invariants.py`).
- #53 supersedes #40 on meaning: `unavailable` must not be used for fields nobody read.
- The database and the curated dataset are two disjoint vehicle universes with no loader; the web app joins them on
  `make|model` and misses for every row.
- The seed's skip guard (`vehicle_configurations is not empty`) is the whole idempotency story: a sixth vehicle in
  `seed/vehicles.json` seeds nothing, and a hand-deleted row cannot be restored by re-running. It also prints
  `seeded vehicles: N` on the skip path.
- `seed.ts` detects direct invocation with `import.meta.url === \`file://${process.argv[1]}\``, which is false on
  Windows, behind a symlink, or when invoked by a relative path: the process then exits 0 having seeded nothing. #55
  fixes exactly this and should land before any other seed claim is trusted.
- The sprint's own reports failed `format:check` (prettier) and turned PR #70's lint job red. Fixed in this run.
- PR #70 (this branch) is **8/8 green on `925bb09` in run `47712701999`** (and was 8/8 green on `6dcbdf7` in run
  `47709626621`): Lint/format/types, Web build + Storybook,
  Database (migrations, 76 constraint tests, rollback, seed, backup/restore, type drift), Dataset (now including
  `quality_selftest.py` and `quality.py`), Admin e2e (Chromium + WebKit, axe), axe + Lighthouse (median of 3), API
  tests with the 80 % gate, docker compose. The two 4.5-minute jobs only finished because that run was not superseded:
  runs `47708505990` (head `b8ec925`), `47708801629` (`946b6c8`), `47709052207` (`cd14b71`) and `47709515106`
  (`4cfea41`) were each cancelled mid-flight by the next push, which is finding C1 of `CI-RELIABILITY-AUDIT.md`
  demonstrated on this very branch. The `database` job in `47712701999` printed all eleven seed checks as PASS with no
  FAIL.
- Swagger (`/docs`, `/docs-json`) is mounted unconditionally in `configureApp`, so a deployed API publishes its whole
  schema. CORS allows only GET/POST/OPTIONS, so any PATCH/PUT/DELETE admin route is unreachable from the browser.
- CI's `concurrency: cancel-in-progress: true` cancels the two 4.5-minute browser jobs on every push, so a branch
  pushed twice in five minutes never gets an e2e, axe or Lighthouse result on its final SHA, and GitHub shows that as
  a grey `cancelled`, not a red failure.
- `test-seed.ts` never runs the seed's CLI entry point, so the `import.meta.url` guard that #55 fixes is untested and a
  broken guard would pass CI.
- The public catalogue (`vehicles.service.ts`) filters on make, year and minLevel only: it never looks at
  `vehicle_models.status` or `trims.status`, so the seed's `draft` flag keeps nothing out of the site. That is the
  read-path half of the two-universes problem and it needs the same owner decision.
- `RolesGuard` returns true when a route declares no `@Roles`, so a forgotten decorator silently makes an
  admin-only route any-authenticated-role. No test walks the controllers to check.
- The admin console does not call the API from the browser: `app/api/admin/[...path]/route.ts` proxies it server-side
  with a CSRF header check and keeps the access token off the client. The CORS method list is therefore not a bug, and
  the first draft of the phase 10 note that said it was has been corrected.
- The "N/34 specs complete" badge on the cars page renders for **0 of the 5** cars: 29 dataset keys, 5 catalogue keys,
  empty intersection. Measured, not inferred.
- `completeness.ts` resolves the dataset from `process.cwd()/../../data` and returns `{}` on a miss, so the badge
  vanishes silently when the build runs from any other directory. Same family as #54.
- The web app has no `error.tsx` and no `loading.tsx`; an API failure at render time gives Next's default 500 page in
  English.
- `chooseInitialLod` sends any `3g` device to LOD2 before it looks at memory or cores, and the one real device run in
  the repo (Galaxy A15, 8 GB/8 cores, link reported as 3g) held 60.2 median fps at **High** LOD. The rule is stricter
  than the evidence; the honest reason to start low is bytes (2.05 MB, 4.6 s fetch), not frames.
- `gen-asset-manifest.mjs` is never run in CI, so the manifest can drift from the GLBs while its own header comment
  says it cannot.
- Only #53 makes `verify.py` pass: #51, #41, #42 and #55 each leave it failing exactly as `main` does. Merging #53 into
  #51 or #41 conflicts only in the binary `data/export/dataset.xlsx`, and `export.py` then reproduces the tree.
- The Lighthouse gate compares a composite score only. In run `47712701999` the same URL `/ar/cars` produced LCP 2.7 s
  (score 95) and LCP 0.8 s (score 99), and both pass: nothing gates LCP, CLS or TBT directly, and the median hides the
  spread.
- `pnpm check:licenses` is a real gate (every asset under public/ must be in docs/licenses/*.json) and every 3D model
  is recorded `spike only, NOT approved for production use`, which is what drives the placeholder badge. The two
  CC-BY-4.0 models' credits omit the `changes` note the licence asks for, and their upstream licence text is not
  stored while the font OFL texts are.
