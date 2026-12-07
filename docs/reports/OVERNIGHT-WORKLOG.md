# Overnight sprint worklog — state of the work

Live document. Rewritten at the end of each run so the next run starts from facts, not from memory.
Baseline: `8525b8b4c18edcd13fd02e0564873cd7418bb0f2`.

Branches: `sprint/vision-reports` (documents only), `sprint/vision-data-quality` (the same documents plus the phase 3
CI wiring and the seed test suite; this is PR #70, "SPRINT ARTIFACT — do not merge"), `sprint/rec-48`, `sprint/rec-54`.

The code SHAs that matter and do not move: **`925bb09`** (8/8 green in run `47712701999`), **`ef66fb3`**,
**`919d794`**. Everything after `925bb09` on the sprint branches is `docs/reports/` only.

## Phase status

| Phase                      | State                                                                                                                                                                                                                                                                                                        | Where the work is                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| 0 Baseline                 | **done**                                                                                                                                                                                                                                                                                                     | `OVERNIGHT-BASELINE.md`                                                       |
| 1 PR investigation         | **done for all 14 PRs**: table, merge-base diffs, real merge tests, CI per head, dependency graph, classification                                                                                                                                                                                            | `OVERNIGHT-BASELINE.md` §4–§7                                                 |
| 2 Data model               | **done**                                                                                                                                                                                                                                                                                                     | `DATA-MODEL-AUDIT.md`, `DATA-DICTIONARY.md`                                   |
| 3 Automotive data quality  | **done and wired into CI**: gate + self-test, 0 errors / 10 review items on the committed dataset, PASS in the `dataset` job on `925bb09`                                                                                                                                                                    | `tools/dataset/quality.py`, `quality_selftest.py`, `.github/workflows/ci.yml` |
| 4 Backend / API            | **partial, and this line used to say done**: the catalogue and auth path were read (7 findings). The phase's T4.2, T4.3 and T4.4 were not done, so nothing here covers the rest of the API surface, and nothing was executed against a running API. Read this row as "one part of phase 4", not as the phase | `API-AUDIT.md`                                                                |
| 5 Database and seed        | **done (static)**: 9 findings, plus what `test-seed.ts` already covered and the gaps it left. Nothing executed against PostgreSQL locally                                                                                                                                                                    | `DATABASE-SEED-AUDIT.md`                                                      |
| 6 CI reliability           | **done**: ~14 runner-minutes per push measured, 7 findings                                                                                                                                                                                                                                                   | `CI-RELIABILITY-AUDIT.md`                                                     |
| 7 Studio / 3D architecture | **done (read-only)**: 5 findings                                                                                                                                                                                                                                                                             | `STUDIO-ARCHITECTURE-AUDIT.md`                                                |
| 8 3D asset rights          | **done (read-only)**: licence gate, every asset's record, 5 findings                                                                                                                                                                                                                                         | `ASSET-RIGHTS-AUDIT.md`                                                       |
| 9 Frontend                 | **done (read-only)**: 6 findings, including the measured 0-of-5 completeness badge                                                                                                                                                                                                                           | `FRONTEND-AUDIT.md`                                                           |
| 10 Security                | **done**: the whole API surface (18 routes, 9 controllers) with authorisation per route, the upload path, admin routes. 2 open findings (Swagger in production, rate limit open on Redis failure); marketplace/community/parts are empty modules, so there is no user-input surface yet                      | `SECURITY-SURFACE-NOTES.md`                                                   |
| 11 Performance             | **done** from the run's own Lighthouse artifact: 8 URLs, all thresholds cleared, 5 findings                                                                                                                                                                                                                  | `PERFORMANCE-AUDIT.md`                                                        |
| 12 Test coverage           | **partial**: the dataset gate and the seed suite (11 checks) are real tests proven in CI; the API and web suites' coverage was not audited                                                                                                                                                                   | `quality_selftest.py`, `test-seed.ts`                                         |
| 13 PR recovery             | **done for everything that is not a merge**: #48 and #54 replayed; #53/#51/#41/#42/#55 measured head by head and in combination                                                                                                                                                                              | `PR-LANDING-EVIDENCE.md`                                                      |
| 14 Documentation           | **done**: the twelve documents, the dictionary, this worklog                                                                                                                                                                                                                                                 | `docs/reports/`                                                               |
| 15 Final validation        | **partial**: local gates re-run on the branch heads (all PASS) and hosted run `47712701999` is 8/8; anything needing Postgres or a browser locally is NOT RUN                                                                                                                                                | `OVERNIGHT-ENGINEERING-REPORT.md` §5                                          |
| 16 Delivery package        | **done**                                                                                                                                                                                                                                                                                                     | `OVERNIGHT-ENGINEERING-REPORT.md`                                             |

## What this environment can and cannot prove

- Can: git, node 22, pnpm (warm store, `pnpm install --frozen-lockfile` ≈ 15 s), python3, lint, format, typecheck, the
  node:test suites, the python dataset gates, the 3D LOD budgets, the licence gate, the asset-manifest generator.
- Cannot: anything needing PostgreSQL (no server binary), docker, a GPU or a browser. Migrations, constraint tests,
  rollback, seed idempotency, API tests, Playwright, axe and Lighthouse are **NOT RUN** here and are proven only by
  hosted CI.
- Push works. The fine-grained token is in the vault under "GitHub fine-grained token (global-automotive-platform)";
  `tools vault write-file --key password --name "GitHub fine-grained token (global-automotive-platform)"
--return-channel whatsapp` materialises it in the workspace box at
  `/home/sandbox/.vault/github-fine-grained-token-global-automotive-platform-d42ca0/password`. Use it as a base64
  `http.extraheader`, never in a URL, never printed, and delete the file after the last push.
- `gh` works with `GH_TOKEN` from the same file (run it with `cd` into the clone; `gh` needs a repo).

## Next run, in order

1. ~~The three one-line fixes~~ **done**: the CC-BY `changes` note and the manifest drift check in
   `7dfc683`, the explicit dataset root in `57270b3` (8/8 in run `47722187092`).
2. ~~Both small gates~~ **done** on `sprint/perf-gate`: Core Web Vitals medians at five runs per
   URL, and the first-load JS budget (`bundle-budget.json` + `check-bundle-budget.mjs`) against
   measured per-route baselines. 8/8 in run `47726231426` on `7fcaeab`.
3. **`chooseInitialLod` re-tune: BLOCKED on the owner.** The test came first and is done
   (`lod-policy.test.mjs`, in CI with `completeness.test.mjs`, 9 tests, `da10904`). But
   `docs/REAL_DEVICE_SHEET.md`'s fill-in table has no rows, and its one recorded run says of itself
   that it is not the shipping page, not a named head and not `/studio/measure`. Re-tuning against
   that would be inventing measurements. All three tests `COVERAGE-AUDIT.md` asked for are written
   (`eef23f0`, 13 tests in CI): the LOD policy, the dataset-root resolver, and the `?make=` filter,
   which is now `filterByMake` in `apps/web/src/lib/car-filter.ts` rather than inline in the list.
4. **Phase 12 is done** (`COVERAGE-AUDIT.md`). Nothing in the phase list is unstarted now except the
   unread `marketplace/community/parts` modules, which turned out to be `@Module({})` shells with
   no code in them.
5. Do **not** merge, close, deploy or touch `main`. The landing order for the PRs is in
   `PR-LANDING-EVIDENCE.md` and it is the owner's to execute.

## The performance gate, and what it found (2026-12-07)

The Core Web Vitals gate lives on `sprint/perf-gate` (PR #71, labelled do not merge), separate from
the artifact PR #70 so that a red gate does not make the evidence PR red. Its first run found a real
defect: `/ar/cars` LCP median 3174.9 ms against a 2500 ms limit while its composite score stayed at
1.00. Observed LCP on the same page was 221 ms, so the number was the hydration cost of the page's
Suspense boundary, which replaced the whole card grid at hydration and charged the replacement to
the first card heading.

Fixed in `17c75c0` by dropping the boundary and reading `?make=` after mount: 3174.9 ms to
**760.3 ms** in run 47719765517, no other URL or a11y score regressed. No threshold was changed, and
the gate still reads simulated LCP.

## Findings that must not get lost

- #57 is already on `main` (head `a75ee8d` is an ancestor of `8525b8b`, merged via #61).
- `tools/dataset/verify.py` fails on `main` and CI never runs it. **Only #53 makes it pass** (1223 fields, 0 without
  provenance); #51, #41, #42 and #55 each leave it failing exactly as `main` does.
- #53 supersedes #40 on meaning: `unavailable` must not be used for fields nobody read.
- #51+#53 and #41+#53 conflict only in the binary `data/export/dataset.xlsx`; after taking either side and running
  `export.py`, the tree is byte-reproducible and the gate is green. That is the landing recipe.
- #42's `ci.yml` is a wholesale rewrite that does not contain the two dataset steps added here; its rebase is one hunk.
- #55 adds `packages/db/src/is-main.ts` and a test for it, which is the helper the seed's CLI guard needed.
- The database and the curated dataset are two disjoint vehicle universes with no loader; the web app joins them on
  `make|model` and misses for every row.
- Measured: the "N/34 specs complete" badge renders for **0 of the 5** cars (29 dataset keys, 5 catalogue keys, empty
  intersection). `completeness.ts` also resolves the dataset from `process.cwd()` and returns `{}` on a miss.
- The public catalogue (`vehicles.service.ts`) filters on make, year and minLevel only; it never looks at
  `vehicle_models.status` or `trims.status`, so the seed's `draft` flag keeps nothing off the site.
- The seed's skip guard (`vehicle_configurations is not empty`) is the whole idempotency story: a sixth vehicle seeds
  nothing, a hand-deleted row is not restored, and the skip path prints `seeded vehicles: N` when it seeded nothing.
  The last two are now asserted by `test-seed.ts` so they cannot change silently.
- `seed.ts` detects direct invocation with `import.meta.url === file://${process.argv[1]}`, false on Windows, behind a
  symlink or when invoked by a relative path: the process then exits 0 having seeded nothing. #55 fixes it; the new
  seed suite spawns the CLI by absolute path, which is the form that works today.
- CI's `concurrency: cancel-in-progress: true` cancels the two 4.5-minute browser jobs on every push, and GitHub shows
  that as grey `cancelled`, not red. Observed five times on this branch.
- `pnpm audit --prod` is disabled twice over (`continue-on-error` and `|| true`).
- Swagger (`/docs`, `/docs-json`) is mounted unconditionally in `configureApp`.
- The admin console does not call the API from the browser: `app/api/admin/[...path]/route.ts` proxies it server-side
  with a CSRF header check and keeps the access token off the client, so the CORS method list is not a bug.
- The upload path is the best-built surface in the repo: magic-byte sniffing, double size cap, sharp re-encode, an
  EXIF-GPS strip test, the original SHA-256 kept, audit rows, class-level roles, `LAST_ADMIN` and
  `CANNOT_CHANGE_OWN_ROLE`.
- `chooseInitialLod` sends any `3g` device to the lowest-detail model before it looks at memory or cores, and the only
  real device run in the repo (Galaxy A15, 8 GB/8 cores) held 60.2 median fps at **High** LOD, on the real-device measurement page (12 s orbit per LOD, 1k HDRI on a phone), not on `/studio/measure` and not on the deployed site.
- The Lighthouse gate compares a composite score only; in one run the same URL produced LCP 2.7 s (95) and 0.8 s (99)
  and both passed. The sprint branch now gates the metrics directly, and on its first run it **failed `/ar/cars` at
  LCP median 3174.9 ms** (runs 3174.9 / 2725.9 / 3321.0) against the 2500 ms standard. That is a real defect on the
  cars page, not a threshold to relax; the last 8/8 green run is `925bb09`.
- The web app has no `error.tsx` and no `loading.tsx`, and no `next/image` on the hero.
- The sprint's own reports failed `format:check` at first and turned PR #70's lint job red; fixed.
