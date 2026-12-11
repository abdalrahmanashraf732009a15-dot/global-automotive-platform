# Lighthouse, eight URLs, owner's PC, build 38233df

> **خلاصة عربية:** صف مستقل: قراءات Lighthouse الثمانية على جهاز المالك (ويندوز، WebGL برمجي) لبناء محدد، لا تُقرأ كحكم على أي صفحة.

- Head: `38233df00dced01187f95b41c0c6ee45e0f7971c`
- CI run: `none - measured on the owner's machine, not in CI` (job `none`)
- Build line `GAP_BUILD_SHA`: not applicable; the measured build is the head above, as the source file names it.
- Runner: the owner's Windows PC, used without administrator rights, `next start` on port 3000 and API on 4000 with 5 seeded vehicles
- WebGL: emulated. Headless Chrome with `--enable-unsafe-swiftshader --use-angle=swiftshader`, so WebGL was rendered in software by SwiftShader, not by a GPU. The CPU and GPU model were not recorded.
- Source of every number in this file: `lighthouse-eight-urls-LOCAL-38233df.txt`, the owner's own record of that run, carried on this branch.


| URL | perf median of 3 | perf last attempt | a11y | best-practices | seo |
|---|---|---|---|---|---|
| `/ar` | 0.76 | 0.77 | 1.00 | 1.00 | 1.00 |
| `/en` | 0.82 | 0.82 | 1.00 | 1.00 | 1.00 |
| `/ar/cars` | 0.73 | 0.73 | 1.00 | 1.00 | 1.00 |
| `/ar/cars/:first-vehicle` | 0.78 | 0.78 | 1.00 | 1.00 | 1.00 |
| `/ar/studio` | 0.73 | 0.73 | 1.00 | 1.00 | 1.00 |
| `/en/studio` | 0.73 | 0.74 | 1.00 | 1.00 | 1.00 |
| `/ar/studio/compare` | 0.81 | 0.81 | 1.00 | 1.00 | 1.00 |
| `/en/studio/compare` | 0.85 | 0.85 | 1.00 | 1.00 | 1.00 |

That record states its own limits: the last-attempt column comes from the eight JSON files left in `docs/evidence/lighthouse`, which hold the last of the three attempts and not all three, so this row supports no per-attempt verdict for performance. Performance is below 0.90 on all eight pages as measured, with no cause assigned.

No page is settled by this row.
