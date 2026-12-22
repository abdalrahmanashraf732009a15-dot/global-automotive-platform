# 3D model sourcing hunt — 500 most popular cars

Generated 17 Dec 2026 (order: WP 3D cars hunt). Scope: find free, stock, realistic, interior-bearing 3D
models for the 500 most popular cars, judged against the owner's four-part bar.

## Numbers (real, from this run)

|                                                                          |     |
| ------------------------------------------------------------------------ | --- |
| Cars in the list                                                         | 500 |
| Cars with at least one free, name-matching, downloadable Sketchfab model | 467 |
| Cars with **no** free matching model at all                              | 33  |
| Candidates screened visually (model render)                              | 119 |
| … that look stock and realistic                                          | 52  |
| … rejected as toys / low-poly / modified                                 | 67  |

Nothing in this file has been accepted as production-ready: the visual screen used the model's own
Sketchfab render, not a render of the downloaded GLB, and interior presence is still `unverified`
for every row. See "Not done in this run".

## How the list was built

1. **Tier A** — 2025 global top-100 by units. Source: StatRanker table published by Fleet Magazine,
   5 Feb 2026 (Toyota RAV4 1,120,000 … Changan UNI-K 131,314).
2. **Tier B** — Egypt 2025 top-10 (AMIC data, published by Egypt Telegraph 13 Feb 2026 and banker.news 12 Feb 2026).
3. **Tier C** — all-time bestsellers: Wikipedia "List of best-selling automobiles".
4. **Tier D** — curated famous models (sports cars, luxury, off-road, JDM, EVs). This tier is our own
   selection, not a sales ranking; it is labelled as such in every row.

## How the search ran

- Sketchfab Data API v3 `/search?type=models&downloadable=true&count=20&sort_by=-likeCount`, one query
  per car ("brand model"), using the configured API credential, 17 Dec 2026 00:39–00:41 EET.
- Licence gate: only CC0, CC BY, CC BY-SA. CC BY-NC*, CC BY-ND and Standard/Editorial licences rejected
  (the site is meant to become commercial, and modification is the product).
- Name gate: the result name must contain the brand (with aliases) and every model token.
- Visual gate: the model's own Sketchfab render, reviewed by eye for toy vs realistic and stock vs modified.

## Not done in this run (next run)

- GLB download for the whole shortlist. The Sketchfab download endpoint rate-limits hard: 6 concurrent
  workers produced 445 `429`s after 13 successful downloads. Needs sequential downloads with backoff.
- Interior verification from the downloaded GLB (mesh-name check for seats/dashboard/steering).
- Rendered proof of the actual downloaded asset (headless Chrome + three.js pipeline is built and
  working; it rendered a test GLB end to end).
- Screens 4–16 of the visual sheet (cars ranked 120–467) still need the same eye pass.
