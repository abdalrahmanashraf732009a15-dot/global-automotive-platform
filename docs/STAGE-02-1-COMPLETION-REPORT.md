# Stage 02.1 completion report

> **خلاصة عربية:** تقرير إتمام المرحلة 02.1: جدول ادعاء مقابل دليل لكل ما بُني في جولة الإصلاح P1–P8، وما هو مقيس وما هو محاكى وما بقي غير متحقق.

**Status: NOT APPROVED. Owner decides.**

Consolidated PR: [#13](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/13) (branch `fix/stage-02-1` into `main`; supersedes the stacked #9-#12). Final head: the tip of `fix/stage-02-1` (the commit that adds this file; the green CI run id for that SHA is delivered with this report's delivery message, and is visible under the repo's Actions tab).

## Claim-to-evidence table

| Claim                                                                                                                                                                              | Command / method                                              | Evidence (file or run)                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| /studio has paint (6 colours, clearcoat), wheel swap (2 self-made wheels), 2 CC0 HDRIs, shadows, ACES tone mapping, quality ladder + override, AR/EN RTL controls, keyboard access | Manual + headless Chrome runs; per-feature screenshots        | `docs/evidence/studio/`, commit `f6f4879`, settings in `docs/3d-spike.md`                                                                                                      |
| No WebGL/runtime errors on studio load                                                                                                                                             | Headless Chrome console capture                               | `docs/evidence/studio/console.log`                                                                                                                                             |
| Measure panel records UA, GPU, dpr, model/LOD, GLB bytes, TTF frame, median/worst/1%-low FPS over 20 s, chosen quality, copy JSON/row                                              | Opened `/en/studio?measure=1` in headless Chrome, waited 20 s | demo screenshot `demo-8-measure-panel.png` (delivered with this report), commit `f6f4879`                                                                                      |
| Static preview on a free host, no card                                                                                                                                             | Netlify free, static export, `netlify.toml`                   | branch `deploy/static-preview`, commit `1b99240`; site sits behind the owner's Netlify edge-access login                                                                       |
| Owner measurement kit ready                                                                                                                                                        | Reviewed files                                                | `docs/measurements/REAL_DEVICE_SHEET.md` (empty, "OWNER TO FILL"), `docs/measurements/OWNER_STEPS.md`                                                                          |
| CI covers the whole stage, incl. postgres:16 container job, 51 DB tests, rollback, axe WCAG 2.2 (app + Storybook), Lighthouse CI median-of-3                                       | `.github/workflows/ci.yml`; Actions runs                      | green run `47175373376` on `9fd1a5b` (all 6 jobs); logs `docs/evidence/ci-database-job-run47158315474-eada339.log`, `docs/evidence/ci-api-coverage-run47158315474-eada339.log` |
| Licence gate script runs in CI                                                                                                                                                     | `pnpm check:licenses`                                         | `package.json`, `docs/licenses/`, CI lint job                                                                                                                                  |
| Fonts self-hosted OFL, subsetted, font-display swap                                                                                                                                | `pyftsubset`; served page inspection                          | `apps/web/public/fonts/`, subset note in `docs/licenses/3d-models.json`                                                                                                        |
| Fresh clone runs from README                                                                                                                                                       | Clean-directory run, timed                                    | `docs/fresh-clone-log.md`                                                                                                                                                      |
| docker compose (postgres 16 + redis) healthy with migrations                                                                                                                       | GitHub Actions job (a runner has Docker)                      | CI job "docker compose", green in run `47175373376`                                                                                                                            |
| LODs named Low/Medium/High in files and UI; per-LOD table                                                                                                                          | rename commit; `gltf-transform inspect`                       | commit `17e95f8`, `docs/measurements/LODS.md`                                                                                                                                  |
| Emulated TTFV/TTI on 3 profiles, both models, all LODs                                                                                                                             | `apps/web/scripts/measure-3d-ttfv-tti.mjs`, 60 runs, 0 errors | `docs/measurements/3d-emulated-ttfv-tti.json`                                                                                                                                  |
| KTX2 trialled, kept PROPOSED                                                                                                                                                       | toktx 4.4.2 + gltf-transform 4.5.1 (ETC1S + UASTC)            | `docs/measurements/ktx2/SIZES.md` + encode logs: KTX2 GLBs came out 1.27-1.61x LARGER than the WebP GLBs; the app has no KTX2Loader, GPU-memory benefit NOT MEASURED           |
| Old 0-84,000 USD cost guess replaced                                                                                                                                               | edited Stage 01 v2.0 docs                                     | `docs/stage-01-v2.0/` — hours per car per content level, PROPOSED, "price not verified"                                                                                        |
| ERD v2.0 re-rendered and visually checked                                                                                                                                          | opened both PNGs at 100%                                      | `docs/erd/`                                                                                                                                                                    |

## MEASURED / EMULATED / PROPOSED / NOT MEASURED

- **MEASURED (this machine, headless Chrome, production build):** Lighthouse scores (CI run `47175373376`: /ar perf 0.97, a11y 1.00, best-practices 1.00, seo 1.00; /en perf 0.97, seo 1.00; /ar/cars seo 1.00 after the SSG fix; car detail 0.97/1.00/1.00/1.00). axe: 0 violations on all audited pages and 13 Storybook stories. 51/51 DB tests + rollback test in a postgres:16 container.
- **EMULATED (headless Chrome, SwiftShader software WebGL, network + CPU emulation; NOT real devices; no FPS reported per the order):** TTFV/TTI in `docs/measurements/3d-emulated-ttfv-tti.json`. Medians: desktop coupe high 1666 ms, suv high 2274 ms; mid phone (4x CPU, 4G) 2.5-10.0 s; low phone (6x CPU, slow 4G) high ~4.2 s, medium/low 22.6-24.1 s. Caveat, stated exactly: the medium/low wall-TTFV numbers include an in-page LOD switch (the harness loads the page at default high, then switches quality, which downloads and parses another GLB). The high numbers are the clean fresh-load path; app-side time from GLB load start to first frame is small and consistent everywhere (39-426 ms).
- **PROPOSED:** KTX2 texture compression (GPU-memory benefit not measured); mobile defaults (section below); go/no-go thresholds (`docs/measurements/REAL_DEVICE_SHEET.md` rule section); hours-per-car cost model in `docs/stage-01-v2.0/` ("price not verified").
- **NOT MEASURED:** every real-device number (no device here; the owner fills `REAL_DEVICE_SHEET.md`); GPU memory of KTX2 vs WebP; Windows and Mac setup (`docs/WINDOWS-MAC-CHECKLIST.md`, "NOT VERIFIED BY ROOK").

## Mobile defaults (PROPOSED only, not implemented this round)

The audience is on Egyptian mobile networks, so the low-phone profile is the one that matters. What the numbers imply, each PROPOSED with its reason:

1. **Default to Low or Medium on detected slow connections or low-memory devices.** Reason: on the low-phone profile, the fresh-load (high) wall-TTFV median is ~4.2 s while a mid-session quality switch costs up to ~24 s; starting low avoids both the slow first load and the later switch cost. Detection via `navigator.connection.effectiveType` / `navigator.deviceMemory` where available, with the manual override untouched.
2. **Warn before a quality switch that downloads another GLB.** Reason: switching quality mid-session re-downloads and parses a GLB (that is the 22.6-24.1 s low-phone number), which on a metered connection is both slow and data-expensive. A one-line confirmation ("this will download ~X MB") with the real file size from `docs/measurements/LODS.md` is cheap and honest.
3. **Consider one more compression pass on the GLBs.** Reason: coupe high is 2,053,300 bytes (suv high 564,408). On slow 4G the download dominates wall-TTFV. KTX2 made files larger (1.27-1.61x), so the pass would target mesh/texture downscaling or meshopt-level changes, not KTX2. Whether the visual cost is acceptable is the owner's call; no numbers here are measured beyond the file sizes in `docs/measurements/LODS.md`.

## UNVERIFIED

- The Netlify preview's current deploy (`1b99240`) could not be fetched from here: the site is behind the owner's Netlify edge-access login (HTTP 401 with a Netlify SSO redirect). The static export was verified locally before push (`apps/web/out`, meta description in `<head>`, renamed GLBs present). The owner should hard-refresh once on his phone.
- Real-device behaviour on the owner's phone beyond the two defects already re-verified this round (SUV body with custom wheels, no dome on coupe) — those two were fixed and screenshot-verified locally; the owner re-checks on hardware.
- Windows and Mac setup steps (not run anywhere; Linux only tested).
- GitHub Actions minutes: 23 runs in December 2026; the Actions timing API reports 0 billable minutes on this account. Free-plan included minutes for private repos: 2,000/month (GitHub billing docs, checked 2026-12-03). Owner still sets the $0 budget (owner-only item).

## Items waiting for the owner

1. Fill `docs/measurements/REAL_DEVICE_SHEET.md` from real devices (Android, iPhone, laptop) using the Measure panel (`?measure=1`); then E5/E6 get written from his data.
2. Set the GitHub Actions budget to $0 (Settings → Billing and plans → Budgets).
3. Decide D-02-01..D-02-06 in `docs/DECISIONS-STAGE-02.md` and confirm the Sketchfab token question. No token was used or printed anywhere in this round.
4. Approve or reject Stage 02. Everything stays NOT APPROVED until he does.

## Risks

- The low-phone emulated TTFV for medium/low is dominated by the in-page LOD switch download; if the owner judges that path unacceptable, the PROPOSED items above are the mitigation, in a later round.
- The licence gate covers files present in the repo; it cannot detect a future asset added without a table entry unless CI runs `check:licenses` on every PR (it does).
- Font subsets contain only the glyphs the app renders today; new copy with new characters needs a re-subset (recorded in `docs/licenses/3d-models.json`).

## Assumptions

- `deploy/static-preview` exists only to serve the free preview; merging `fix/stage-02-1` into it and rebuilding `apps/web/out` is the intended update path.
- The cars list `?make=` filter was moved client-side when the page became static; this also makes it work on the static Netlify export, where no server exists.
- CI identifies nothing special to Next.js; streamed-metadata pages were made static instead of relying on bot user-agent rules, because real crawlers and the owner get the same HTML.
- PR #13 was opened as the single consolidated PR per P3d/P6 instead of updating the four stale stacked PRs; #9-#12 remain open for history.

## P1-P8 checklist

- **P1 DONE** — `/studio` complete; evidence `docs/evidence/studio/`, commit `f6f4879`. (Screen recording: NOT RECORDED, headless environment has no encoder; per-feature screenshots at mobile + desktop widths instead.)
- **P2 DONE (kit) / WAITING FOR OWNER (data)** — `docs/measurements/REAL_DEVICE_SHEET.md`, `OWNER_STEPS.md`, Measure panel, Netlify preview; sheet is empty by design.
- **P3 DONE** — `.github/workflows/ci.yml`; green run `47175373376` on `9fd1a5b` (all 6 jobs).
- **P4 DONE** — `docs/licenses/`, `pnpm check:licenses` in CI, `docs/evidence/licenses/` before/after.
- **P5 DONE** — `docs/fresh-clone-log.md`, `pnpm doctor`, compose CI job, `docs/WINDOWS-MAC-CHECKLIST.md` (Windows/Mac NOT VERIFIED BY ROOK).
- **P6 DONE** — this report + claim-to-evidence table; PR #13; earlier mismatches fixed in `f053a90`.
- **P7 DONE** — `docs/erd/`, `docs/stage-01-v2.0/`, CHANGELOG, `docs/DEMO-SCRIPT.md` (run-through: all 7 steps re-run 2026-12-03, screenshots delivered with this report), `docs/STAGE-03-RECOMMENDATIONS.md`.
- **P8 DONE** — `docs/measurements/LODS.md`, `3d-emulated-ttfv-tti.json` (60 runs), `docs/measurements/ktx2/SIZES.md` (KTX2 PROPOSED), `docs/measurements/ktx2/gltf-inspect-webp.txt`.
