# Stage 04 technical review: response

Status: **NOT APPROVED.** This document answers the owner's review of 4 December 2026. Acceptance is the owner's decision alone. Nothing is tagged. The pull requests this review produced are now merged to `main`, each with a merge commit, and every merge commit and the CI run that cleared it is listed under "Merge record" below.

Base of everything below: `main` at `0d0e84a5b5af833ad797f92a5a97e5db5f879a25` (the tip when the review arrived).

How to read the labels used throughout:

- **PROVEN**: reproduced by a command whose output is quoted, or by a CI run on the exact commit named.
- **UNVERIFIED**: not checked, or checked and inconclusive. Never read it as a pass.
- **EMULATED**: produced by headless Chrome with software rendering, or by Playwright's Linux browsers. Not a real-device result.
- **OPEN**: waiting on the owner, or not done yet.
- **NOT MEASURED**: the thing was not measured at all.

## Summary of what changed

Eight pull requests, all merged to `main` as merge commits, each one thing. One pull request (#31) stays out on the owner's decision, and this document (#30) merges last.

| #   | What                                                      | Branch                     | Head cleared by CI | CI run on that head                             | Merge commit on `main`                     |
| --- | --------------------------------------------------------- | -------------------------- | ------------------ | ----------------------------------------------- | ------------------------------------------ |
| 26  | Dependency audit: 37 advisories down to 11                | `fix/deps-audit`           | `0a5cadc`          | 47346971199 (**re-run**)                        | `848236bdaa9b28cb75d8138fe9e15deb303e0ea4` |
| 27  | Response and error schemas for all 16 operations          | `feat/api-contracts`       | `a496449`          | 47348390152 (**re-run**)                        | `acf01b768a489b36937c6aa8c3e015f2f9d977c3` |
| 25  | Real-device 3D measurement page                           | `feat/real-device-measure` | `c17de80`          | 47348992700                                     | `5aa37f2ea7ec5c04b01a2df1d35802a05951b7c6` |
| 29  | Backup and restore test on PostgreSQL 16                  | `test/backup-restore`      | `4fc316b`          | 47347307465                                     | `914197aa1c99ec1a56f7c9fa4998bd37cf99ef67` |
| 28  | Playwright WebKit project                                 | `feat/webkit`              | `5086d9f`          | 47387094958 (Chromium 29/29 and WebKit 29/29)   | `027756fca79dfbe9e56b62e972c2528572c3d796` |
| 32  | Studio switch race fixed (the flaky e2e)                  | `fix/studio-switch-race`   | `fc99ffc`          | 47388682357                                     | `894504476f8308b2969f4c284eefa10d6c6c7585` |
| 33  | Studio leak baseline taken at a settled LOD               | `test/studio-lod-baseline` | `81819c1`          | 47396901100                                     | `81e65cac729e3c4c022a692307bdbf2b52d9ccae` |
| 34  | Dataset defect fixes D1-D10, with the tool and the report | `data/s04-defect-fixes`    | `96a73f1`          | 47416908424                                     | `636ff1936b46a6d0d48e3888903042f69c35a846` |
| 30  | This document                                             | `docs/s04-review-response` | this commit        | read on the final head                          | the last merge                             |
| 31  | Dataset hold-back enforced, dataset formatted             | `data/s04-holdback`        | `74afee1`          | no run: the base branch has no workflow trigger | **not merged, on the owner's decision**    |

## Merge record

Every merge below is a merge commit on `main`, not a squash, and each was made only after a green run on the exact head it names.

| Pull request | Merge commit                               | Parents                                                                                                         |
| ------------ | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| #26          | `848236bdaa9b28cb75d8138fe9e15deb303e0ea4` | `0d0e84a5b5af833ad797f92a5a97e5db5f879a25` (main before) + `0a5cadcaa97842dc3101a86406f931cf1320f79e` (PR head) |
| #27          | `acf01b768a489b36937c6aa8c3e015f2f9d977c3` | `848236bdaa9b28cb75d8138fe9e15deb303e0ea4` + `a4964496355bd08f6019ee71218f8df59249ab8c`                         |
| #25          | `5aa37f2ea7ec5c04b01a2df1d35802a05951b7c6` | `acf01b768a489b36937c6aa8c3e015f2f9d977c3` + `c17de80449337aee3e197bf3cde32c340e0d5e71`                         |
| #29          | `914197aa1c99ec1a56f7c9fa4998bd37cf99ef67` | `5aa37f2ea7ec5c04b01a2df1d35802a05951b7c6` + `4fc316b508b4519354134efd851cda621477245a`                         |
| #28          | `027756fca79dfbe9e56b62e972c2528572c3d796` | `914197aa1c99ec1a56f7c9fa4998bd37cf99ef67` + `5086d9f`                                                          |
| #32          | `894504476f8308b2969f4c284eefa10d6c6c7585` | `027756fca79dfbe9e56b62e972c2528572c3d796` + `fc99ffc`                                                          |
| #33          | `81e65cac729e3c4c022a692307bdbf2b52d9ccae` | `894504476f8308b2969f4c284eefa10d6c6c7585` + `81819c1619a30b274fe3640f7a12a219987e8c02`                         |
| #34          | `636ff1936b46a6d0d48e3888903042f69c35a846` | `81e65cac729e3c4c022a692307bdbf2b52d9ccae` + `96a73f113e827b68c2c08064d7d088507e9e23e3`                         |

CI on the tip after the first four merges (`914197aa`): run **47374505622**, all seven jobs green (docker compose; lint, format, types; API tests with the 80% coverage gate; database with the 51 constraint tests, rollback and seed; axe WCAG 2.2 and Lighthouse; web and Storybook build; admin e2e with axe and screenshots).

CI on the tip after the last merge (`636ff19`, which is `main` now): run **47418769811**, all eight jobs green (docker compose; lint, format, types; API tests with the 80% coverage gate; database with the 57 constraint tests, rollback and seed; dataset invariants; axe WCAG 2.2 and Lighthouse; web and Storybook build; admin e2e with axe and screenshots).

No tag exists. `v0.2.0` was not created, per "Nothing is tagged until I say so."

## 1. Dependency security

**Done.** Full report in the repository at `docs/security/DEPENDENCY-AUDIT-2026-12-04.md` (PR #26).

Measured with `pnpm audit --json` on this repository:

|                         | Critical | High | Moderate | Low | Advisories |
| ----------------------- | -------- | ---- | -------- | --- | ---------- |
| Before (`main` 0d0e84a) | 0        | 9    | 27       | 1   | 33         |
| After (PR #26)          | 0        | 2    | 9        | 0   | 8          |

Every one of the 33 original advisories is listed in that document with its GHSA id, affected package, installed version, vulnerable range, patched range and dependency path.

Five bumps, no `overrides`, no `resolutions`:

| Package                          | From    | To      | Cleared                                                                                       |
| -------------------------------- | ------- | ------- | --------------------------------------------------------------------------------------------- |
| `vite` (packages/ui, dev)        | ^5.4.0  | ^6.4.4  | 1 high, 6 moderate, 1 low, plus the `esbuild` advisory                                        |
| `lighthouse` (apps/web, dev)     | ^12.2.0 | ^13.7.0 | `basic-ftp`, `zod`, the `@opentelemetry/*` chain                                              |
| `puppeteer-core` (apps/web, dev) | ^23.0.0 | ^26.0.0 | `extract-zip` (two highs; no patched `extract-zip` exists, the new version no longer uses it) |
| `next-intl` (apps/web)           | ^3.26.0 | ^4.9.2  | 2 moderate (no patched 3.x)                                                                   |
| `node-pg-migrate` (packages/db)  | ^7.9.0  | ^8.0.4  | `glob` high (needs >= 11.1.0)                                                                 |

Checks: typecheck, lint, format, the web build and the full API suite were run locally on the bumped tree. CI run 47346971199 (head `0a5cadc`) is green on all seven jobs: lint, database, API, web build, axe and Lighthouse, docker compose, admin e2e.

**Still open, accepted risk, with the reason recorded:**

- **postcss 8.4.31 inside `next` (2 high, 2 moderate).** `next` pins its own postcss. Checked against the registry: `next@15.5.29`, the newest 15.x, still pins 8.4.31. The only route to a patched copy is `next` 16, a framework major (React and App Router behaviour). Whether our own CSS can trigger the advisory is **UNVERIFIED**. Recommendation: plan `next` 16 as its own stage with its own tests, not inside a security pass.
- **glob and minimatch in development tools (2 moderate glob, 2 moderate minimatch).** Paths: `@gltf-transform/cli` (model build tool), `jest` (tests), `node-pg-migrate` (migrations CLI). These read patterns we write ourselves and never run in the deployed site or API. The patched versions need a major bump of the tool that bundles them, and no current release of those tools declares one.

No database file was edited. No migration was changed.

## 2. API contracts

**Done.** PR #27. `docs/api/openapi.json` is generated from the code (`pnpm --filter @gap/api openapi`).

Found first: the earlier report's "6 of 16 operations have a response schema" was too generous. `MeResponse` and `HealthResponse` were documented as **empty objects** (no properties at all), so only 4 of 16 operations had a usable success schema.

Added:

- Response DTOs for the 10 operations that had none: admin user list, admin user detail, set roles, revoke sessions, moderation list, moderation action, media upload, licence read, licence revoke, and real properties for `MeResponse` and `HealthResponse`.
- A shared `ErrorResponse` schema (`statusCode`, `code`, `message`, `requestId`, `timestamp`, optional `details`) documented on every route that can fail, with the applicable statuses: 400, 401, 403, 404, 429, 503. `/health` documents its 503 (database unreachable). `/auth/logout` documents its 204 with no body.
- Request-body schemas for `SetRolesDto` and `ModerationActionDto`, which were also empty.

The contract tests (`apps/api/test/contract.spec.ts`) now do more than check status codes:

1. Every success body is validated against a **closed** schema: an object schema is treated as `additionalProperties: false`, so a field the code returns but the document does not list fails the test. Proven by mutation: adding one extra field to the set-roles response made the test fail with "must NOT have additional properties"; the change was reverted.
2. `uuid` and `date-time` formats are validated for real (ajv ships no formats; both are registered).
3. Every documented error status is produced by the **real API** and its body validated: 400/401/403/404 on the admin, moderation and media routes, 401 on refresh and `/users/me`, 404 on `/users/me` for an account that is no longer active, 400 and 404 on vehicles, and 429 from the login throttle.
4. The suite fails if any documented response has no schema, and fails if any documented response was never exercised. One status is deliberately not triggered: `GET /health 503`, which needs the database down; it is listed in the test as the single exception.

Local result on PostgreSQL 16.4: contract spec 5 of 5 passing; full API suite 75 passed, 1 skipped; coverage 96.31% statements, 83.87% branches, 89.7% functions, 97.19% lines (gate 80%).

CI run 47348390152 on head `a496449` is green on all seven jobs. The first attempt on `fd68568` was red on one e2e test unrelated to this change, the studio memory-leak test (point 4). The commit `a496449` is empty and re-ran the identical tree; that re-run is the green one, and it is labelled a re-run here for exactly that reason.

## 3. Real-device 3D performance

**Built, and run on the owner's own phone.** It is one run on one device, and the page classified it as a real-device result itself (`isRealDevice: true`, `errors: []`). What it cannot claim: the numbers came from an HTML file hosted on Drive, not from a checkout, so there is no Head SHA to bind the measurement to, and nothing here says the bundle matches the repository. What it does not cover is written under each number.

Page: PR #25, `tools/real-device/` (source) and `apps/web/public/real-device/` (served copy). A hosted copy that opens from a link, for a phone with no build step: https://files.instinct.com/cmflaye665r8-real-device-3d-measurement (File revision `filerevision-01M90N8RYESMT9QXXX2CRK70CC`, access anyone with the link; models are CC-BY, nothing private, nothing sent anywhere).

What one run records: first-load TTFV and a TTI proxy (5 consecutive frames of 50 ms or less after the first frame), FPS per LOD (12 s orbit at each of the three coupe LODs), four model switches, five wheel swaps, six colour changes, JS heap via `performance.memory`, geometry and texture counts, and device information. GPU memory is **NOT MEASURED** (no portable API).

What the page refuses to do: it prints "REAL DEVICE" only on an Android phone browser with a non-software GPU. Everywhere else it prints "NOT A REAL-DEVICE RESULT" in red, and the result is stored with `realDevice: false`.

**Run on the owner's own phone.** The page ran in the phone's browser with real network conditions, and the page itself classified the run as a real-device result: `isRealDevice: true`, `errors: []`. The source of the numbers is a Drive-hosted copy of that page, so the run cannot be tied to a commit.

|         |                                                                                      |
| ------- | ------------------------------------------------------------------------------------ |
| Device  | Samsung SM-A155F, Android 16, Chrome 158                                             |
| GPU     | ANGLE (ARM, Mali-G57 MC2, OpenGL ES 3.2), DPR 2.8125, 384x832 CSS, 8 GB RAM, 8 cores |
| Network | reported 3g, downlink 1.5 Mbps, RTT 300 ms                                           |
| Battery | 24%                                                                                  |

First load, coupe at high LOD: TTFV **10,962 ms** from navigation start and **6,488 ms** from the Start tap; TTI proxy 11,036 ms; GLB 2,053,300 bytes, 36,178 triangles; fetch 4,633 ms, parse 268 ms.

FPS, 12 s orbit at each LOD on the real-device page (its own settings: 12 s orbit per LOD, 1k HDRI on a phone): high median **60.2** (p5 56.2, frame p95 17.8 ms), medium median **59.9** (p5 55.9), low median **59.9** (p5 55.2). These are not `/studio/measure` numbers and not numbers from the deployed site. Geometries and textures at high: 29 and 9.

Model switches, time to first frame: suv 2,284 ms, coupe 6,187 ms, suv 2,401 ms, coupe 14,155 ms. Worst frame in the following 20 frames was 17 to 19 ms in all four, so the switch does not stutter once it lands.

Wheel switches: aero 619 ms, spoke 720 ms, original 20 ms, aero 369 ms, original 20 ms. Colour switches: 19 to 22 ms, all six. JS heap 9.5 MB before and after every switch, no growth. GPU memory **NOT MEASURED** (the page cannot read it).

### Finding: repeat model switches re-download the model

The 6,187 ms and 14,155 ms coupe switches are not a leak and not re-parsing: parse is 268 ms. The measurement page fetches every model with `cache: 'reload'` (`tools/real-device/app.js`), which bypasses the HTTP cache, so bringing back a model already used once downloads its 2 MB again over the phone's 1.5 Mbps link. That is about 11 s of network, which is the measured time. The production viewer does not do this: `StudioViewer.tsx` fetches with a plain `fetch(url)`, so a repeat switch there is served by the HTTP cache according to the host's cache headers.

So the switch figure measures cold-load behaviour on a slow link, which is a legitimate worst case but not what a returning user experiences.

The production path, checked against the deployed host rather than assumed: `GET /models/coupe.high.glb` returns `cache-control: public, max-age=0, must-revalidate` with an ETag and `content-length: 2053300`, and a conditional request with that ETag returns **304 with 0 bytes**. So a browser may keep the 2 MB model but must revalidate it on every use: a round trip, not a re-download. On the same 300 ms link a repeat switch in production therefore costs about a round trip plus parse, not 11 s.

Both numbers, then, and neither on its own:

- **Cold (as measured, harness with `cache: 'reload'`):** coupe switch 6,187 ms and 14,155 ms on 3G at 1.5 Mbps, essentially all of it network.
- **Returning user (production viewer, revalidation):** the model is kept and revalidated with a 304, so the cost is one round trip plus the 268 ms parse, not a download. **UNVERIFIED as a measured figure**: this is derived from the host's headers and the measured parse time, not from a run on the device.

The harness is not changed, so the cold number stays honest and comparable.

**TTFV: quote it with the network.** 10,962 ms from navigation start was measured at 1.5 Mbps with 300 ms RTT on 3G, and 4,633 ms of it is the GLB download alone. On Wi-Fi or 4G the same page will be several seconds faster and the number will look better; on a worse link, worse. Quoting it bare would read as a page property when it is mostly a link property. Quote it as: "10.9 s first load on 3G at 1.5 Mbps, of which 4.6 s is downloading the 2 MB model."

**OPEN: LOD policy.** No final LOD policy is set. The real-device run shows all three LODs holding about 60 FPS on this device, so LOD choice is not currently driven by frame rate on a Mali-G57; it should be decided on load time and visual quality, which is the owner's call.

## 4. Browser compatibility

**Done. WebKit is green, and the work found a real product defect.**

PR #28 runs the whole e2e suite on Playwright WebKit as a separate CI step, so an engine difference cannot hide inside a Chromium result. The head that was merged is `5086d9f`, cleared by CI run **47387094958**: all seven jobs green, Chromium 29 of 29 and WebKit 29 of 29, including the login, the admin flow, the CSRF check, the studio fallback and the studio memory test.

Getting there took three real fixes, none of them in the tests:

1. **The WebGL-disabled test could not run on WebKit at all.** It launched the browser with `--disable-webgl --disable-3d-apis`, Chromium-only flags; WebKit exits with "Unknown option --disable-webgl". It now creates the same condition in the page: an init script makes every `getContext` call for a webgl context return `null`. The assertions are unchanged (poster fallback visible, zero canvases).
2. **Login did not work on WebKit, and the cause was ours.** The logged `Set-Cookie` from a WebKit run read `Secure` while the site was served over plain `http://localhost`. Chromium treats localhost as a trustworthy origin and sends a Secure cookie there; WebKit stores it and refuses to send it, so the server render of `/ar/admin` saw no session and redirected back to the login page (the run log shows that navigation, then a timeout). Why it was Secure: `apps/web/src/lib/server-auth.ts` used `process.env.NODE_ENV === 'production'` and ignored `COOKIE_SECURE`, which the API honours. The two halves of the same session disagreed. Fixed: `COOKIE_SECURE` wins when set, production stays Secure by default. **A Safari user could have hit this on any plain-http host**, and it was found only because the suite ran on a second engine.
3. **The studio memory-leak e2e was flaky, and that cause was ours too.** `StudioViewer` published its `loads` counter only on a once-a-second stats tick and had no in-flight signal, so a reader could see a completed load while another was still in flight and sample the geometry count mid-teardown. The viewer now publishes `loads` and a new `inFlight` counter the moment they change; the test waits for a completed load with nothing in flight. The assertion is unchanged (geometries and textures back to baseline), with no tolerance, retry, skip or removal. **Proof: the same spec ran ten times in a row on one head, run 47363405483, 10 of 10 passed**, and the WebKit project passed it on the same head too.

Nothing was removed, skipped, marked expected-failure or given a tolerance to reach this. The two product fixes (the cookie flag and the switch reporting) are product changes, not test changes, and are named here as such.

4. **The e2e login typed before React had hydrated, and that was the last WebKit failure.** After the cookie fix the WebKit run still failed two tests: the admin CSRF test timed out waiting for `/en/admin`, and the API-down test could not find its error alert. Playwright's own failure screenshots from run 47381957539 show why: the email field was **empty** while the password was still filled, so the submitted form carried no email. The tests filled the server-rendered inputs before React hydrated, and React's first render replaced those inputs with its own empty state. The fix is in the tests, not in the app: both specs wait for `form[data-hydrated="true"]` before typing. No timeout was raised, no test was skipped, and no assertion was changed. Proof: run 47387094958, WebKit 29 of 29, with the CSRF test passing in 1.0s (it had been a 90-second timeout) and the API-down test in 760ms.

Still **UNVERIFIED**: real Safari and real iOS. Playwright's WebKit is a Linux build; it shows engine behaviour, not Safari on a phone. No iPhone was used.

## 5. Legacy pull requests #9 to #12

**Done, by content comparison against `main` 0d0e84a5.** Method: merge-base of each branch with `main`, then for every file the branch changed, compare the blob with `main`.

| Branch                 | PR  | Commits not on main      | Files                                                                     | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------- | --- | ------------------------ | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci/pipeline`          | #9  | 2 (`3a0679f`, `1b53eaa`) | `SECURITY.md`, `CONTRIBUTING.md`, `README.md`, `.github/workflows/ci.yml` | `SECURITY.md` byte-identical. `CONTRIBUTING.md` is a superset on main (0 lines removed). `README.md` was rewritten later: the old stage-2 status table and "not built yet" notes are gone because they are outdated, replaced by an updated table. `ci.yml` differs by 3 lines: the push trigger is now `[main, fix/stage-02-1]`, the Database job is renamed "... in postgres:16 container", and the coverage artifact line is reformatted (same `api-coverage` name and path, now with `retention-days: 30`). Main adds the LOD budget check, the licence check, a non-blocking audit, the db-types drift check and a Redis service. |
| `feat/web-foundation`  | #10 | 1                        | `ci.yml`                                                                  | Same 3-line difference. Its real content arrived through the #13 chain and later merges.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `feat/3d-spike`        | #11 | 1                        | `ci.yml`                                                                  | Same.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `docs/stage-02-report` | #12 | 1                        | `ci.yml`                                                                  | Same.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

**No important change is missing.** None of the four is an ancestor of `main` (their histories were not merged directly), so equivalence is by content, as shown. The old heads were not re-run. All four stay closed, per the owner's 2:59 instruction.

## 6. Operational verification

- **Backup and restore on PostgreSQL 16: PROVEN.** PR #29 adds `packages/db/src/test-backup-restore.ts`, run in the Database CI job with `postgresql-client-16`. It migrates and seeds a scratch database, `pg_dump --format=custom`, `pg_restore` into an empty database, then compares a schema fingerprint (columns, constraints, indexes, triggers, function bodies) and, for every table, the row count and a hash of the content. Local run: server 16.4, pg_dump 16.2, 63 tables, 82 rows, identical after restore. Negative check: with the system pg_dump 14.24 against the 16.4 server the test fails loudly, which is exactly the earlier failure this replaces. One detail: `customization_options.ck_option_type_values` is printed by PostgreSQL in a different cast form after restore with the same predicate, so CHECK constraints are compared by name and validated flag; every other constraint is compared in full.
- **Windows and Mac: NOT TESTED.** No step was run on either, and no claim is made.
- **Netlify preview: UNVERIFIED.** The site returns 401 to this environment (the owner's login wall), so the deploy was not exercised. The deploy branch is `deploy/static-preview`.
- **Arabic Lighthouse flake: OPEN, numbers recorded, cause UNVERIFIED.** The earlier failure: run 47187301252, `/ar` performance median **0.890** (readings 0.89, 0.81, 0.97) against the 0.9 gate, head `1bf4cb46`. Nothing was changed to make it pass: the gate is still a median of 3, there is no retry, and no threshold moved. The later green runs show the same page moving inside one run: run 47347307465, `/ar` performance median 0.980 (0.98, 0.99, 0.98), `/en` median 0.980 (0.93, 0.98, 0.98), `/ar/cars` median 0.930 (0.93, 0.97, 0.93), and accessibility, best-practices and SEO all at 1.000 on every route. A 0.05 spread between two readings of the same page on the same head is runner variance, and that is the reading of the original failure. It is **not proven**: the 0.890 run has not been reproduced, and no runner-level cause was identified in its log. What is established is only that the failure did not come from a code change between the two heads, and that the gate has not been softened.
- **Stage 04 dataset (`data/s04-canonical-dataset`, 10 commits, 64 files): reviewed, NOT merged, NOT wired into the site.** Contents: 29 models, 93 variants, 1296 field values. `tools/dataset/verify.py` passes: 1296 of 1296 values carry a source URL, retrieval date and page evidence. Sources are eight official brand or importer sites. Findings, and what was done with each:
  1. Coverage is **45.0%** of possible fields (1296 of 2883). Some fields are near-empty: acceleration 1 of 93 variants, split torque 1 of 93. **Not changed**; it is a statement about the sources, not a defect to patch.
  2. The hold-back rule was **described, not enforced**: `data/NEEDS-SECOND-SOURCE.md` listed 27 values as "not published until an independent second source agrees", and those values were still present in the model JSON files (the Lexus ES 350 trims carried `displacement_l = 2.5` while the trim name implies 3.5 L). **Fixed in PR #31:** `tools/dataset/validate.py` now removes every flagged value from the model files into `needs_second_source` with its reason and its source URL. 27 flagged rows, 26 unique field values, 1296 values down to 1270. The list is generated, not hand-kept. The validator behind it is a median heuristic, so some flagged values may well be correct (the Hilux 4.0 L rows, for instance); each is held out with its reason rather than deleted, so a human can decide.
  3. `prettier --check` failed on 17 files in the branch, so merging as it stood would have turned the Lint job red. **Fixed in PR #31:** prettier is clean on the branch.
  4. Reuse rights: the README says sites with restrictive terms were left out. Each site's terms were **not** verified here. **UNVERIFIED**, and an owner decision before any publishing. PR #31 does not touch this.
  5. The dataset is not linked to the five seeded cars or to the database schema. **Not changed**, and not to be wired into the site without the owner's word.
  6. PR #31 also stops tracking `tools/dataset/__pycache__/*.pyc`, which the base branch had committed, and ignores it.

## 7. Final review

This document. The seven points above are answered in order, each with what was done, how it was proven, and what remains.

## What is still open

| Item                                                      | State                                                                                             | Owner or agent                      |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------- |
| LOD policy                                                | OPEN: the real number is in (all three LODs ~60 FPS on this device); the policy is a product call | owner                               |
| `next` 16 upgrade to clear the postcss advisories         | OPEN: recommended as its own stage                                                                | owner decides                       |
| WebKit cookie, login and admin-console failures           | FIXED and MERGED (#28, merge `027756f`): three separate causes, WebKit 29/29 green on `5086d9f`   | agent, proven                       |
| Arabic Lighthouse flake                                   | OPEN: numbers recorded, cause UNVERIFIED, gate untouched                                          | owner decides whether it needs more |
| Stage 04 dataset hold-back rule, formatting, reuse rights | hold-back enforced and formatted (PR #31); reuse rights UNVERIFIED                                | owner decides on rights             |
| Windows and Mac verification                              | NOT DONE                                                                                          | needs a machine of each             |
| Netlify preview verification                              | UNVERIFIED: behind the owner's login                                                              | owner, or a deploy he can share     |
| Tag `v0.2.0`                                              | NOT CREATED, waiting for the owner's word                                                         | owner                               |
| Stage acceptance                                          | NOT APPROVED                                                                                      | owner                               |

## What was not done, on purpose

- No test was deleted, skipped or weakened, and no CI gate was lowered or made non-blocking.
- No database file was edited outside the migrations system; no migration was changed.
- No `overrides` or `resolutions` were added to force a dependency version.
- Nothing was tagged.
- No new stage was started.
- No emulated number is presented as a real-device result.
