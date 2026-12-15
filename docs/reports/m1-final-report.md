# M1 Final Report — 2026-12-15

## Status

- 11 WPs delivered (0010 + WP2-WP11)
- Merged to phase-a: 0010, WP2, WP3, WP4, WP8, WP9, WP16, WP14, WP7, WP17, WP13, WP15
- #204: pending (studio leak test)
- 18 legacy seed rows deferred to M2
- 0 fake verified
- 0 image conversion

## Merged WPs

| WP                       | PR   | Merge Commit |
| ------------------------ | ---- | ------------ |
| 0010                     | #174 | b143fddf     |
| WP2                      | #186 | 1fc76717     |
| WP3                      | #187 | a4d0632c     |
| WP4                      | #189 | 3680bf02     |
| WP8                      | #190 | c55ecc51     |
| WP9                      | #192 | 578468a5     |
| WP16                     | #194 | 0d4b7e1e     |
| WP14                     | #193 | d4c53ff1     |
| WP7                      | #188 | c85f092d     |
| WP17                     | #205 | 8cddccca     |
| WP13                     | #195 | ad1560b0     |
| WP15                     | #199 | 309ecbcb     |
| #197 (image cleanup)     | #197 | 61fd04c9     |
| #206 (bundle exceptions) | #206 | 3e913b01     |
| #204 (CI fixes)          | #204 | pending      |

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

- #195: c-class.json + dataset.json notices cite company-licensing.md (should cite company-rights-status.md)
- #204: title/description updates (after studio leak fix)
- #197: license-validator.ts:7 + m2-wp16-image-report.md:67 ("four" → "seven")
- package.json: test:images duplicated (from #197)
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
