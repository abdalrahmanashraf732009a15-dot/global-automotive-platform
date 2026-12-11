# Database ERD v2.0

> **خلاصة عربية:** صفحات مخطط ERD v2.0: مصدره، وأي صفحة تغيّرت بعد إضافة auth_sessions، وكيف تقرأ المخطط الكامل، وملاحظة عدد الجداول والفحص البصري.

Source: `DATABASE_ERD_v2.0.dbml` (Stage 01 `DATABASE_ERD_v1.3.1.dbml` + the one Stage 02
schema change: `auth_sessions`, migration 0002, decision D-02-03). Rendered with
graphviz 2.43.0 (the same generator and version as the Stage 01 pages) on 2026-12-03.

- Domain pages: `<domain>_2x.png` (192 dpi, readable at 100 percent) and `<domain>.svg`.
- `users_platform_2x.png` is the page the build changed: it adds `auth_sessions`
  (refresh sessions; only the SHA-256 hash of the token is stored).
- `full_keys.svg` is the primary full-schema view (all 63 ERD tables, keys only).
  `full_keys_2x.png` exists but is about 32,000 px wide; use the SVG to zoom.
- Table count note: the migrated database has 64 tables = 62 ERD tables +
  `auth_sessions` + `pgmigrations` (node-pg-migrate's own tracking table, not part of
  the data model, intentionally not drawn).
- Visual check 2026-12-03: every page opened and inspected at overview and at 100
  percent; no clipped labels, no overlapping edges found.
