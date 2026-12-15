# M1 Final Report — 2026-12-15

## Status

- 11 WPs delivered (0010 + WP2-WP11)
- Merged to phase-a: 0010, WP2, WP3, WP4, WP7, WP8, WP9, WP10, WP13, WP14, WP15, WP16, WP17, WP18
- #204: merged (f582c258)
- WP17 (#209): merged (0e135089)
- 18 legacy seed rows deferred to M2
- 0 fake verified
- 0 image conversion

## Merged WPs

Every row below was read from the GitHub API on 2026-12-15, not from the order's table. The
pull request number, its title and its merge commit are what the API reports for this repository.
Verified again on 2026-12-15 at 22:32 EET, with `feat/vision-phase-a` at 22e8f110.

| WP                | PR   | Merge Commit | PR title as GitHub reports it                                                                |
| ----------------- | ---- | ------------ | -------------------------------------------------------------------------------------------- |
| 0010              | #185 | b143fddf     | feat(db): schema hardening — 0010 (verified_by, verified_at, audit, checks)                  |
| WP2               | #186 | 1fc76717     | feat(ingestion): NHTSA data ingestion pipeline (M1 WP2)                                      |
| WP3               | #187 | a4d0632c     | feat(vdv): VDV engine + DB guard (0012) — WP3                                                |
| WP4               | #189 | 3680bf02     | feat(search): Arabic search engine — WP4                                                     |
| WP7               | #188 | c85f092d     | feat(3d): headless GLB optimizer (Decimate + Draco) with image passthrough — M1 WP7          |
| WP8               | #190 | c55ecc51     | ci(data): data invariants gate on postgres 16 (WP8)                                          |
| WP9               | #192 | 578468a5     | docs(architecture): data dictionary, schema diagram, verification and licensing (WP9)        |
| WP10              | #195 | ad1560b0     | feat(company): registry, outreach state and rights record (WP10, orders 017-020)             |
| WP13              | #200 | b3516c11     | feat(search): advanced search page over the catalogue API (WP13)                             |
| WP14              | #193 | d4c53ff1     | feat(currency): WP14 multi-currency — currencies, exchange_rates, conversion API, web helper |
| WP15              | #199 | 309ecbcb     | feat(contact): WP15 contact messages and user accounts — migration 0014                      |
| WP16              | #194 | 0d4b7e1e     | feat(images): image sourcing pipeline with the Order 016 licence gate (WP16)                 |
| WP18              | #198 | 1316b6fb     | docs(legal): draft the four legal documents in Arabic and English (WP18)                     |
| image licensing   | #197 | 61fd04c9     | feat(images): no picture is displayed without a recorded licence (order 018)                 |
| bundle exceptions | #206 | 3e913b01     | ci(bundle): record the contact routes as an approved exception and a baseline                |
| WP17              | #209 | 0e135089     | feat(outreach): order 042 — M2 WP17 company CRM, 0015, three emails and the demo scheduler   |
| CI fixes          | #204 | f582c258     | fix(ci): axe success + Admin e2e success (Web build remains M2 debt)                         |

## Discrepancies vs order 042

Order 042's table named three rows that the API contradicts and left two merged pull requests out.
Each item below gives the order's claim, then what the repository actually holds.

1. **0010: the order names PR #174 with merge commit b143fddf.** #174 is open and unmerged — "feat(db): unified schema v2 (migration 0010) — 16 tables, row types, rollback test", head 9f4e1e86. b143fddf is the merge commit of **#185**, "feat(db): schema hardening — 0010 (verified_by, verified_at, audit, checks)", and #185 is what landed on phase-a. The row now names #185.
2. **WP13: the order names #195.** #195 is "feat(company): registry, outreach state and rights record (WP10, orders 017-020)", merge ad1560b0 — WP10's work. WP13 is **#200**, "feat(search): advanced search page over the catalogue API (WP13)", merge b3516c11, which the order's table does not list at all.
3. **WP17: the order names #205 with merge commit 8cddccca.** #205 is "feat(ci): bundle-budget baselines plus a recorded exception for the homepage" (merge 8cddccca) — bundle-budget work, not WP17. WP17 is **#209**, "feat(outreach): order 042 — M2 WP17 company CRM, 0015, three emails and the demo scheduler", open when the order was read; it merged at 20:31Z as merge 0e135089, so the row is merged.
4. **WP18 is missing from the order's table.** #198, "docs(legal): draft the four legal documents in Arabic and English (WP18)", merge 1316b6fb, is merged on phase-a.
5. **The status line needed the same correction.** The order listed WP17 as merged and did not list WP10, WP13 or WP18; the status list above now matches the table.
6. **WP5, WP6 and WP11 carry no pull request.** No pull request in this repository has WP5, WP6 or WP11 in its title (all pull requests searched, 2026-12-15), so the "0010 + WP2-WP11" delivery claim cannot be traced to a PR for those three.

After this report was first written, five pull requests merged on phase-a: #204 (f582c258) and
#209 (0e135089), then the first M2 work — #210 (WP19, ae5981e4), #211 (WP20, 22e8f110) and
#214 (WP26, 4995a306). The rows above carry the state after those merges.

## Metrics

- Manufacturers: 10
- Brands: 10
- Models: 50+
- Configs: 200
- 3D: 1 catalog-grade (Honda) + 2 demo-grade (Lexus, Nissan)
- Images: 0 displayed (all not_displayed — owner decision pending)
- Arabic search: 20 queries
- verification_audit: 200 (system-seed)

## Documentation Debt (M2)

- #195: c-class.json + dataset.json notices cite company-licensing.md (should cite company-rights-status.md) — fixed in #207
- #204: title/description updates (after studio leak fix)
- #197: license-validator.ts:7 + m2-wp16-image-report.md:67 ("four" → "five": the validator's five licences for external sources, not the seven-licence display policy in apps/web/src/data/image-display.json) — fixed in #207
- package.json: test:images duplicated (from #197) — fixed in #207
- #197: 4 display_note in 0019 ("four" → "seven") — already fixed, but document

## Legal

- CC0 + CC-BY only for 3D
- Mercedes: data allowed, images/3D rejected
- ToS/Privacy: draft (M2)
- bundle-budget: /[locale] 122 (exception), /[locale]/contact 117 (exception), /api/contact 103 (baseline)

## Deferred to M2

- 18 legacy seed rows backfill
- Admin review of 200 configs
- 50 brands / 500 models / 2,000 configs
- 10,000 parts
- 3D: 20/20 features, 500+ models
- Company approvals (legal)
- Image rights (owner decision pending)
- 4 body types i18n (mpv, roadster, wagon, estate)
