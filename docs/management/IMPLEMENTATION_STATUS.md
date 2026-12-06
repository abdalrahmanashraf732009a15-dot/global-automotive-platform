# Implementation status — classified at main `8e9e408`

**خلاصة بالعربية:** كل مكوّن في المشروع مصنَّف هنا بواحد من التصنيفات الستة التي طلبتها. التصنيف مبني على دليل: ملف يُقرأ، أو اختبار شُغّل، أو وظيفة CI خضراء على نفس هذا الـcommit. وأي مكوّن لم يوجد له دليل على أنه يعمل مكتوب عليه **UNVERIFIED**، وليس IMPLEMENTED. لا يوجد في هذا الملف أي رقم أو سلوك لم أقسه أو لم أقرأه في الملف المذكور بجانبه.

Baseline: `8e9e408f36b44fb85272e7cbce841f0ea1c48034`. The CI evidence for every "green in CI" below is run **47629088136** on this head (all eight jobs success). Where I ran something myself in this audit, it says **RAN HERE** with the output. Where the only evidence is that a file exists, it says **READ**, and the classification is held to what a file can prove.

## The six classifications, as used here

- **IMPLEMENTED** — the code exists _and_ a test that exercises it ran green on this head (CI job named) or I ran it myself.
- **PARTIALLY IMPLEMENTED** — the main path exists and is tested, but a named piece of it is missing or defective.
- **DATABASE ONLY** — tables, constraints or types exist with no code path that uses them.
- **PROTOTYPE** — code exists that does something, but it is not production-shaped and no gate covers its behaviour.
- **NOT IMPLEMENTED** — nothing exists beyond a name or a placeholder.
- **UNVERIFIED** — cannot be classified from evidence obtained here.

## Component classification

| #   | Component                                           | Classification        | Evidence                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | --------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Monorepo, workspaces, build orchestration           | IMPLEMENTED           | CI job "Lint, format, types" green; `pnpm typecheck` exit 0 **RAN HERE**                                                                                                                                                                                                                                                                                                                                               |
| 2   | Web app shell, layout, navigation, RTL              | PARTIALLY IMPLEMENTED | CI "Web build" green; `apps/web/src/app/[locale]/page.tsx` **READ**; open defects UI-05 (menu clipped at 390), UI-06 (badge outside notice box) in `docs/stage-04/DEFECTS.md`                                                                                                                                                                                                                                          |
| 3   | Arabic/English i18n and bidi isolation              | IMPLEMENTED           | `pnpm check:bidi` ok (2 message files, 0 unisolated Latin tokens), `pnpm test:i18n` and `pnpm test:i18n-render` pass **RAN HERE**; CI runs the same three gates                                                                                                                                                                                                                                                        |
| 4   | Vehicle catalogue: list + detail pages              | IMPLEMENTED           | API `GET /vehicles`, `GET /vehicles/:id`; `apps/web/e2e/public.spec.ts` green in the CI e2e job on this head. The list is the 5 seeded vehicles, from the API and the database; the 29-model dataset reaches the page only through the completeness indicator, which `completeness.ts` computes and `CarsBrowser` looks up by `make \| model` (BASELINE_AUDIT.md section 4.1)                                          |
| 5   | Vehicles API (read)                                 | IMPLEMENTED           | `apps/api/test/vehicles.spec.ts` green in CI "API tests with coverage gate (80%)"                                                                                                                                                                                                                                                                                                                                      |
| 6   | Auth: login, sessions, roles, guards                | IMPLEMENTED           | `apps/api/test/auth.spec.ts`, `security.spec.ts` green in CI; `auth_sessions`, `roles`, `user_roles` tables                                                                                                                                                                                                                                                                                                            |
| 7   | Admin: users, roles, session revocation, moderation | PARTIALLY IMPLEMENTED | 6 endpoints; `admin.spec.ts` green in CI; moderation covers **posts and comments only** (`admin-moderation.service.ts` type union `'post'                                                                                                                                                                                                                                                                              | 'comment'`), and `admin/parts/page.tsx` is a placeholder |
| 8   | Studio 3D viewer                                    | PARTIALLY IMPLEMENTED | `StudioViewer.tsx`, models present, CI "LOD budgets" gate green; open defects UI-02 (coupe switch cost), UI-03 (low-LOD bodywork) in `DEFECTS.md`                                                                                                                                                                                                                                                                      |
| 9   | Studio measure page (owner's instrument)            | PARTIALLY IMPLEMENTED | Page and runner exist; defect UI-04 says the harness measures the wrong interval (`DEFECTS.md`); the service worker caches any response including error pages (`public/sw-measure.js` **READ**)                                                                                                                                                                                                                        |
| 10  | Studio compare page                                 | PARTIALLY IMPLEMENTED | Page + `GET /builds/:id/compare/:otherId`; UI-07 fixed in `59ee324`; no write path                                                                                                                                                                                                                                                                                                                                     |
| 11  | Camera presets                                      | IMPLEMENTED           | `GET /studio/models/:modelId/camera-presets`; `camera-presets.spec.ts` green in CI; `camera_presets` table added in a later migration                                                                                                                                                                                                                                                                                  |
| 12  | Builds and customization — write path               | DATABASE ONLY         | Tables `build_configurations`, `build_selections`, `saved_builds`, `customization_*`, `vehicle_slot_options` exist; `builds.controller.ts` exposes only the compare `GET`                                                                                                                                                                                                                                              |
| 13  | Media upload                                        | IMPLEMENTED           | `media.controller.ts`, `media-upload.spec.ts` green in CI; licence endpoint                                                                                                                                                                                                                                                                                                                                            |
| 14  | Licensing system: record, check, gate               | IMPLEMENTED           | `asset_licenses` + `assets_3d` tables; `LicensesService.isApproved()` re-checks verified status, commercial use, verifier, date and evidence file instead of trusting a column; `pnpm check:licenses` PASS (28 asset files, 33 paths) **RAN HERE**; CI gate                                                                                                                                                            |
| 14b | Production approval of the 3D assets                | NOT IMPLEMENTED       | This is an approval state, not code. `docs/licenses/3d-models.json` marks `coupe`, `suv`, `test-sport-001` and `test-suv-001` as `"spike only, NOT approved for production use"` (lines 18, 42, 216, 239), and the repository has no root `LICENSE` file (`ls LICENSE LICENSE.md LICENSE.txt` → all three missing). A passing licence gate means every file has a record, not that any asset is cleared for production |
| 15  | Dataset pipeline (sources, invariants, dedupe)      | IMPLEMENTED           | CI "Dataset invariants" green; `rowcounts.py --check` → `parsed=142 named=133 spec_blocks=85 pre_d3=93 final=76` **RAN HERE**                                                                                                                                                                                                                                                                                          |
| 16  | Database schema and migrations                      | IMPLEMENTED           | 5 migrations, 64 tables; CI "Database" job green (rollback, seed, backup/restore, generated-types drift check). Constraint tests: the file has **86 calls** and **87 result rows** (86 + one row the partial-index test inserts directly); the CI job _label_ says 76, which does not match the file and is not the dataset number                                                                                     |
| 17  | Marketplace — sellers, products, listings           | NOT IMPLEMENTED       | `marketplace.module.ts` is an empty shell (verbatim comment); **0** references to `sellers`, `listings`, `products` anywhere in `apps/api/src`                                                                                                                                                                                                                                                                         |
| 18  | Marketplace — carts, orders, payments               | NOT IMPLEMENTED       | Same empty module; **0** references to `carts`, `orders`, `payments` in `apps/api/src`; no payments provider code anywhere                                                                                                                                                                                                                                                                                             |
| 19  | Marketplace schema                                  | DATABASE ONLY         | 14 tables created in `0001_baseline_v1.3.1.sql`: `sellers`, `listings`, `products`, `product_brands`, `product_categories`, `product_images`, `product_reviews`, `product_specifications`, `compatibility_records`, `carts`, `cart_items`, `orders`, `order_items`, `payments`                                                                                                                                         |
| 20  | Parts (module)                                      | NOT IMPLEMENTED       | `parts.module.ts` empty shell; admin parts page renders the `placeholder` message key                                                                                                                                                                                                                                                                                                                                  |
| 21  | Community (posts, comments, likes, follows)         | PARTIALLY IMPLEMENTED | Tables + admin moderation read/write on `community_posts` and `comments`; `community.module.ts` itself is an empty shell, so the only code path is through admin moderation                                                                                                                                                                                                                                            |
| 22  | Offline support on the measure page                 | PROTOTYPE             | `public/sw-measure.js` + `SwRegister.tsx`; no test covers it; caches every response it receives, error pages included                                                                                                                                                                                                                                                                                                  |
| 23  | Real-device performance sheet                       | UNVERIFIED            | `docs/REAL_DEVICE_SHEET.md` **READ**; the A15 row is not measured in this audit                                                                                                                                                                                                                                                                                                                                        |

## 4. Dealers and spare parts — the review the work order asked for

Every line below is answered from the migration file `packages/db/migrations/0001_baseline_v1.3.1.sql` (schema) and from a grep over `apps/api/src` and `apps/web/src` (code). Where the schema has something and the code has nothing, that is said in those words.

### 4.1 What tables exist for dealers (sellers)?

One: **`sellers`** — `id`, `user_id` (unique, so one seller per user), `display_name`, `legal_name`, `country_code`, `status` (default `'pending'`), `rating_avg`, timestamps. There is no dealer/vendor/merchant table beyond this, no seller verification document table, no payout account table and no commission table.

### 4.2 What tables exist for products?

`products` (`sku`, `mpn`, `name`, `slug`, `description`, `status` default `'draft'`, `product_brand_id`, `category_id`), plus `product_brands`, `product_categories`, `product_images`, `product_specifications` (`value_number` / `value_text` against a `definition_id`), `product_reviews`.

### 4.3 What exists for compatibility with cars?

**`compatibility_records`** — `product_id` with any of `generation_id`, `production_year_id`, `trim_id`, `vehicle_configuration_id`, `fitment_notes`, `constraints` (jsonb), `verification_status` (default `'unverified'`), `verified_by`, `verified_at`, `source_id`. This is the only fitment link between the car catalogue and products, and it carries its own verification fields. No code reads or writes it (`grep -rl compatibility_records apps/api/src` → 0 files).

### 4.4 What exists for stock and prices?

There is no inventory table and no price table. Stock and price live on the listing: **`listings`** — `seller_id`, `product_id`, `price_amount`, `currency_code`, `stock_qty`, `condition`, `status` (`draft`/…), `shipping_profile` (jsonb). There is no stock ledger, no reservation table and no price-history table, so "how many are left after an order" has no model beyond decrementing `stock_qty`.

### 4.5 What exists for cart, orders and payments?

`carts` (`user_id`, `status`), `cart_items` (`cart_id`, `listing_id`, `quantity`, `fit_checked_for`), `orders` (`order_number`, `status`, `currency_code`, `subtotal_amount`, `shipping_amount`, `tax_amount`, `total_amount`, `shipping_address` jsonb, `placed_at`), `order_items` (`order_id`, `listing_id`, `product_id`, `seller_id`, `quantity`, `unit_price_amount`), `payments` (`order_id`, `provider`, `provider_reference`, `amount`, `currency_code`, `status`). No shipments table, no refunds table, no payout table.

### 4.6 What actually exists in the backend?

Nothing for any of the above. `apps/api/src/marketplace/marketplace.module.ts` and `parts/parts.module.ts` are empty module shells whose own comment says they intentionally have no controllers or providers. Files in `apps/api/src` that mention each table: `sellers` 0, `listings` 0, `products` 0, `cart_items` 0, `orders` 0, `payments` 0, `compatibility_records` 0, `product_reviews` 0.

### 4.7 What actually exists in the frontend?

One page, `apps/web/src/app/[locale]/admin/parts/page.tsx`, which renders a heading and a placeholder notice. No product, listing, seller, cart, checkout or order page exists. The only other reference to parts in `apps/web/src` is the admin navigation entry in `admin/layout.tsx`.

### 4.8 What is missing for a multi-vendor marketplace?

In dependency order, from the schema outward:

1. **A seller lifecycle**: registration, verification documents, `status` transitions out of `'pending'`, and something that decides who may list.
2. **A product and listing API**: create/read/update for `products` and `listings`, with the SKU and slug uniqueness the schema already enforces surfaced as real errors.
3. **Fitment at the point of sale**: `compatibility_records` needs a write path and `cart_items.fit_checked_for` needs code that refuses a cart line the fitment data does not cover. Neither exists.
4. **Stock control**: a reservation or ledger so two carts cannot take the same last unit; today `listings.stock_qty` is a number nothing decrements.
5. **Money**: a payments integration (the `payments` table has `provider` and `provider_reference` but no code), tax and shipping calculation (columns exist, no logic), and refunds/payouts (no tables).
6. **Fulfilment**: no shipments table, no carrier data, `shipping_profile` is untyped jsonb with no reader.
7. **Reviews**: `product_reviews` table, no API, no moderation path (admin moderation handles posts and comments only).
8. **Admin and moderation for products and sellers**: the moderation queue's type union is `'post' | 'comment'`, so a product cannot be moderated today.
9. **Search and discovery**: no product search endpoint and no product page.

None of this was implemented, per the work order's instruction not to start Marketplace or Parts work in this task.

## Files in this audit

- `docs/management/BASELINE_AUDIT.md` — method, baseline, what was run, area-by-area findings
- `docs/management/PR_BACKLOG_REGISTER.md` — all 14 open PRs, field by field, from the API
- `docs/management/IMPLEMENTATION_STATUS.md` — this file
- `docs/management/TECHNICAL_RISKS.md` — risks with evidence and what would close each one
