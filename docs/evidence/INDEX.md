# Evidence index

One row per file under `docs/evidence`. Every row names a head, so a number in a file can be traced
to the tree it came from and cannot silently outlive it.

Index head: `81bcbdb2f4511a1a33ab0c7cb5b5f8feefe4803f`, the commit this index was written on top of.
This file is carried by the commit immediately after that head, which is the branch head on PR #56.
Read it at that head, not at this one.

Columns:
- **PR** is the pull request the file lands through: 43 for the studio stack branch, 56 for the evidence branch.
- **Measured at** is the head the file names, either in its own name or in its text. A `+` means the file
  names no head at all, and the SHA is the commit that added it: that row is the only place the head is
  recorded, so the file is trustworthy only for the tree that commit built.
- **CI run** is the Actions run that produced the file, where a run produced it. A dash means no CI run is
  claimed for that file; it was produced on a machine, not in CI.

| path | PR | measured at | CI run | claim it supports |
| --- | --- | --- | --- | --- |
| `docs/evidence/e2e/studio-fallback-fb33049/README.txt` | #56 | `fb33049` + | 47528702678 | Names the e2e failure: head, run, artifact, and why the fallback testid was unreachable |
| `docs/evidence/e2e/studio-fallback-fb33049/error-context.md` | #56 | `fb33049` + | 47528702678 | Playwright page snapshot at the 30s timeout: poster still + 'not available' status, no canvas |
| `docs/evidence/e2e/studio-fallback-fb33049/test-failed-1.png` | #56 | `fb33049` + | 47528702678 | Failure screenshot from the webkit run |
| `docs/evidence/fonts/after-ar.png` | #43 | `eada339` + | - | screenshot: after ar |
| `docs/evidence/fonts/after-en.png` | #43 | `eada339` + | - | screenshot: after en |
| `docs/evidence/fonts/before-ar.png` | #43 | `eada339` + | - | screenshot: before ar |
| `docs/evidence/fonts/before-en.png` | #43 | `eada339` + | - | screenshot: before en |
| `docs/evidence/fonts/font-choice-ar-ab.png` | #43 | `eada339` + | - | screenshot: font choice ar ab |
| `docs/evidence/licenses/coupe-lod0-tex0.png` | #43 | `eada339` + | - | screenshot: coupe lod0 tex0 |
| `docs/evidence/licenses/coupe-lod0-tex1.png` | #43 | `eada339` + | - | screenshot: coupe lod0 tex1 |
| `docs/evidence/licenses/coupe-lod0-tex2.png` | #43 | `eada339` + | - | screenshot: coupe lod0 tex2 |
| `docs/evidence/licenses/coupe-lod0-tex3.png` | #43 | `eada339` + | - | screenshot: coupe lod0 tex3 |
| `docs/evidence/licenses/coupe-lod0-tex4.png` | #43 | `eada339` + | - | screenshot: coupe lod0 tex4 |
| `docs/evidence/licenses/coupe-lod0-tex5.png` | #43 | `eada339` + | - | screenshot: coupe lod0 tex5 |
| `docs/evidence/licenses/suv-lod0-tex0.png` | #43 | `eada339` + | - | screenshot: suv lod0 tex0 |
| `docs/evidence/licenses/suv-lod0-tex1.png` | #43 | `eada339` + | - | screenshot: suv lod0 tex1 |
| `docs/evidence/licenses/suv-lod0-tex2.png` | #43 | `eada339` + | - | screenshot: suv lod0 tex2 |
| `docs/evidence/licenses/suv-lod0-tex3.png` | #43 | `eada339` + | - | screenshot: suv lod0 tex3 |
| `docs/evidence/licenses/suv-lod0-tex4.png` | #43 | `eada339` + | - | screenshot: suv lod0 tex4 |
| `docs/evidence/lighthouse/lh_ar.json` | #43 | `b2f7573` + | - | Lighthouse report for http://localhost:3000/ar: perf 0.77, a11y 1, bp 1, seo 1 |
| `docs/evidence/lighthouse/lh_ar_cars.json` | #43 | `b2f7573` + | - | Lighthouse report for http://localhost:3000/ar/cars: perf 0.73, a11y 1, bp 1, seo 1 |
| `docs/evidence/lighthouse/lh_ar_cars_af09f6f7-53fa-49cf-bea4-7b1d3f511a63.json` | #56 | `fb33049` + | - | Lighthouse report for http://localhost:3000/ar/cars/af09f6f7-53fa-49cf-bea4-7b1d3f511a63: perf 0.78, a11y 1, bp 1, seo 1 |
| `docs/evidence/lighthouse/lh_ar_studio.json` | #43 | `6f56994` + | - | Lighthouse report for http://localhost:3000/ar/studio: perf 0.73, a11y 1, bp 1, seo 1 |
| `docs/evidence/lighthouse/lh_ar_studio_compare.json` | #43 | `6f56994` + | - | Lighthouse report for http://localhost:3000/ar/studio/compare: perf 0.81, a11y 1, bp 1, seo 1 |
| `docs/evidence/lighthouse/lh_en.json` | #43 | `b2f7573` + | - | Lighthouse report for http://localhost:3000/en: perf 0.82, a11y 1, bp 1, seo 1 |
| `docs/evidence/lighthouse/lh_en_studio.json` | #43 | `6f56994` + | - | Lighthouse report for http://localhost:3000/en/studio: perf 0.74, a11y 1, bp 1, seo 1 |
| `docs/evidence/lighthouse/lh_en_studio_compare.json` | #43 | `6f56994` + | - | Lighthouse report for http://localhost:3000/en/studio/compare: perf 0.85, a11y 1, bp 1, seo 1 |
| `docs/evidence/lighthouse/lighthouse-console-LOCAL-38233df.txt` | #56 | `38233df` | - | Owner's LOCAL Lighthouse console at 38233df (UTF-16, bytes as his machine wrote them) |
| `docs/evidence/lighthouse/lighthouse-eight-urls-LOCAL-38233df.txt` | #43 | `38233df` | - | Eight-URL LOCAL Lighthouse table at 38233df on the owner's Windows machine; the vehicle id was corrected at c9102d6 |
| `docs/evidence/s03-security-scans.md` | #43 | `0306122` + | - | Run on 2026-12-04 on `feat/s03-j7-assurance`. Summaries only; no secret value and no |
| `docs/evidence/screenshots/s04/placeholder-ar-desktop.png` | #43 | `017c403` + | - | screenshot: placeholder ar desktop |
| `docs/evidence/screenshots/s04/placeholder-ar-mobile.png` | #43 | `017c403` + | - | screenshot: placeholder ar mobile |
| `docs/evidence/screenshots/s04/placeholder-en-desktop.png` | #43 | `017c403` + | - | screenshot: placeholder en desktop |
| `docs/evidence/screenshots/s04/placeholder-en-mobile.png` | #43 | `017c403` + | - | screenshot: placeholder en mobile |
| `docs/evidence/studio-fixtures/AXE-REPORT-c77020a.txt` | #43 | `c77020a` | - | /ar: 0 violations (0 serious/critical), 17 rules passed |
| `docs/evidence/studio-fixtures/AXE-REPORT.txt` | #43 | `ff9a3a1` + | - | /ar: 0 violations (0 serious/critical), 17 rules passed |
| `docs/evidence/studio-fixtures/COVERAGE-LOCAL.txt` | #43 | `671ef93` + | - | =============================== Coverage summary =============================== |
| `docs/evidence/studio-fixtures/LIGHTHOUSE-LOCAL-c77020a.txt` | #43 | `c77020a` | - | /ar/studio?model=d0000000-0000-0000-0000-000000000001 performance: median 0.690 (runs: 0.69, 0.70, 0.69) threshold 0.9 FAIL |
| `docs/evidence/studio-fixtures/LIGHTHOUSE-LOCAL.txt` | #43 | `671ef93` + | - | /ar/studio?model=d0000000-0000-0000-0000-000000000001 performance: median 0.680 (runs: 0.68, 0.69, 0.67) threshold 0.9 FAIL |
| `docs/evidence/studio-fixtures/axe-raw-c77020a.json` | #43 | `c77020a` | - | axe JSON for docs/evidence/studio-fixtures/axe-raw-c77020a.json |
| `docs/evidence/studio-fixtures/axe-raw.json` | #43 | `671ef93` + | - | axe JSON for docs/evidence/studio-fixtures/axe-raw.json |
| `docs/evidence/studio-fixtures/compare-fixture-ar-mobile-390.png` | #43 | `c552cce` + | - | screenshot: compare fixture ar mobile 390 |
| `docs/evidence/studio-fixtures/compare-fixture-en-mobile-390.png` | #43 | `c552cce` + | - | screenshot: compare fixture en mobile 390 |
| `docs/evidence/studio-fixtures/studio-fixture-ar-mobile-390.png` | #43 | `c552cce` + | - | screenshot: studio fixture ar mobile 390 |
| `docs/evidence/studio-fixtures/studio-fixture-en-mobile-390.png` | #43 | `c552cce` + | - | screenshot: studio fixture en mobile 390 |
| `docs/evidence/studio/a-paint-matte-desktop.png` | #43 | `f6f4879` + | - | screenshot: a paint matte desktop |
| `docs/evidence/studio/a-paint-red-mobile.png` | #43 | `f6f4879` + | - | screenshot: a paint red mobile |
| `docs/evidence/studio/a-paint-silver-desktop.png` | #43 | `f6f4879` + | - | screenshot: a paint silver desktop |
| `docs/evidence/studio/b-wheels-aero-mobile.png` | #43 | `f6f4879` + | - | screenshot: b wheels aero mobile |
| `docs/evidence/studio/b-wheels-spoke-desktop.png` | #43 | `f6f4879` + | - | screenshot: b wheels spoke desktop |
| `docs/evidence/studio/c-hdri-studio-mobile.png` | #43 | `f6f4879` + | - | screenshot: c hdri studio mobile |
| `docs/evidence/studio/f-rtl-controls-mobile.png` | #43 | `f6f4879` + | - | screenshot: f rtl controls mobile |
| `docs/evidence/studio/g-keyboard-focus-mobile.png` | #43 | `f6f4879` + | - | screenshot: g keyboard focus mobile |
| `docs/evidence/studio/studio-spec-console-LOCAL-38233df.txt` | #56 | `38233df` | - | Owner's LOCAL studio spec console at 38233df (UTF-16, bytes as his machine wrote them) |
| `docs/evidence/lighthouse/ci-run-47529838869-at-6f6cce4.md` | #56 | `6f6cce4` | 47529838869 | per-attempt Lighthouse for the eight URLs in CI, from the job log, with the four rows kept apart |
| `docs/evidence/lighthouse/ci-run-47529838869-at-6f6cce4/*.json` | #56 | `6f6cce4` | 47529838869 | the eight Lighthouse JSONs from that run's artifact, byte copies, one attempt each (the median attempt) |
| `docs/evidence/lighthouse/owner-pc-38233df.md` | #56 | `38233df` | - | the owner's PC row: medians and last attempt per URL, software WebGL |
| `docs/evidence/lighthouse/reviewer-sandbox.md` | #56 | - | - | placeholder for the reviewer's sandbox row; no number recorded |
| `docs/evidence/lighthouse/real-device.md` | #56 | - | - | real-device row, empty, with the budget it will be judged against |
