# Data dictionary — the VISION Postgres schema

> **Stale — read with the register.** The per-table detail below was read
> out of PostgreSQL 16.16 after migrations `0001`–`0014` and has not been
> regenerated since; the chain now runs to `0064`
> ([migration register](../migrations-numbering.md)). Measured on
> 2026-12-31 by applying all 49 migration files (`0001`–`0064`, `0009`
> twice) to PGlite (WASM Postgres, `pg_trgm`/`unaccent` contrib, no seed):
> **92 tables, 3 views, 190 foreign keys, 1095 columns, 269 indexes,
> 44 non-internal triggers, 14 enum types** in `public`. That is a
> file-chain measurement, not a production reading and not a substitute
> for regenerating this dictionary from a real PostgreSQL 16, which
> remains an open schema item. Until then, the migrations and
> `packages/db/src/generated/db-types.ts` are the schema truth.

Every table in the schema this repository actually ships, read out of PostgreSQL, not
out of a design document. The source of truth is the migration chain and the catalogue
it produces:

- **Migrations:** `packages/db/migrations/0001_baseline_v1.3.1.sql` … `0014_contact_users.sql`,
  applied in filename order with `node-pg-migrate up --check-order false`.
- **Server:** PostgreSQL 16.16 (`Ubuntu 16.16-1.pgdg22.04+1`), a fresh database, **no seed**, so
  nothing below is a seed artefact.
- **Read from:** `information_schema` and `pg_catalog` (`pg_class`, `pg_attribute`,
  `pg_constraint`, `pg_indexes`, `pg_trigger`, `pg_proc`, `pg_enum`).

## Rights, and where they are written down

This file describes the schema. It does not decide what the project is allowed to do with a company's
data, pictures or models: `asset_licenses` holds the licence rows, and the policy is in two documents —
[company-licensing.md](company-licensing.md) for the four rights classes and what each one needs, and
[company-rights-status.md](company-rights-status.md) for the five states the company registry records
and the one decided case.

## Counts, and where the order's numbers differ

| Object                                 | Order M1 says | This schema | Difference                                                                       |
| -------------------------------------- | ------------: | ----------: | -------------------------------------------------------------------------------- |
| Tables in `public`                     |            64 |      **65** | +1: `verification_audit`, created by `0010_schema_hardening.sql`                 |
| Foreign keys in `public`               |           126 |     **132** | +6: five `verified_by` columns and one `source_id`, all added by `0010`          |
| Columns                                |             — |         608 | measured                                                                         |
| Indexes                                |             — |         171 | measured (includes the primary-key and unique indexes)                           |
| Non-FK constraints                     |             — |         134 | primary key, unique, check, exclusion                                            |
| Triggers (non-internal)                |             — |          28 | measured                                                                         |
| Functions in `public` + `vdv_internal` |             — |          58 | 23 project functions + 35 that belong to the `pg_trgm` and `unaccent` extensions |
| Enum types                             |             — |           8 | measured                                                                         |
| Views                                  |             — |           1 | `v_content_level_violations`                                                     |
| Schemas                                |             — |           2 | `public`, and `vdv_internal` (private, `0012`)                                   |

The two differing numbers are not a mistake in either place. **64 tables and 126 foreign keys
are exactly what the chain produces after `0001`–`0009`**, which is the state the order was
written against; `0010_schema_hardening.sql` then adds `verification_audit` (table 65) and six
foreign keys (`verified_by` on `engine_configurations`, `vehicle_configurations`,
`dimensions`, `vehicle_specifications` and `vehicle_slot_options`, plus `source_id` on
`vehicle_slot_options`). Measured on two fresh databases: the `0001`–`0009` chain gives 64
tables and 126 foreign keys, the full `0001`–`0012` chain gives 65 and 132. `0011` and `0012`
add no table to `public`: `0012`'s single table, `vdv_internal.approval_context`, lives in its
own schema and is listed at the end of this document.

`pgmigrations` is not counted: `node-pg-migrate` creates it to record which files ran, and it
holds no application data. This dictionary was produced by applying the SQL files directly, so
that table does not exist in the database that was read.

## How to reproduce

```bash
# on a disposable PostgreSQL 16 database (never a shared one)
pnpm --filter @gap/db migrate:up

# then, per table:
psql -tAc "select column_name, data_type, is_nullable, column_default
           from information_schema.columns
           where table_schema='public' and table_name='vehicle_configurations'
           order by ordinal_position"
psql -tAc "select conname, pg_get_constraintdef(oid) from pg_constraint
           where conrelid='public.vehicle_configurations'::regclass"
psql -tAc "select indexname, indexdef from pg_indexes
           where schemaname='public' and tablename='vehicle_configurations'"
```

The per-table sections below were generated from those same queries in one pass; the numbers
in the table above were counted from the same database in the same run.

## Enum types

Eight enum types, all in `public`. Their values are the only values those columns accept;
adding a value needs a migration.

| Type                  | Values (in order)                                                  | Used by                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `account_status`      | `pending`, `active`, `suspended`, `deleted`                        | `users.status`                                                                                                                                                                                                                                                                                                                                                             |
| `article_type`        | `news`, `article`, `guide`, `technical`                            | `articles.article_type`                                                                                                                                                                                                                                                                                                                                                    |
| `asset_kind`          | `body`, `wheel`, `part`, `interior`, `environment`, `texture_pack` | `assets_3d.kind`                                                                                                                                                                                                                                                                                                                                                           |
| `image_view`          | `exterior`, `interior`, `detail`                                   | `vehicle_images.view_type`                                                                                                                                                                                                                                                                                                                                                 |
| `order_status`        | `pending`, `paid`, `shipped`, `delivered`, `cancelled`, `refunded` | `orders.status`                                                                                                                                                                                                                                                                                                                                                            |
| `publish_status`      | `draft`, `in_review`, `published`, `archived`                      | `articles.status`, `assets_3d.status`, `customization_options.status`, `materials.status`, `media_assets.status`, `product_images.status`, `products.status`, `trims.status`, `vehicle_3d_models.status`, `vehicle_images.status`, `vehicle_models.status`                                                                                                                 |
| `verification_status` | `unverified`, `in_review`, `verified`, `rejected`, `deprecated`    | `asset_licenses.verification_status`, `compatibility_records.verification_status`, `dimensions.verification_status`, `engine_configurations.verification_status`, `vehicle_configurations.verification_status`, `vehicle_slot_options.verification_status`, `vehicle_specifications.verification_status`, `verification_audit.new_status`, `verification_audit.old_status` |
| `visibility`          | `private`, `unlisted`, `public`                                    | `community_posts.visibility`, `saved_builds.visibility`                                                                                                                                                                                                                                                                                                                    |

## The tables

One section per table, alphabetical. Column order is the physical order. `Null` is
`NOT NULL` or `NULL`; the default is shown as the server prints it. A blank note means the
column carries no comment.

### `articles`

News, articles, guides. Title, summary and body are in translations (EN and AR).

|   # | Column                  | Type                     | Null     | Default                   | Notes |
| --: | ----------------------- | ------------------------ | -------- | ------------------------- | ----- |
|   1 | `id`                    | uuid                     | NOT NULL | `gen_random_uuid()`       |       |
|   2 | `author_id`             | uuid                     | NOT NULL |                           |       |
|   3 | `article_type`          | article_type             | NOT NULL |                           |       |
|   4 | `slug`                  | character varying(200)   | NOT NULL |                           |       |
|   5 | `status`                | publish_status           | NOT NULL | `'draft'::publish_status` |       |
|   6 | `cover_asset_id`        | uuid                     | NULL     |                           |       |
|   7 | `related_generation_id` | uuid                     | NULL     |                           |       |
|   8 | `published_at`          | timestamp with time zone | NULL     |                           |       |
|   9 | `created_at`            | timestamp with time zone | NOT NULL | `now()`                   |       |
|  10 | `updated_at`            | timestamp with time zone | NOT NULL | `now()`                   |       |

Constraints:

- `articles_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `articles_slug_key` (UNIQUE) — `UNIQUE (slug)`

Foreign keys:

| Constraint                            | Columns                 | References         | On delete | On update | Deferrable |
| ------------------------------------- | ----------------------- | ------------------ | --------- | --------- | ---------- |
| `articles_author_id_fkey`             | `author_id`             | `users`(id)        | NO ACTION | NO ACTION | yes        |
| `articles_cover_asset_id_fkey`        | `cover_asset_id`        | `media_assets`(id) | NO ACTION | NO ACTION | yes        |
| `articles_related_generation_id_fkey` | `related_generation_id` | `generations`(id)  | NO ACTION | NO ACTION | yes        |

Indexes:

| Index               | Definition                                                                           |
| ------------------- | ------------------------------------------------------------------------------------ |
| `articles_pkey`     | `CREATE UNIQUE INDEX articles_pkey ON public.articles USING btree (id)`              |
| `articles_slug_key` | `CREATE UNIQUE INDEX articles_slug_key ON public.articles USING btree (slug)`        |
| `ix_article_feed`   | `CREATE INDEX ix_article_feed ON public.articles USING btree (status, published_at)` |

### `asset_licenses`

One row per licence grant for a file or dataset. A licence is APPROVED only when verification_status = verified, verified_by and verified_at are set, evidence is attached and commercial_use_allowed is true. Content with a published status must point to an approved licence (trigger trg\_\*\_license_guard). Unknown rights are stored as NULL, never guessed.

|   # | Column                    | Type                     | Null     | Default                             | Notes |
| --: | ------------------------- | ------------------------ | -------- | ----------------------------------- | ----- |
|   1 | `id`                      | uuid                     | NOT NULL | `gen_random_uuid()`                 |       |
|   2 | `license_type`            | character varying(60)    | NOT NULL |                                     |       |
|   3 | `source_url`              | character varying(500)   | NOT NULL |                                     |       |
|   4 | `source_name`             | character varying(200)   | NOT NULL |                                     |       |
|   5 | `commercial_use_allowed`  | boolean                  | NOT NULL |                                     |       |
|   6 | `modification_allowed`    | boolean                  | NULL     |                                     |       |
|   7 | `attribution_required`    | boolean                  | NULL     |                                     |       |
|   8 | `attribution_text`        | text                     | NULL     |                                     |       |
|   9 | `redistribution_allowed`  | boolean                  | NULL     |                                     |       |
|  10 | `brand_logo_rights`       | boolean                  | NULL     |                                     |       |
|  11 | `verification_status`     | verification_status      | NOT NULL | `'unverified'::verification_status` |       |
|  12 | `verified_by`             | uuid                     | NULL     |                                     |       |
|  13 | `verified_at`             | timestamp with time zone | NULL     |                                     |       |
|  14 | `evidence_media_asset_id` | uuid                     | NULL     |                                     |       |
|  15 | `notes`                   | text                     | NULL     |                                     |       |
|  16 | `created_at`              | timestamp with time zone | NOT NULL | `now()`                             |       |
|  17 | `updated_at`              | timestamp with time zone | NOT NULL | `now()`                             |       |

Constraints:

- `asset_licenses_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `ck_license_attribution_text` (CHECK) — `CHECK (((attribution_required IS DISTINCT FROM true) OR (attribution_text IS NOT NULL)))`
- `ck_license_verified_fields` (CHECK) — `CHECK (((verification_status <> 'verified'::verification_status) OR ((verified_by IS NOT NULL) AND (verified_at IS NOT NULL) AND (evidence_media_asset_id IS NOT NULL))))`

Foreign keys:

| Constraint                                    | Columns                   | References         | On delete | On update | Deferrable |
| --------------------------------------------- | ------------------------- | ------------------ | --------- | --------- | ---------- |
| `asset_licenses_evidence_media_asset_id_fkey` | `evidence_media_asset_id` | `media_assets`(id) | NO ACTION | NO ACTION | yes        |
| `asset_licenses_verified_by_fkey`             | `verified_by`             | `users`(id)        | NO ACTION | NO ACTION | yes        |

Triggers:

- `trg_asset_licenses_verification_status_audit` → `verification_status_audit()` — `trg_asset_licenses_verification_status_audit AFTER INSERT OR UPDATE OF verification_status ON public.asset_licenses FOR EACH ROW EXECUTE FUNCTION verification_status_audit()`
- `trg_license_revocation_guard` → `license_revocation_guard()` — `trg_license_revocation_guard BEFORE UPDATE ON public.asset_licenses FOR EACH ROW EXECUTE FUNCTION license_revocation_guard()`
- `trg_vdv_require_approval` → `vdv_require_approval()` — `trg_vdv_require_approval BEFORE INSERT OR UPDATE ON public.asset_licenses FOR EACH ROW EXECUTE FUNCTION vdv_require_approval()`

Indexes:

| Index                 | Definition                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------- |
| `asset_licenses_pkey` | `CREATE UNIQUE INDEX asset_licenses_pkey ON public.asset_licenses USING btree (id)`         |
| `ix_license_status`   | `CREATE INDEX ix_license_status ON public.asset_licenses USING btree (verification_status)` |
| `ix_license_type`     | `CREATE INDEX ix_license_type ON public.asset_licenses USING btree (license_type)`          |

### `assets_3d`

One row per GLB file and level of detail (LOD0 high, LOD1 mid, LOD2 low). The file itself is a media_asset in object storage.

|   # | Column                | Type                     | Null     | Default                   | Notes |
| --: | --------------------- | ------------------------ | -------- | ------------------------- | ----- |
|   1 | `id`                  | uuid                     | NOT NULL | `gen_random_uuid()`       |       |
|   2 | `vehicle_3d_model_id` | uuid                     | NULL     |                           |       |
|   3 | `kind`                | asset_kind               | NOT NULL |                           |       |
|   4 | `media_asset_id`      | uuid                     | NOT NULL |                           |       |
|   5 | `lod`                 | smallint                 | NOT NULL | `0`                       |       |
|   6 | `format`              | character varying(10)    | NOT NULL | `'glb'`                   |       |
|   7 | `compression`         | character varying(20)    | NULL     |                           |       |
|   8 | `triangle_count`      | integer                  | NULL     |                           |       |
|   9 | `file_size_bytes`     | bigint                   | NULL     |                           |       |
|  10 | `version`             | integer                  | NOT NULL | `1`                       |       |
|  11 | `license_id`          | uuid                     | NULL     |                           |       |
|  12 | `status`              | publish_status           | NOT NULL | `'draft'::publish_status` |       |
|  13 | `created_at`          | timestamp with time zone | NOT NULL | `now()`                   |       |
|  14 | `updated_at`          | timestamp with time zone | NOT NULL | `now()`                   |       |

Constraints:

- `assets_3d_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `ck_asset3d_published_has_license` (CHECK) — `CHECK (((status <> 'published'::publish_status) OR (license_id IS NOT NULL)))`

Foreign keys:

| Constraint                           | Columns               | References              | On delete | On update | Deferrable |
| ------------------------------------ | --------------------- | ----------------------- | --------- | --------- | ---------- |
| `assets_3d_license_id_fkey`          | `license_id`          | `asset_licenses`(id)    | NO ACTION | NO ACTION | yes        |
| `assets_3d_media_asset_id_fkey`      | `media_asset_id`      | `media_assets`(id)      | NO ACTION | NO ACTION | yes        |
| `assets_3d_vehicle_3d_model_id_fkey` | `vehicle_3d_model_id` | `vehicle_3d_models`(id) | NO ACTION | NO ACTION | yes        |

Triggers:

- `trg_asset3d_license_guard` → `license_guard()` — `trg_asset3d_license_guard BEFORE INSERT OR UPDATE ON public.assets_3d FOR EACH ROW EXECUTE FUNCTION license_guard()`
- `trg_assets_3d_publishable` → `assert_3d_asset_publishable()` — `trg_assets_3d_publishable BEFORE INSERT OR UPDATE OF status, license_id, compression, vehicle_3d_model_id ON public.assets_3d FOR EACH ROW EXECUTE FUNCTION assert_3d_asset_publishable()`

Indexes:

| Index                       | Definition                                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------- |
| `assets_3d_pkey`            | `CREATE UNIQUE INDEX assets_3d_pkey ON public.assets_3d USING btree (id)`                                 |
| `ix_asset3d_model_kind_lod` | `CREATE INDEX ix_asset3d_model_kind_lod ON public.assets_3d USING btree (vehicle_3d_model_id, kind, lod)` |

### `audit_logs`

Append-only log of admin and moderation changes. created_at is added below.

|   # | Column          | Type                     | Null     | Default             | Notes |
| --: | --------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`            | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `actor_user_id` | uuid                     | NULL     |                     |       |
|   3 | `action`        | character varying(60)    | NOT NULL |                     |       |
|   4 | `entity_type`   | character varying(60)    | NOT NULL |                     |       |
|   5 | `entity_id`     | uuid                     | NULL     |                     |       |
|   6 | `changes`       | jsonb                    | NULL     |                     |       |
|   7 | `ip_address`    | inet                     | NULL     |                     |       |
|   8 | `created_at`    | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `audit_logs_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                      | Columns         | References  | On delete | On update | Deferrable |
| ------------------------------- | --------------- | ----------- | --------- | --------- | ---------- |
| `audit_logs_actor_user_id_fkey` | `actor_user_id` | `users`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index             | Definition                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| `audit_logs_pkey` | `CREATE UNIQUE INDEX audit_logs_pkey ON public.audit_logs USING btree (id)`                          |
| `ix_audit_actor`  | `CREATE INDEX ix_audit_actor ON public.audit_logs USING btree (actor_user_id, created_at)`           |
| `ix_audit_entity` | `CREATE INDEX ix_audit_entity ON public.audit_logs USING btree (entity_type, entity_id, created_at)` |

### `auth_sessions`

|   # | Column        | Type                     | Null     | Default             | Notes |
| --: | ------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`          | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `user_id`     | uuid                     | NOT NULL |                     |       |
|   3 | `family_id`   | uuid                     | NOT NULL |                     |       |
|   4 | `token_hash`  | character(64)            | NOT NULL |                     |       |
|   5 | `expires_at`  | timestamp with time zone | NOT NULL |                     |       |
|   6 | `revoked_at`  | timestamp with time zone | NULL     |                     |       |
|   7 | `replaced_by` | uuid                     | NULL     |                     |       |
|   8 | `user_agent`  | character varying(300)   | NULL     |                     |       |
|   9 | `created_at`  | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `auth_sessions_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `auth_sessions_token_hash_key` (UNIQUE) — `UNIQUE (token_hash)`
- `ck_session_expiry` (CHECK) — `CHECK ((expires_at > created_at))`
- `ck_session_hash_hex` (CHECK) — `CHECK ((token_hash ~ '^[0-9a-f]{64}$'::text))`

Foreign keys:

| Constraint                       | Columns       | References          | On delete | On update | Deferrable |
| -------------------------------- | ------------- | ------------------- | --------- | --------- | ---------- |
| `auth_sessions_replaced_by_fkey` | `replaced_by` | `auth_sessions`(id) | NO ACTION | NO ACTION | no         |
| `auth_sessions_user_id_fkey`     | `user_id`     | `users`(id)         | CASCADE   | NO ACTION | no         |

Indexes:

| Index                          | Definition                                                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------- |
| `auth_sessions_pkey`           | `CREATE UNIQUE INDEX auth_sessions_pkey ON public.auth_sessions USING btree (id)`                   |
| `auth_sessions_token_hash_key` | `CREATE UNIQUE INDEX auth_sessions_token_hash_key ON public.auth_sessions USING btree (token_hash)` |
| `ix_auth_sessions_family`      | `CREATE INDEX ix_auth_sessions_family ON public.auth_sessions USING btree (family_id)`              |
| `ix_auth_sessions_user`        | `CREATE INDEX ix_auth_sessions_user ON public.auth_sessions USING btree (user_id)`                  |

### `brands`

Marketing brand under a manufacturer (Lexus under Toyota). Often 1:1 with the manufacturer.

|   # | Column            | Type                     | Null     | Default             | Notes |
| --: | ----------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`              | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `manufacturer_id` | uuid                     | NOT NULL |                     |       |
|   3 | `name`            | character varying(120)   | NOT NULL |                     |       |
|   4 | `slug`            | character varying(120)   | NOT NULL |                     |       |
|   5 | `logo_asset_id`   | uuid                     | NULL     |                     |       |
|   6 | `is_active`       | boolean                  | NOT NULL | `true`              |       |
|   7 | `created_at`      | timestamp with time zone | NOT NULL | `now()`             |       |
|   8 | `updated_at`      | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `brands_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `brands_slug_key` (UNIQUE) — `UNIQUE (slug)`

Foreign keys:

| Constraint                    | Columns           | References          | On delete | On update | Deferrable |
| ----------------------------- | ----------------- | ------------------- | --------- | --------- | ---------- |
| `brands_logo_asset_id_fkey`   | `logo_asset_id`   | `media_assets`(id)  | NO ACTION | NO ACTION | yes        |
| `brands_manufacturer_id_fkey` | `manufacturer_id` | `manufacturers`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index | Definition |
| ---------------------- | ---------------------------------------------------------------------------------------------- | --- | ---------- | --- | ----------------------------- |
| `brands_pkey` | `CREATE UNIQUE INDEX brands_pkey ON public.brands USING btree (id)` |
| `brands_slug_key` | `CREATE UNIQUE INDEX brands_slug_key ON public.brands USING btree (slug)` |
| `ix_search_brands_doc` | `CREATE INDEX ix_search_brands_doc ON public.brands USING gin (search_normalize((((name)::text |     | ' '::text) |     | (slug)::text)) gin_trgm_ops)` |
| `uq_brand_name` | `CREATE UNIQUE INDEX uq_brand_name ON public.brands USING btree (manufacturer_id, name)` |

### `build_configurations`

Immutable snapshot per save. Latest = highest version_no.

|   # | Column           | Type                     | Null     | Default             | Notes |
| --: | ---------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`             | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `saved_build_id` | uuid                     | NOT NULL |                     |       |
|   3 | `version_no`     | integer                  | NOT NULL |                     |       |
|   4 | `config_json`    | jsonb                    | NOT NULL |                     |       |
|   5 | `schema_version` | integer                  | NOT NULL | `1`                 |       |
|   6 | `created_at`     | timestamp with time zone | NOT NULL | `now()`             |       |
|   7 | `updated_at`     | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `build_configurations_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                                 | Columns          | References         | On delete | On update | Deferrable |
| ------------------------------------------ | ---------------- | ------------------ | --------- | --------- | ---------- |
| `build_configurations_saved_build_id_fkey` | `saved_build_id` | `saved_builds`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                       | Definition                                                                                                     |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `build_configurations_pkey` | `CREATE UNIQUE INDEX build_configurations_pkey ON public.build_configurations USING btree (id)`                |
| `uq_build_version`          | `CREATE UNIQUE INDEX uq_build_version ON public.build_configurations USING btree (saved_build_id, version_no)` |

### `build_selections`

Queryable copy of what config_json chose, so builds that use part X is fast.

|   # | Column                   | Type                     | Null     | Default             | Notes |
| --: | ------------------------ | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`                     | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `build_configuration_id` | uuid                     | NOT NULL |                     |       |
|   3 | `slot_id`                | uuid                     | NOT NULL |                     |       |
|   4 | `option_id`              | uuid                     | NOT NULL |                     |       |
|   5 | `material_id`            | uuid                     | NULL     |                     |       |
|   6 | `created_at`             | timestamp with time zone | NOT NULL | `now()`             |       |
|   7 | `updated_at`             | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `build_selections_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                                     | Columns                  | References                        | On delete | On update | Deferrable |
| ---------------------------------------------- | ------------------------ | --------------------------------- | --------- | --------- | ---------- |
| `build_selections_build_configuration_id_fkey` | `build_configuration_id` | `build_configurations`(id)        | NO ACTION | NO ACTION | yes        |
| `build_selections_material_id_fkey`            | `material_id`            | `materials`(id)                   | NO ACTION | NO ACTION | yes        |
| `build_selections_option_id_fkey`              | `option_id`              | `customization_options`(id)       | NO ACTION | NO ACTION | yes        |
| `build_selections_slot_id_fkey`                | `slot_id`                | `vehicle_customization_slots`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                   | Definition                                                                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `build_selections_pkey` | `CREATE UNIQUE INDEX build_selections_pkey ON public.build_selections USING btree (id)`                                      |
| `ix_bsel_option`        | `CREATE INDEX ix_bsel_option ON public.build_selections USING btree (option_id)`                                             |
| `uq_build_selection`    | `CREATE UNIQUE INDEX uq_build_selection ON public.build_selections USING btree (build_configuration_id, slot_id, option_id)` |

### `camera_presets`

Standard 3: named camera positions per 3D model, interior presets included, so the studio can offer an inspectable interior instead of one fixed orbit camera.

|   # | Column                | Type                     | Null     | Default             | Notes |
| --: | --------------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`                  | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `vehicle_3d_model_id` | uuid                     | NOT NULL |                     |       |
|   3 | `code`                | character varying(40)    | NOT NULL |                     |       |
|   4 | `kind`                | character varying(10)    | NOT NULL |                     |       |
|   5 | `position`            | jsonb                    | NOT NULL |                     |       |
|   6 | `target`              | jsonb                    | NOT NULL |                     |       |
|   7 | `fov`                 | numeric(4,1)             | NOT NULL | `40`                |       |
|   8 | `sort_order`          | smallint                 | NOT NULL | `0`                 |       |
|   9 | `created_at`          | timestamp with time zone | NOT NULL | `now()`             |       |
|  10 | `updated_at`          | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `camera_presets_kind_check` (CHECK) — `CHECK (((kind)::text = ANY ((ARRAY['exterior'::character varying, 'interior'::character varying])::text[])))`
- `camera_presets_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `ck_camera_presets_fov` (CHECK) — `CHECK (((fov > (0)::numeric) AND (fov < (180)::numeric)))`
- `ck_camera_presets_position` (CHECK) — `CHECK ((jsonb_array_length("position") = 3))`
- `ck_camera_presets_target` (CHECK) — `CHECK ((jsonb_array_length(target) = 3))`
- `uq_camera_presets_model_code` (UNIQUE) — `UNIQUE (vehicle_3d_model_id, code)`

Foreign keys:

| Constraint                                | Columns               | References              | On delete | On update | Deferrable |
| ----------------------------------------- | --------------------- | ----------------------- | --------- | --------- | ---------- |
| `camera_presets_vehicle_3d_model_id_fkey` | `vehicle_3d_model_id` | `vehicle_3d_models`(id) | CASCADE   | NO ACTION | no         |

Indexes:

| Index                          | Definition                                                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `camera_presets_pkey`          | `CREATE UNIQUE INDEX camera_presets_pkey ON public.camera_presets USING btree (id)`                                      |
| `ix_camera_presets_model_kind` | `CREATE INDEX ix_camera_presets_model_kind ON public.camera_presets USING btree (vehicle_3d_model_id, kind, sort_order)` |
| `uq_camera_presets_model_code` | `CREATE UNIQUE INDEX uq_camera_presets_model_code ON public.camera_presets USING btree (vehicle_3d_model_id, code)`      |

### `cart_items`

fit_checked_for records the vehicle the fitment was verified against at add time. Re-checked at checkout.

|   # | Column            | Type                     | Null     | Default             | Notes |
| --: | ----------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`              | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `cart_id`         | uuid                     | NOT NULL |                     |       |
|   3 | `listing_id`      | uuid                     | NOT NULL |                     |       |
|   4 | `quantity`        | integer                  | NOT NULL | `1`                 |       |
|   5 | `fit_checked_for` | uuid                     | NULL     |                     |       |
|   6 | `created_at`      | timestamp with time zone | NOT NULL | `now()`             |       |
|   7 | `updated_at`      | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `cart_items_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                        | Columns           | References                   | On delete | On update | Deferrable |
| --------------------------------- | ----------------- | ---------------------------- | --------- | --------- | ---------- |
| `cart_items_cart_id_fkey`         | `cart_id`         | `carts`(id)                  | NO ACTION | NO ACTION | yes        |
| `cart_items_fit_checked_for_fkey` | `fit_checked_for` | `vehicle_configurations`(id) | NO ACTION | NO ACTION | yes        |
| `cart_items_listing_id_fkey`      | `listing_id`      | `listings`(id)               | NO ACTION | NO ACTION | yes        |

Indexes:

| Index             | Definition                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------- |
| `cart_items_pkey` | `CREATE UNIQUE INDEX cart_items_pkey ON public.cart_items USING btree (id)`               |
| `uq_cart_item`    | `CREATE UNIQUE INDEX uq_cart_item ON public.cart_items USING btree (cart_id, listing_id)` |

### `carts`

|   # | Column       | Type                     | Null     | Default             | Notes |
| --: | ------------ | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`         | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `user_id`    | uuid                     | NOT NULL |                     |       |
|   3 | `status`     | character varying(15)    | NOT NULL | `'open'`            |       |
|   4 | `created_at` | timestamp with time zone | NOT NULL | `now()`             |       |
|   5 | `updated_at` | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `carts_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint           | Columns   | References  | On delete | On update | Deferrable |
| -------------------- | --------- | ----------- | --------- | --------- | ---------- |
| `carts_user_id_fkey` | `user_id` | `users`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                 | Definition                                                                       |
| --------------------- | -------------------------------------------------------------------------------- |
| `carts_pkey`          | `CREATE UNIQUE INDEX carts_pkey ON public.carts USING btree (id)`                |
| `ix_cart_user_status` | `CREATE INDEX ix_cart_user_status ON public.carts USING btree (user_id, status)` |

### `comments`

|   # | Column              | Type                     | Null     | Default             | Notes |
| --: | ------------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`                | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `post_id`           | uuid                     | NOT NULL |                     |       |
|   3 | `user_id`           | uuid                     | NOT NULL |                     |       |
|   4 | `parent_comment_id` | uuid                     | NULL     |                     |       |
|   5 | `body`              | text                     | NOT NULL |                     |       |
|   6 | `status`            | character varying(15)    | NOT NULL | `'published'`       |       |
|   7 | `created_at`        | timestamp with time zone | NOT NULL | `now()`             |       |
|   8 | `updated_at`        | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `comments_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                        | Columns             | References            | On delete | On update | Deferrable |
| --------------------------------- | ------------------- | --------------------- | --------- | --------- | ---------- |
| `comments_parent_comment_id_fkey` | `parent_comment_id` | `comments`(id)        | NO ACTION | NO ACTION | yes        |
| `comments_post_id_fkey`           | `post_id`           | `community_posts`(id) | NO ACTION | NO ACTION | yes        |
| `comments_user_id_fkey`           | `user_id`           | `users`(id)           | NO ACTION | NO ACTION | yes        |

Indexes:

| Index             | Definition                                                                          |
| ----------------- | ----------------------------------------------------------------------------------- |
| `comments_pkey`   | `CREATE UNIQUE INDEX comments_pkey ON public.comments USING btree (id)`             |
| `ix_comment_post` | `CREATE INDEX ix_comment_post ON public.comments USING btree (post_id, created_at)` |

### `community_posts`

|   # | Column           | Type                     | Null     | Default                | Notes |
| --: | ---------------- | ------------------------ | -------- | ---------------------- | ----- |
|   1 | `id`             | uuid                     | NOT NULL | `gen_random_uuid()`    |       |
|   2 | `user_id`        | uuid                     | NOT NULL |                        |       |
|   3 | `post_type`      | character varying(20)    | NOT NULL |                        |       |
|   4 | `title`          | character varying(200)   | NULL     |                        |       |
|   5 | `body`           | text                     | NULL     |                        |       |
|   6 | `saved_build_id` | uuid                     | NULL     |                        |       |
|   7 | `visibility`     | visibility               | NOT NULL | `'public'::visibility` |       |
|   8 | `status`         | character varying(15)    | NOT NULL | `'published'`          |       |
|   9 | `created_at`     | timestamp with time zone | NOT NULL | `now()`                |       |
|  10 | `updated_at`     | timestamp with time zone | NOT NULL | `now()`                |       |

Constraints:

- `community_posts_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                            | Columns          | References         | On delete | On update | Deferrable |
| ------------------------------------- | ---------------- | ------------------ | --------- | --------- | ---------- |
| `community_posts_saved_build_id_fkey` | `saved_build_id` | `saved_builds`(id) | NO ACTION | NO ACTION | yes        |
| `community_posts_user_id_fkey`        | `user_id`        | `users`(id)        | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                  | Definition                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------- |
| `community_posts_pkey` | `CREATE UNIQUE INDEX community_posts_pkey ON public.community_posts USING btree (id)`   |
| `ix_post_feed`         | `CREATE INDEX ix_post_feed ON public.community_posts USING btree (status, created_at)`  |
| `ix_post_user`         | `CREATE INDEX ix_post_user ON public.community_posts USING btree (user_id, created_at)` |

### `compatibility_records`

Fitment. CHECK exactly one scope column (generation, year, trim or configuration) is set. Only rows with verification_status = verified are ever shown as compatible. Partial index ix_compat_verified_only (WHERE verification_status = verified) is created in the constraints SQL.

|   # | Column                     | Type                     | Null     | Default                             | Notes |
| --: | -------------------------- | ------------------------ | -------- | ----------------------------------- | ----- |
|   1 | `id`                       | uuid                     | NOT NULL | `gen_random_uuid()`                 |       |
|   2 | `product_id`               | uuid                     | NOT NULL |                                     |       |
|   3 | `generation_id`            | uuid                     | NULL     |                                     |       |
|   4 | `production_year_id`       | uuid                     | NULL     |                                     |       |
|   5 | `trim_id`                  | uuid                     | NULL     |                                     |       |
|   6 | `vehicle_configuration_id` | uuid                     | NULL     |                                     |       |
|   7 | `fitment_notes`            | text                     | NULL     |                                     |       |
|   8 | `constraints`              | jsonb                    | NULL     |                                     |       |
|   9 | `verification_status`      | verification_status      | NOT NULL | `'unverified'::verification_status` |       |
|  10 | `verified_by`              | uuid                     | NULL     |                                     |       |
|  11 | `verified_at`              | timestamp with time zone | NULL     |                                     |       |
|  12 | `source_id`                | uuid                     | NULL     |                                     |       |
|  13 | `created_at`               | timestamp with time zone | NOT NULL | `now()`                             |       |
|  14 | `updated_at`               | timestamp with time zone | NOT NULL | `now()`                             |       |

Constraints:

- `ck_compat_exactly_one_scope` (CHECK) — `CHECK (((((((generation_id IS NOT NULL))::integer + ((production_year_id IS NOT NULL))::integer) + ((trim_id IS NOT NULL))::integer) + ((vehicle_configuration_id IS NOT NULL))::integer) = 1))`
- `ck_compat_verified_fields` (CHECK) — `CHECK (((verification_status <> 'verified'::verification_status) OR ((verified_by IS NOT NULL) AND (verified_at IS NOT NULL))))`
- `compatibility_records_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                                            | Columns                    | References                   | On delete | On update | Deferrable |
| ----------------------------------------------------- | -------------------------- | ---------------------------- | --------- | --------- | ---------- |
| `compatibility_records_generation_id_fkey`            | `generation_id`            | `generations`(id)            | NO ACTION | NO ACTION | yes        |
| `compatibility_records_product_id_fkey`               | `product_id`               | `products`(id)               | NO ACTION | NO ACTION | yes        |
| `compatibility_records_production_year_id_fkey`       | `production_year_id`       | `production_years`(id)       | NO ACTION | NO ACTION | yes        |
| `compatibility_records_source_id_fkey`                | `source_id`                | `data_sources`(id)           | NO ACTION | NO ACTION | yes        |
| `compatibility_records_trim_id_fkey`                  | `trim_id`                  | `trims`(id)                  | NO ACTION | NO ACTION | yes        |
| `compatibility_records_vehicle_configuration_id_fkey` | `vehicle_configuration_id` | `vehicle_configurations`(id) | NO ACTION | NO ACTION | yes        |
| `compatibility_records_verified_by_fkey`              | `verified_by`              | `users`(id)                  | NO ACTION | NO ACTION | yes        |

Triggers:

- `trg_compat_record_stays_offered` → `assert_compat_record_stays_offered()` — `trg_compat_record_stays_offered BEFORE DELETE OR UPDATE OF verification_status ON public.compatibility_records FOR EACH ROW EXECUTE FUNCTION assert_compat_record_stays_offered()`
- `trg_compatibility_records_verification_status_audit` → `verification_status_audit()` — `trg_compatibility_records_verification_status_audit AFTER INSERT OR UPDATE OF verification_status ON public.compatibility_records FOR EACH ROW EXECUTE FUNCTION verification_status_audit()`
- `trg_vdv_require_approval` → `vdv_require_approval()` — `trg_vdv_require_approval BEFORE INSERT OR UPDATE ON public.compatibility_records FOR EACH ROW EXECUTE FUNCTION vdv_require_approval()`

Indexes:

| Index                        | Definition                                                                                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `compatibility_records_pkey` | `CREATE UNIQUE INDEX compatibility_records_pkey ON public.compatibility_records USING btree (id)`                                                             |
| `ix_compat_generation`       | `CREATE INDEX ix_compat_generation ON public.compatibility_records USING btree (generation_id)`                                                               |
| `ix_compat_product`          | `CREATE INDEX ix_compat_product ON public.compatibility_records USING btree (product_id)`                                                                     |
| `ix_compat_vcfg`             | `CREATE INDEX ix_compat_vcfg ON public.compatibility_records USING btree (vehicle_configuration_id)`                                                          |
| `ix_compat_verified_only`    | `CREATE INDEX ix_compat_verified_only ON public.compatibility_records USING btree (product_id) WHERE (verification_status = 'verified'::verification_status)` |

### `competition_entries`

|   # | Column           | Type                     | Null     | Default             | Notes |
| --: | ---------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`             | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `competition_id` | uuid                     | NOT NULL |                     |       |
|   3 | `saved_build_id` | uuid                     | NOT NULL |                     |       |
|   4 | `user_id`        | uuid                     | NOT NULL |                     |       |
|   5 | `vote_count`     | integer                  | NOT NULL | `0`                 |       |
|   6 | `created_at`     | timestamp with time zone | NOT NULL | `now()`             |       |
|   7 | `updated_at`     | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `competition_entries_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                                | Columns          | References         | On delete | On update | Deferrable |
| ----------------------------------------- | ---------------- | ------------------ | --------- | --------- | ---------- |
| `competition_entries_competition_id_fkey` | `competition_id` | `competitions`(id) | NO ACTION | NO ACTION | yes        |
| `competition_entries_saved_build_id_fkey` | `saved_build_id` | `saved_builds`(id) | NO ACTION | NO ACTION | yes        |
| `competition_entries_user_id_fkey`        | `user_id`        | `users`(id)        | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                      | Definition                                                                                                |
| -------------------------- | --------------------------------------------------------------------------------------------------------- |
| `competition_entries_pkey` | `CREATE UNIQUE INDEX competition_entries_pkey ON public.competition_entries USING btree (id)`             |
| `uq_entry`                 | `CREATE UNIQUE INDEX uq_entry ON public.competition_entries USING btree (competition_id, saved_build_id)` |

### `competitions`

Customization competitions. CHECK ends_at \> starts_at.

|   # | Column       | Type                     | Null     | Default             | Notes |
| --: | ------------ | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`         | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `title`      | character varying(200)   | NOT NULL |                     |       |
|   3 | `rules`      | text                     | NULL     |                     |       |
|   4 | `starts_at`  | timestamp with time zone | NOT NULL |                     |       |
|   5 | `ends_at`    | timestamp with time zone | NOT NULL |                     |       |
|   6 | `status`     | character varying(15)    | NOT NULL | `'draft'`           |       |
|   7 | `created_at` | timestamp with time zone | NOT NULL | `now()`             |       |
|   8 | `updated_at` | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `ck_competition_dates` (CHECK) — `CHECK ((ends_at > starts_at))`
- `competitions_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Indexes:

| Index               | Definition                                                                      |
| ------------------- | ------------------------------------------------------------------------------- |
| `competitions_pkey` | `CREATE UNIQUE INDEX competitions_pkey ON public.competitions USING btree (id)` |

### `content_levels`

Lookup for vehicle_configurations.content_level. 1 Info only, 2 Detailed data plus photos, 3 3D view-only, 4 Customizable 3D, 5 Full professional model. Level 2 or higher requires a published vehicle image with an approved licence. Level 3 or higher also requires a published 3D model with an approved licence (trigger trg_vcfg_level_guard).

|   # | Column                      | Type                     | Null     | Default | Notes |
| --: | --------------------------- | ------------------------ | -------- | ------- | ----- |
|   1 | `level`                     | smallint                 | NOT NULL |         |       |
|   2 | `code`                      | character varying(30)    | NOT NULL |         |       |
|   3 | `name`                      | character varying(80)    | NOT NULL |         |       |
|   4 | `description`               | text                     | NOT NULL |         |       |
|   5 | `requires_approved_license` | boolean                  | NOT NULL | `false` |       |
|   6 | `created_at`                | timestamp with time zone | NOT NULL | `now()` |       |
|   7 | `updated_at`                | timestamp with time zone | NOT NULL | `now()` |       |

Constraints:

- `content_levels_code_key` (UNIQUE) — `UNIQUE (code)`
- `content_levels_pkey` (PRIMARY KEY) — `PRIMARY KEY (level)`

Indexes:

| Index                     | Definition                                                                                |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `content_levels_code_key` | `CREATE UNIQUE INDEX content_levels_code_key ON public.content_levels USING btree (code)` |
| `content_levels_pkey`     | `CREATE UNIQUE INDEX content_levels_pkey ON public.content_levels USING btree (level)`    |

### `customization_categories`

Tree: Exterior \> Wheels, Interior \> Seats, Camera, Environment. area is exterior, interior, camera or environment.

|   # | Column           | Type                     | Null     | Default             | Notes |
| --: | ---------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`             | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `parent_id`      | uuid                     | NULL     |                     |       |
|   3 | `code`           | character varying(60)    | NOT NULL |                     |       |
|   4 | `name`           | character varying(120)   | NOT NULL |                     |       |
|   5 | `area`           | character varying(20)    | NOT NULL |                     |       |
|   6 | `selection_mode` | character varying(10)    | NOT NULL | `'single'`          |       |
|   7 | `sort_order`     | smallint                 | NULL     | `0`                 |       |
|   8 | `created_at`     | timestamp with time zone | NOT NULL | `now()`             |       |
|   9 | `updated_at`     | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `customization_categories_code_key` (UNIQUE) — `UNIQUE (code)`
- `customization_categories_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                                | Columns     | References                     | On delete | On update | Deferrable |
| ----------------------------------------- | ----------- | ------------------------------ | --------- | --------- | ---------- |
| `customization_categories_parent_id_fkey` | `parent_id` | `customization_categories`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                               | Definition                                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `customization_categories_code_key` | `CREATE UNIQUE INDEX customization_categories_code_key ON public.customization_categories USING btree (code)` |
| `customization_categories_pkey`     | `CREATE UNIQUE INDEX customization_categories_pkey ON public.customization_categories USING btree (id)`       |

### `customization_options`

A choosable option. option_type is material, part or parameter. CHECK the matching reference is set. product_id links a part to a real purchasable product.

|   # | Column           | Type                     | Null     | Default                   | Notes |
| --: | ---------------- | ------------------------ | -------- | ------------------------- | ----- |
|   1 | `id`             | uuid                     | NOT NULL | `gen_random_uuid()`       |       |
|   2 | `category_id`    | uuid                     | NOT NULL |                           |       |
|   3 | `code`           | character varying(80)    | NOT NULL |                           |       |
|   4 | `name`           | character varying(160)   | NOT NULL |                           |       |
|   5 | `option_type`    | character varying(15)    | NOT NULL |                           |       |
|   6 | `material_id`    | uuid                     | NULL     |                           |       |
|   7 | `asset_3d_id`    | uuid                     | NULL     |                           |       |
|   8 | `product_id`     | uuid                     | NULL     |                           |       |
|   9 | `parameter_data` | jsonb                    | NULL     |                           |       |
|  10 | `status`         | publish_status           | NOT NULL | `'draft'::publish_status` |       |
|  11 | `created_at`     | timestamp with time zone | NOT NULL | `now()`                   |       |
|  12 | `updated_at`     | timestamp with time zone | NOT NULL | `now()`                   |       |

Constraints:

- `ck_option_reference_matches_type` (CHECK) — `CHECK (((((option_type)::text = 'material'::text) AND (material_id IS NOT NULL) AND (asset_3d_id IS NULL) AND (parameter_data IS NULL)) OR (((option_type)::text = 'part'::text) AND (asset_3d_id IS NOT NULL) AND (material_id IS NULL) AND (parameter_data IS NULL)) OR (((option_type)::text = 'parameter'::text) AND (parameter_data IS NOT NULL) AND (material_id IS NULL) AND (asset_3d_id IS NULL))))`
- `ck_option_type_values` (CHECK) — `CHECK (((option_type)::text = ANY ((ARRAY['material'::character varying, 'part'::character varying, 'parameter'::character varying])::text[])))`
- `customization_options_code_key` (UNIQUE) — `UNIQUE (code)`
- `customization_options_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                               | Columns       | References                     | On delete | On update | Deferrable |
| ---------------------------------------- | ------------- | ------------------------------ | --------- | --------- | ---------- |
| `customization_options_asset_3d_id_fkey` | `asset_3d_id` | `assets_3d`(id)                | NO ACTION | NO ACTION | yes        |
| `customization_options_category_id_fkey` | `category_id` | `customization_categories`(id) | NO ACTION | NO ACTION | yes        |
| `customization_options_material_id_fkey` | `material_id` | `materials`(id)                | NO ACTION | NO ACTION | yes        |
| `customization_options_product_id_fkey`  | `product_id`  | `products`(id)                 | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                            | Definition                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `customization_options_code_key` | `CREATE UNIQUE INDEX customization_options_code_key ON public.customization_options USING btree (code)` |
| `customization_options_pkey`     | `CREATE UNIQUE INDEX customization_options_pkey ON public.customization_options USING btree (id)`       |

### `data_sources`

Where a fact came from. Referenced by every verifiable record so verified always has provenance. Licence terms are NOT stored here as free text: link asset_licenses through license_id.

|   # | Column         | Type                     | Null     | Default             | Notes |
| --: | -------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`           | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `name`         | character varying(200)   | NOT NULL |                     |       |
|   3 | `url`          | character varying(500)   | NOT NULL |                     |       |
|   4 | `license_id`   | uuid                     | NULL     |                     |       |
|   5 | `retrieved_at` | date                     | NULL     |                     |       |
|   6 | `notes`        | text                     | NULL     |                     |       |
|   7 | `created_at`   | timestamp with time zone | NOT NULL | `now()`             |       |
|   8 | `updated_at`   | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `data_sources_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `uq_data_sources_url` (UNIQUE) — `UNIQUE (url)`

Foreign keys:

| Constraint                     | Columns      | References           | On delete | On update | Deferrable |
| ------------------------------ | ------------ | -------------------- | --------- | --------- | ---------- |
| `data_sources_license_id_fkey` | `license_id` | `asset_licenses`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                 | Definition                                                                         |
| --------------------- | ---------------------------------------------------------------------------------- |
| `data_sources_pkey`   | `CREATE UNIQUE INDEX data_sources_pkey ON public.data_sources USING btree (id)`    |
| `uq_data_sources_url` | `CREATE UNIQUE INDEX uq_data_sources_url ON public.data_sources USING btree (url)` |

### `dimensions`

Physical size and weight. One row per vehicle configuration.

|   # | Column                     | Type                     | Null     | Default                             | Notes |
| --: | -------------------------- | ------------------------ | -------- | ----------------------------------- | ----- |
|   1 | `id`                       | uuid                     | NOT NULL | `gen_random_uuid()`                 |       |
|   2 | `vehicle_configuration_id` | uuid                     | NOT NULL |                                     |       |
|   3 | `length_mm`                | integer                  | NULL     |                                     |       |
|   4 | `width_mm`                 | integer                  | NULL     |                                     |       |
|   5 | `height_mm`                | integer                  | NULL     |                                     |       |
|   6 | `wheelbase_mm`             | integer                  | NULL     |                                     |       |
|   7 | `front_track_mm`           | integer                  | NULL     |                                     |       |
|   8 | `rear_track_mm`            | integer                  | NULL     |                                     |       |
|   9 | `ground_clearance_mm`      | integer                  | NULL     |                                     |       |
|  10 | `curb_weight_kg`           | integer                  | NULL     |                                     |       |
|  11 | `gross_weight_kg`          | integer                  | NULL     |                                     |       |
|  12 | `cargo_volume_l`           | integer                  | NULL     |                                     |       |
|  13 | `fuel_tank_l`              | numeric(5,1)             | NULL     |                                     |       |
|  14 | `verification_status`      | verification_status      | NOT NULL | `'unverified'::verification_status` |       |
|  15 | `source_id`                | uuid                     | NULL     |                                     |       |
|  16 | `created_at`               | timestamp with time zone | NOT NULL | `now()`                             |       |
|  17 | `updated_at`               | timestamp with time zone | NOT NULL | `now()`                             |       |
|  18 | `verified_by`              | uuid                     | NULL     |                                     |       |
|  19 | `verified_at`              | timestamp with time zone | NULL     |                                     |       |

Constraints:

- `ck_dimensions_verified_fields` (CHECK) — `CHECK (((verification_status <> 'verified'::verification_status) OR ((verified_by IS NOT NULL) AND (verified_at IS NOT NULL)))) NOT VALID`
- `dimensions_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `dimensions_vehicle_configuration_id_key` (UNIQUE) — `UNIQUE (vehicle_configuration_id)`

Foreign keys:

| Constraint                                 | Columns                    | References                   | On delete | On update | Deferrable |
| ------------------------------------------ | -------------------------- | ---------------------------- | --------- | --------- | ---------- |
| `dimensions_source_id_fkey`                | `source_id`                | `data_sources`(id)           | NO ACTION | NO ACTION | yes        |
| `dimensions_vehicle_configuration_id_fkey` | `vehicle_configuration_id` | `vehicle_configurations`(id) | NO ACTION | NO ACTION | yes        |
| `dimensions_verified_by_fkey`              | `verified_by`              | `users`(id)                  | NO ACTION | NO ACTION | yes        |

Triggers:

- `trg_dimensions_verification_status_audit` → `verification_status_audit()` — `trg_dimensions_verification_status_audit AFTER INSERT OR UPDATE OF verification_status ON public.dimensions FOR EACH ROW EXECUTE FUNCTION verification_status_audit()`
- `trg_vdv_require_approval` → `vdv_require_approval()` — `trg_vdv_require_approval BEFORE INSERT OR UPDATE ON public.dimensions FOR EACH ROW EXECUTE FUNCTION vdv_require_approval()`

Indexes:

| Index                                     | Definition                                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `dimensions_pkey`                         | `CREATE UNIQUE INDEX dimensions_pkey ON public.dimensions USING btree (id)`                                               |
| `dimensions_vehicle_configuration_id_key` | `CREATE UNIQUE INDEX dimensions_vehicle_configuration_id_key ON public.dimensions USING btree (vehicle_configuration_id)` |

### `drivetrains`

FWD, RWD, AWD, 4WD.

|   # | Column       | Type                     | Null     | Default             | Notes |
| --: | ------------ | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`         | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `code`       | character varying(10)    | NOT NULL |                     |       |
|   3 | `name`       | character varying(60)    | NOT NULL |                     |       |
|   4 | `created_at` | timestamp with time zone | NOT NULL | `now()`             |       |
|   5 | `updated_at` | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `drivetrains_code_key` (UNIQUE) — `UNIQUE (code)`
- `drivetrains_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Indexes:

| Index                  | Definition                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------- |
| `drivetrains_code_key` | `CREATE UNIQUE INDEX drivetrains_code_key ON public.drivetrains USING btree (code)` |
| `drivetrains_pkey`     | `CREATE UNIQUE INDEX drivetrains_pkey ON public.drivetrains USING btree (id)`       |

### `engine_configurations`

A tune of an engine (power, torque). Horsepower and torque belong here, not on the model.

|   # | Column                | Type                     | Null     | Default                             | Notes |
| --: | --------------------- | ------------------------ | -------- | ----------------------------------- | ----- |
|   1 | `id`                  | uuid                     | NOT NULL | `gen_random_uuid()`                 |       |
|   2 | `engine_id`           | uuid                     | NOT NULL |                                     |       |
|   3 | `name`                | character varying(120)   | NULL     |                                     |       |
|   4 | `power_hp`            | numeric(6,1)             | NULL     |                                     |       |
|   5 | `power_kw`            | numeric(6,1)             | NULL     |                                     |       |
|   6 | `torque_nm`           | numeric(6,1)             | NULL     |                                     |       |
|   7 | `max_rpm`             | integer                  | NULL     |                                     |       |
|   8 | `emissions_standard`  | character varying(30)    | NULL     |                                     |       |
|   9 | `electrification`     | character varying(20)    | NULL     |                                     |       |
|  10 | `verification_status` | verification_status      | NOT NULL | `'unverified'::verification_status` |       |
|  11 | `source_id`           | uuid                     | NULL     |                                     |       |
|  12 | `created_at`          | timestamp with time zone | NOT NULL | `now()`                             |       |
|  13 | `updated_at`          | timestamp with time zone | NOT NULL | `now()`                             |       |
|  14 | `verified_by`         | uuid                     | NULL     |                                     |       |
|  15 | `verified_at`         | timestamp with time zone | NULL     |                                     |       |

Constraints:

- `ck_engine_configurations_verified_fields` (CHECK) — `CHECK (((verification_status <> 'verified'::verification_status) OR ((verified_by IS NOT NULL) AND (verified_at IS NOT NULL)))) NOT VALID`
- `engine_configurations_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                               | Columns       | References         | On delete | On update | Deferrable |
| ---------------------------------------- | ------------- | ------------------ | --------- | --------- | ---------- |
| `engine_configurations_engine_id_fkey`   | `engine_id`   | `engines`(id)      | NO ACTION | NO ACTION | yes        |
| `engine_configurations_source_id_fkey`   | `source_id`   | `data_sources`(id) | NO ACTION | NO ACTION | yes        |
| `engine_configurations_verified_by_fkey` | `verified_by` | `users`(id)        | NO ACTION | NO ACTION | yes        |

Triggers:

- `trg_engine_configurations_verification_status_audit` → `verification_status_audit()` — `trg_engine_configurations_verification_status_audit AFTER INSERT OR UPDATE OF verification_status ON public.engine_configurations FOR EACH ROW EXECUTE FUNCTION verification_status_audit()`
- `trg_vdv_require_approval` → `vdv_require_approval()` — `trg_vdv_require_approval BEFORE INSERT OR UPDATE ON public.engine_configurations FOR EACH ROW EXECUTE FUNCTION vdv_require_approval()`

Indexes:

| Index                        | Definition                                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------- |
| `engine_configurations_pkey` | `CREATE UNIQUE INDEX engine_configurations_pkey ON public.engine_configurations USING btree (id)` |
| `ix_engcfg_engine`           | `CREATE INDEX ix_engcfg_engine ON public.engine_configurations USING btree (engine_id)`           |

### `engines`

Physical engine family (S58). Capacity lives here. Output varies by tune, see engine_configurations.

|   # | Column            | Type                     | Null     | Default             | Notes                                                                                                      |
| --: | ----------------- | ------------------------ | -------- | ------------------- | ---------------------------------------------------------------------------------------------------------- |
|   1 | `id`              | uuid                     | NOT NULL | `gen_random_uuid()` |                                                                                                            |
|   2 | `manufacturer_id` | uuid                     | NULL     |                     |                                                                                                            |
|   3 | `engine_code`     | character varying(40)    | NULL     |                     | The factory code as the source states it, or NULL when no source does; never empty, never generated (0051) |
|   4 | `name`            | character varying(120)   | NULL     |                     |                                                                                                            |
|   5 | `layout`          | character varying(30)    | NULL     |                     |                                                                                                            |
|   6 | `cylinders`       | smallint                 | NULL     |                     |                                                                                                            |
|   7 | `displacement_cc` | integer                  | NULL     |                     |                                                                                                            |
|   8 | `aspiration`      | character varying(30)    | NULL     |                     |                                                                                                            |
|   9 | `fuel_type`       | character varying(30)    | NULL     |                     |                                                                                                            |
|  10 | `created_at`      | timestamp with time zone | NOT NULL | `now()`             |                                                                                                            |
|  11 | `updated_at`      | timestamp with time zone | NOT NULL | `now()`             |                                                                                                            |
|  12 | `import_key`      | character varying(120)   | NULL     |                     | The importing catalogue's own identity for the row; not an OEM code, never displayed (0051)                |

Constraints:

- `engines_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `ck_engines_engine_code_not_blank` (CHECK) — `CHECK (engine_code IS NULL OR btrim(engine_code) <> '')` (0051)

Foreign keys:

| Constraint                     | Columns           | References          | On delete | On update | Deferrable |
| ------------------------------ | ----------------- | ------------------- | --------- | --------- | ---------- |
| `engines_manufacturer_id_fkey` | `manufacturer_id` | `manufacturers`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                  | Definition                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------- |
| `engines_pkey`         | `CREATE UNIQUE INDEX engines_pkey ON public.engines USING btree (id)`                             |
| `uq_engine_code`       | `CREATE UNIQUE INDEX uq_engine_code ON public.engines USING btree (manufacturer_id, engine_code)` |
| `uq_engine_import_key` | `CREATE UNIQUE INDEX uq_engine_import_key ON public.engines USING btree (import_key)`             |

### `favorites`

CHECK exactly one target column is set.

|   # | Column           | Type                     | Null     | Default             | Notes |
| --: | ---------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`             | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `user_id`        | uuid                     | NOT NULL |                     |       |
|   3 | `generation_id`  | uuid                     | NULL     |                     |       |
|   4 | `product_id`     | uuid                     | NULL     |                     |       |
|   5 | `saved_build_id` | uuid                     | NULL     |                     |       |
|   6 | `created_at`     | timestamp with time zone | NOT NULL | `now()`             |       |
|   7 | `updated_at`     | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `ck_favorite_exactly_one_target` (CHECK) — `CHECK ((((((generation_id IS NOT NULL))::integer + ((product_id IS NOT NULL))::integer) + ((saved_build_id IS NOT NULL))::integer) = 1))`
- `favorites_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                      | Columns          | References         | On delete | On update | Deferrable |
| ------------------------------- | ---------------- | ------------------ | --------- | --------- | ---------- |
| `favorites_generation_id_fkey`  | `generation_id`  | `generations`(id)  | NO ACTION | NO ACTION | yes        |
| `favorites_product_id_fkey`     | `product_id`     | `products`(id)     | NO ACTION | NO ACTION | yes        |
| `favorites_saved_build_id_fkey` | `saved_build_id` | `saved_builds`(id) | NO ACTION | NO ACTION | yes        |
| `favorites_user_id_fkey`        | `user_id`        | `users`(id)        | NO ACTION | NO ACTION | yes        |

Indexes:

| Index               | Definition                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| `favorites_pkey`    | `CREATE UNIQUE INDEX favorites_pkey ON public.favorites USING btree (id)`                        |
| `uq_fav_build`      | `CREATE UNIQUE INDEX uq_fav_build ON public.favorites USING btree (user_id, saved_build_id)`     |
| `uq_fav_generation` | `CREATE UNIQUE INDEX uq_fav_generation ON public.favorites USING btree (user_id, generation_id)` |
| `uq_fav_product`    | `CREATE UNIQUE INDEX uq_fav_product ON public.favorites USING btree (user_id, product_id)`       |

### `follows`

CHECK follower_id \<\> followed_id.

|   # | Column        | Type                     | Null     | Default | Notes |
| --: | ------------- | ------------------------ | -------- | ------- | ----- |
|   1 | `follower_id` | uuid                     | NOT NULL |         |       |
|   2 | `followed_id` | uuid                     | NOT NULL |         |       |
|   3 | `created_at`  | timestamp with time zone | NOT NULL | `now()` |       |
|   4 | `updated_at`  | timestamp with time zone | NOT NULL | `now()` |       |

Constraints:

- `ck_follow_not_self` (CHECK) — `CHECK ((follower_id <> followed_id))`
- `follows_pkey` (PRIMARY KEY) — `PRIMARY KEY (follower_id, followed_id)`

Foreign keys:

| Constraint                 | Columns       | References  | On delete | On update | Deferrable |
| -------------------------- | ------------- | ----------- | --------- | --------- | ---------- |
| `follows_followed_id_fkey` | `followed_id` | `users`(id) | NO ACTION | NO ACTION | yes        |
| `follows_follower_id_fkey` | `follower_id` | `users`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index          | Definition                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------- |
| `follows_pkey` | `CREATE UNIQUE INDEX follows_pkey ON public.follows USING btree (follower_id, followed_id)` |

### `generations`

Platform generation (G82). CHECK end_year IS NULL OR end_year \>= start_year.

|   # | Column       | Type                     | Null     | Default             | Notes                                                                                   |
| --: | ------------ | ------------------------ | -------- | ------------------- | --------------------------------------------------------------------------------------- |
|   1 | `id`         | uuid                     | NOT NULL | `gen_random_uuid()` |                                                                                         |
|   2 | `model_id`   | uuid                     | NOT NULL |                     |                                                                                         |
|   3 | `code`       | character varying(40)    | NOT NULL |                     |                                                                                         |
|   4 | `name`       | character varying(120)   | NULL     |                     |                                                                                         |
|   5 | `start_year` | smallint                 | NULL     |                     | First model year of the generation, when the record states one. NULL means it does not. |
|   6 | `end_year`   | smallint                 | NULL     |                     |                                                                                         |
|   7 | `sort_order` | smallint                 | NULL     | `0`                 |                                                                                         |
|   8 | `created_at` | timestamp with time zone | NOT NULL | `now()`             |                                                                                         |
|   9 | `updated_at` | timestamp with time zone | NOT NULL | `now()`             |                                                                                         |

Constraints:

- `ck_generation_years` (CHECK) — `CHECK (((end_year IS NULL) OR (end_year >= start_year)))`
- `generations_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `generations_start_year_check` (CHECK) — `CHECK (((start_year IS NULL) OR ((start_year >= 1900) AND (start_year <= 2100))))`

Foreign keys:

| Constraint                  | Columns    | References           | On delete | On update | Deferrable |
| --------------------------- | ---------- | -------------------- | --------- | --------- | ---------- |
| `generations_model_id_fkey` | `model_id` | `vehicle_models`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                | Definition                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------- |
| `generations_pkey`   | `CREATE UNIQUE INDEX generations_pkey ON public.generations USING btree (id)`               |
| `uq_generation_code` | `CREATE UNIQUE INDEX uq_generation_code ON public.generations USING btree (model_id, code)` |

### `likes`

CHECK exactly one target column is set.

|   # | Column           | Type                     | Null     | Default             | Notes |
| --: | ---------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`             | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `user_id`        | uuid                     | NOT NULL |                     |       |
|   3 | `post_id`        | uuid                     | NULL     |                     |       |
|   4 | `comment_id`     | uuid                     | NULL     |                     |       |
|   5 | `saved_build_id` | uuid                     | NULL     |                     |       |
|   6 | `created_at`     | timestamp with time zone | NOT NULL | `now()`             |       |
|   7 | `updated_at`     | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `ck_like_exactly_one_target` (CHECK) — `CHECK ((((((post_id IS NOT NULL))::integer + ((comment_id IS NOT NULL))::integer) + ((saved_build_id IS NOT NULL))::integer) = 1))`
- `likes_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                  | Columns          | References            | On delete | On update | Deferrable |
| --------------------------- | ---------------- | --------------------- | --------- | --------- | ---------- |
| `likes_comment_id_fkey`     | `comment_id`     | `comments`(id)        | NO ACTION | NO ACTION | yes        |
| `likes_post_id_fkey`        | `post_id`        | `community_posts`(id) | NO ACTION | NO ACTION | yes        |
| `likes_saved_build_id_fkey` | `saved_build_id` | `saved_builds`(id)    | NO ACTION | NO ACTION | yes        |
| `likes_user_id_fkey`        | `user_id`        | `users`(id)           | NO ACTION | NO ACTION | yes        |

Indexes:

| Index             | Definition                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------- |
| `likes_pkey`      | `CREATE UNIQUE INDEX likes_pkey ON public.likes USING btree (id)`                         |
| `uq_like_build`   | `CREATE UNIQUE INDEX uq_like_build ON public.likes USING btree (user_id, saved_build_id)` |
| `uq_like_comment` | `CREATE UNIQUE INDEX uq_like_comment ON public.likes USING btree (user_id, comment_id)`   |
| `uq_like_post`    | `CREATE UNIQUE INDEX uq_like_post ON public.likes USING btree (user_id, post_id)`         |

### `listings`

A sellers offer for a product (price, stock).

|   # | Column             | Type                     | Null     | Default             | Notes |
| --: | ------------------ | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`               | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `seller_id`        | uuid                     | NOT NULL |                     |       |
|   3 | `product_id`       | uuid                     | NOT NULL |                     |       |
|   4 | `price_amount`     | numeric(12,2)            | NOT NULL |                     |       |
|   5 | `currency_code`    | character(3)             | NOT NULL |                     |       |
|   6 | `stock_qty`        | integer                  | NOT NULL | `0`                 |       |
|   7 | `condition`        | character varying(10)    | NOT NULL | `'new'`             |       |
|   8 | `status`           | character varying(20)    | NOT NULL | `'draft'`           |       |
|   9 | `shipping_profile` | jsonb                    | NULL     |                     |       |
|  10 | `created_at`       | timestamp with time zone | NOT NULL | `now()`             |       |
|  11 | `updated_at`       | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `listings_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                 | Columns      | References     | On delete | On update | Deferrable |
| -------------------------- | ------------ | -------------- | --------- | --------- | ---------- |
| `listings_product_id_fkey` | `product_id` | `products`(id) | NO ACTION | NO ACTION | yes        |
| `listings_seller_id_fkey`  | `seller_id`  | `sellers`(id)  | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                       | Definition                                                                                         |
| --------------------------- | -------------------------------------------------------------------------------------------------- |
| `ix_listing_product_status` | `CREATE INDEX ix_listing_product_status ON public.listings USING btree (product_id, status)`       |
| `listings_pkey`             | `CREATE UNIQUE INDEX listings_pkey ON public.listings USING btree (id)`                            |
| `uq_listing`                | `CREATE UNIQUE INDEX uq_listing ON public.listings USING btree (seller_id, product_id, condition)` |

### `locales`

Supported languages. direction is ltr or rtl. English (en) and Arabic (ar) enabled first.

|   # | Column       | Type                     | Null     | Default | Notes |
| --: | ------------ | ------------------------ | -------- | ------- | ----- |
|   1 | `code`       | character varying(10)    | NOT NULL |         |       |
|   2 | `name`       | character varying(60)    | NOT NULL |         |       |
|   3 | `direction`  | character varying(3)     | NOT NULL | `'ltr'` |       |
|   4 | `is_enabled` | boolean                  | NOT NULL | `true`  |       |
|   5 | `created_at` | timestamp with time zone | NOT NULL | `now()` |       |
|   6 | `updated_at` | timestamp with time zone | NOT NULL | `now()` |       |

Constraints:

- `locales_pkey` (PRIMARY KEY) — `PRIMARY KEY (code)`

Indexes:

| Index          | Definition                                                              |
| -------------- | ----------------------------------------------------------------------- |
| `locales_pkey` | `CREATE UNIQUE INDEX locales_pkey ON public.locales USING btree (code)` |

### `manufacturers`

Company that builds vehicles or engines (Toyota). Add or remove rows freely, no schema change.

|   # | Column          | Type                     | Null     | Default             | Notes |
| --: | --------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`            | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `name`          | character varying(120)   | NOT NULL |                     |       |
|   3 | `slug`          | character varying(120)   | NOT NULL |                     |       |
|   4 | `country_code`  | character(2)             | NULL     |                     |       |
|   5 | `founded_year`  | smallint                 | NULL     |                     |       |
|   6 | `website`       | character varying(300)   | NULL     |                     |       |
|   7 | `logo_asset_id` | uuid                     | NULL     |                     |       |
|   8 | `is_active`     | boolean                  | NOT NULL | `true`              |       |
|   9 | `created_at`    | timestamp with time zone | NOT NULL | `now()`             |       |
|  10 | `updated_at`    | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `manufacturers_name_key` (UNIQUE) — `UNIQUE (name)`
- `manufacturers_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `manufacturers_slug_key` (UNIQUE) — `UNIQUE (slug)`

Foreign keys:

| Constraint                         | Columns         | References         | On delete | On update | Deferrable |
| ---------------------------------- | --------------- | ------------------ | --------- | --------- | ---------- |
| `manufacturers_logo_asset_id_fkey` | `logo_asset_id` | `media_assets`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                    | Definition                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------- |
| `manufacturers_name_key` | `CREATE UNIQUE INDEX manufacturers_name_key ON public.manufacturers USING btree (name)` |
| `manufacturers_pkey`     | `CREATE UNIQUE INDEX manufacturers_pkey ON public.manufacturers USING btree (id)`       |
| `manufacturers_slug_key` | `CREATE UNIQUE INDEX manufacturers_slug_key ON public.manufacturers USING btree (slug)` |

### `markets`

Sales region, because specs differ by market (EU, US, GCC, JDM).

|   # | Column       | Type                     | Null     | Default             | Notes |
| --: | ------------ | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`         | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `code`       | character varying(10)    | NOT NULL |                     |       |
|   3 | `name`       | character varying(80)    | NOT NULL |                     |       |
|   4 | `created_at` | timestamp with time zone | NOT NULL | `now()`             |       |
|   5 | `updated_at` | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `markets_code_key` (UNIQUE) — `UNIQUE (code)`
- `markets_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Indexes:

| Index              | Definition                                                                  |
| ------------------ | --------------------------------------------------------------------------- |
| `markets_code_key` | `CREATE UNIQUE INDEX markets_code_key ON public.markets USING btree (code)` |
| `markets_pkey`     | `CREATE UNIQUE INDEX markets_pkey ON public.markets USING btree (id)`       |

### `materials`

PBR material presets (metallic paint, matte, carbon fiber, leather). pbr_params holds base color, metalness, roughness, clearcoat.

|   # | Column                  | Type                     | Null     | Default                   | Notes |
| --: | ----------------------- | ------------------------ | -------- | ------------------------- | ----- |
|   1 | `id`                    | uuid                     | NOT NULL | `gen_random_uuid()`       |       |
|   2 | `code`                  | character varying(60)    | NOT NULL |                           |       |
|   3 | `name`                  | character varying(120)   | NOT NULL |                           |       |
|   4 | `material_type`         | character varying(30)    | NOT NULL |                           |       |
|   5 | `finish`                | character varying(30)    | NULL     |                           |       |
|   6 | `pbr_params`            | jsonb                    | NOT NULL |                           |       |
|   7 | `base_texture_asset_id` | uuid                     | NULL     |                           |       |
|   8 | `status`                | publish_status           | NOT NULL | `'draft'::publish_status` |       |
|   9 | `created_at`            | timestamp with time zone | NOT NULL | `now()`                   |       |
|  10 | `updated_at`            | timestamp with time zone | NOT NULL | `now()`                   |       |

Constraints:

- `materials_code_key` (UNIQUE) — `UNIQUE (code)`
- `materials_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                             | Columns                 | References         | On delete | On update | Deferrable |
| -------------------------------------- | ----------------------- | ------------------ | --------- | --------- | ---------- |
| `materials_base_texture_asset_id_fkey` | `base_texture_asset_id` | `media_assets`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                | Definition                                                                      |
| -------------------- | ------------------------------------------------------------------------------- |
| `materials_code_key` | `CREATE UNIQUE INDEX materials_code_key ON public.materials USING btree (code)` |
| `materials_pkey`     | `CREATE UNIQUE INDEX materials_pkey ON public.materials USING btree (id)`       |

### `media_assets`

Every stored file (image, GLB, texture) has one row. Files live in object storage, never in the database.

|   # | Column            | Type                     | Null     | Default                   | Notes |
| --: | ----------------- | ------------------------ | -------- | ------------------------- | ----- |
|   1 | `id`              | uuid                     | NOT NULL | `gen_random_uuid()`       |       |
|   2 | `storage_key`     | character varying(500)   | NOT NULL |                           |       |
|   3 | `mime_type`       | character varying(100)   | NOT NULL |                           |       |
|   4 | `byte_size`       | bigint                   | NOT NULL |                           |       |
|   5 | `width`           | integer                  | NULL     |                           |       |
|   6 | `height`          | integer                  | NULL     |                           |       |
|   7 | `checksum_sha256` | character(64)            | NOT NULL |                           |       |
|   8 | `alt_text`        | character varying(300)   | NULL     |                           |       |
|   9 | `uploaded_by`     | uuid                     | NULL     |                           |       |
|  10 | `license_id`      | uuid                     | NULL     |                           |       |
|  11 | `status`          | publish_status           | NOT NULL | `'draft'::publish_status` |       |
|  12 | `created_at`      | timestamp with time zone | NOT NULL | `now()`                   |       |
|  13 | `updated_at`      | timestamp with time zone | NOT NULL | `now()`                   |       |

Constraints:

- `ck_media_published_has_license` (CHECK) — `CHECK (((status <> 'published'::publish_status) OR (license_id IS NOT NULL)))`
- `media_assets_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `media_assets_storage_key_key` (UNIQUE) — `UNIQUE (storage_key)`

Foreign keys:

| Constraint                      | Columns       | References           | On delete | On update | Deferrable |
| ------------------------------- | ------------- | -------------------- | --------- | --------- | ---------- |
| `media_assets_license_id_fkey`  | `license_id`  | `asset_licenses`(id) | NO ACTION | NO ACTION | yes        |
| `media_assets_uploaded_by_fkey` | `uploaded_by` | `users`(id)          | NO ACTION | NO ACTION | yes        |

Triggers:

- `trg_media_license_guard` → `license_guard()` — `trg_media_license_guard BEFORE INSERT OR UPDATE ON public.media_assets FOR EACH ROW EXECUTE FUNCTION license_guard()`

Indexes:

| Index                          | Definition                                                                                                                             |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `ix_media_checksum`            | `CREATE INDEX ix_media_checksum ON public.media_assets USING btree (checksum_sha256)`                                                  |
| `ix_media_published_license`   | `CREATE INDEX ix_media_published_license ON public.media_assets USING btree (license_id) WHERE (status = 'published'::publish_status)` |
| `media_assets_pkey`            | `CREATE UNIQUE INDEX media_assets_pkey ON public.media_assets USING btree (id)`                                                        |
| `media_assets_storage_key_key` | `CREATE UNIQUE INDEX media_assets_storage_key_key ON public.media_assets USING btree (storage_key)`                                    |

### `notifications`

|   # | Column       | Type                     | Null     | Default             | Notes |
| --: | ------------ | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`         | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `user_id`    | uuid                     | NOT NULL |                     |       |
|   3 | `type`       | character varying(40)    | NOT NULL |                     |       |
|   4 | `payload`    | jsonb                    | NULL     |                     |       |
|   5 | `read_at`    | timestamp with time zone | NULL     |                     |       |
|   6 | `created_at` | timestamp with time zone | NOT NULL | `now()`             |       |
|   7 | `updated_at` | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `notifications_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                   | Columns   | References  | On delete | On update | Deferrable |
| ---------------------------- | --------- | ----------- | --------- | --------- | ---------- |
| `notifications_user_id_fkey` | `user_id` | `users`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                | Definition                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| `ix_notif_inbox`     | `CREATE INDEX ix_notif_inbox ON public.notifications USING btree (user_id, read_at, created_at)` |
| `notifications_pkey` | `CREATE UNIQUE INDEX notifications_pkey ON public.notifications USING btree (id)`                |

### `oauth_accounts`

|   # | Column             | Type                     | Null     | Default             | Notes |
| --: | ------------------ | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`               | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `user_id`          | uuid                     | NOT NULL |                     |       |
|   3 | `provider`         | character varying(30)    | NOT NULL |                     |       |
|   4 | `provider_user_id` | character varying(200)   | NOT NULL |                     |       |
|   5 | `created_at`       | timestamp with time zone | NOT NULL | `now()`             |       |
|   6 | `updated_at`       | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `oauth_accounts_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                    | Columns   | References  | On delete | On update | Deferrable |
| ----------------------------- | --------- | ----------- | --------- | --------- | ---------- |
| `oauth_accounts_user_id_fkey` | `user_id` | `users`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                 | Definition                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| `oauth_accounts_pkey` | `CREATE UNIQUE INDEX oauth_accounts_pkey ON public.oauth_accounts USING btree (id)`              |
| `uq_oauth`            | `CREATE UNIQUE INDEX uq_oauth ON public.oauth_accounts USING btree (provider, provider_user_id)` |

### `order_items`

Price snapshot at purchase time.

|   # | Column              | Type                     | Null     | Default             | Notes |
| --: | ------------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`                | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `order_id`          | uuid                     | NOT NULL |                     |       |
|   3 | `listing_id`        | uuid                     | NULL     |                     |       |
|   4 | `product_id`        | uuid                     | NOT NULL |                     |       |
|   5 | `seller_id`         | uuid                     | NOT NULL |                     |       |
|   6 | `quantity`          | integer                  | NOT NULL |                     |       |
|   7 | `unit_price_amount` | numeric(12,2)            | NOT NULL |                     |       |
|   8 | `created_at`        | timestamp with time zone | NOT NULL | `now()`             |       |
|   9 | `updated_at`        | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `order_items_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                    | Columns      | References     | On delete | On update | Deferrable |
| ----------------------------- | ------------ | -------------- | --------- | --------- | ---------- |
| `order_items_listing_id_fkey` | `listing_id` | `listings`(id) | NO ACTION | NO ACTION | yes        |
| `order_items_order_id_fkey`   | `order_id`   | `orders`(id)   | NO ACTION | NO ACTION | yes        |
| `order_items_product_id_fkey` | `product_id` | `products`(id) | NO ACTION | NO ACTION | yes        |
| `order_items_seller_id_fkey`  | `seller_id`  | `sellers`(id)  | NO ACTION | NO ACTION | yes        |

Indexes:

| Index              | Definition                                                                    |
| ------------------ | ----------------------------------------------------------------------------- |
| `ix_oitem_order`   | `CREATE INDEX ix_oitem_order ON public.order_items USING btree (order_id)`    |
| `order_items_pkey` | `CREATE UNIQUE INDEX order_items_pkey ON public.order_items USING btree (id)` |

### `orders`

|   # | Column             | Type                     | Null     | Default                   | Notes |
| --: | ------------------ | ------------------------ | -------- | ------------------------- | ----- |
|   1 | `id`               | uuid                     | NOT NULL | `gen_random_uuid()`       |       |
|   2 | `user_id`          | uuid                     | NOT NULL |                           |       |
|   3 | `order_number`     | character varying(30)    | NOT NULL |                           |       |
|   4 | `status`           | order_status             | NOT NULL | `'pending'::order_status` |       |
|   5 | `currency_code`    | character(3)             | NOT NULL |                           |       |
|   6 | `subtotal_amount`  | numeric(12,2)            | NOT NULL |                           |       |
|   7 | `shipping_amount`  | numeric(12,2)            | NOT NULL | `0`                       |       |
|   8 | `tax_amount`       | numeric(12,2)            | NOT NULL | `0`                       |       |
|   9 | `total_amount`     | numeric(12,2)            | NOT NULL |                           |       |
|  10 | `shipping_address` | jsonb                    | NULL     |                           |       |
|  11 | `placed_at`        | timestamp with time zone | NULL     |                           |       |
|  12 | `created_at`       | timestamp with time zone | NOT NULL | `now()`                   |       |
|  13 | `updated_at`       | timestamp with time zone | NOT NULL | `now()`                   |       |

Constraints:

- `orders_order_number_key` (UNIQUE) — `UNIQUE (order_number)`
- `orders_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint            | Columns   | References  | On delete | On update | Deferrable |
| --------------------- | --------- | ----------- | --------- | --------- | ---------- |
| `orders_user_id_fkey` | `user_id` | `users`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                     | Definition                                                                                |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `ix_order_user_date`      | `CREATE INDEX ix_order_user_date ON public.orders USING btree (user_id, placed_at)`       |
| `orders_order_number_key` | `CREATE UNIQUE INDEX orders_order_number_key ON public.orders USING btree (order_number)` |
| `orders_pkey`             | `CREATE UNIQUE INDEX orders_pkey ON public.orders USING btree (id)`                       |

### `payments`

Only provider references and status. No card data is stored (payment provider holds it).

|   # | Column               | Type                     | Null     | Default             | Notes |
| --: | -------------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`                 | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `order_id`           | uuid                     | NOT NULL |                     |       |
|   3 | `provider`           | character varying(30)    | NOT NULL |                     |       |
|   4 | `provider_reference` | character varying(120)   | NOT NULL |                     |       |
|   5 | `amount`             | numeric(12,2)            | NOT NULL |                     |       |
|   6 | `currency_code`      | character(3)             | NOT NULL |                     |       |
|   7 | `status`             | character varying(20)    | NOT NULL |                     |       |
|   8 | `created_at`         | timestamp with time zone | NOT NULL | `now()`             |       |
|   9 | `updated_at`         | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `payments_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `payments_provider_reference_key` (UNIQUE) — `UNIQUE (provider_reference)`

Foreign keys:

| Constraint               | Columns    | References   | On delete | On update | Deferrable |
| ------------------------ | ---------- | ------------ | --------- | --------- | ---------- |
| `payments_order_id_fkey` | `order_id` | `orders`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                             | Definition                                                                                                |
| --------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `payments_pkey`                   | `CREATE UNIQUE INDEX payments_pkey ON public.payments USING btree (id)`                                   |
| `payments_provider_reference_key` | `CREATE UNIQUE INDEX payments_provider_reference_key ON public.payments USING btree (provider_reference)` |

### `product_brands`

Aftermarket brands (distinct from vehicle brands).

|   # | Column          | Type                     | Null     | Default             | Notes |
| --: | --------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`            | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `name`          | character varying(120)   | NOT NULL |                     |       |
|   3 | `slug`          | character varying(120)   | NOT NULL |                     |       |
|   4 | `country_code`  | character(2)             | NULL     |                     |       |
|   5 | `website`       | character varying(300)   | NULL     |                     |       |
|   6 | `logo_asset_id` | uuid                     | NULL     |                     |       |
|   7 | `created_at`    | timestamp with time zone | NOT NULL | `now()`             |       |
|   8 | `updated_at`    | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `product_brands_name_key` (UNIQUE) — `UNIQUE (name)`
- `product_brands_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `product_brands_slug_key` (UNIQUE) — `UNIQUE (slug)`

Foreign keys:

| Constraint                          | Columns         | References         | On delete | On update | Deferrable |
| ----------------------------------- | --------------- | ------------------ | --------- | --------- | ---------- |
| `product_brands_logo_asset_id_fkey` | `logo_asset_id` | `media_assets`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                     | Definition                                                                                |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `product_brands_name_key` | `CREATE UNIQUE INDEX product_brands_name_key ON public.product_brands USING btree (name)` |
| `product_brands_pkey`     | `CREATE UNIQUE INDEX product_brands_pkey ON public.product_brands USING btree (id)`       |
| `product_brands_slug_key` | `CREATE UNIQUE INDEX product_brands_slug_key ON public.product_brands USING btree (slug)` |

### `product_categories`

Wheels, tires, body kits, bumpers, spoilers, suspension, exhaust, performance, engine, interior and exterior accessories, carbon fiber.

|   # | Column                      | Type                     | Null     | Default             | Notes |
| --: | --------------------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`                        | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `parent_id`                 | uuid                     | NULL     |                     |       |
|   3 | `code`                      | character varying(60)    | NOT NULL |                     |       |
|   4 | `name`                      | character varying(120)   | NOT NULL |                     |       |
|   5 | `customization_category_id` | uuid                     | NULL     |                     |       |
|   6 | `sort_order`                | smallint                 | NULL     | `0`                 |       |
|   7 | `created_at`                | timestamp with time zone | NOT NULL | `now()`             |       |
|   8 | `updated_at`                | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `product_categories_code_key` (UNIQUE) — `UNIQUE (code)`
- `product_categories_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                                          | Columns                     | References                     | On delete | On update | Deferrable |
| --------------------------------------------------- | --------------------------- | ------------------------------ | --------- | --------- | ---------- |
| `product_categories_customization_category_id_fkey` | `customization_category_id` | `customization_categories`(id) | NO ACTION | NO ACTION | yes        |
| `product_categories_parent_id_fkey`                 | `parent_id`                 | `product_categories`(id)       | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                         | Definition                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------- |
| `product_categories_code_key` | `CREATE UNIQUE INDEX product_categories_code_key ON public.product_categories USING btree (code)` |
| `product_categories_pkey`     | `CREATE UNIQUE INDEX product_categories_pkey ON public.product_categories USING btree (id)`       |

### `product_images`

|   # | Column           | Type                     | Null     | Default                   | Notes |
| --: | ---------------- | ------------------------ | -------- | ------------------------- | ----- |
|   1 | `id`             | uuid                     | NOT NULL | `gen_random_uuid()`       |       |
|   2 | `product_id`     | uuid                     | NOT NULL |                           |       |
|   3 | `media_asset_id` | uuid                     | NOT NULL |                           |       |
|   4 | `sort_order`     | smallint                 | NULL     | `0`                       |       |
|   5 | `is_primary`     | boolean                  | NOT NULL | `false`                   |       |
|   6 | `license_id`     | uuid                     | NULL     |                           |       |
|   7 | `status`         | publish_status           | NOT NULL | `'draft'::publish_status` |       |
|   8 | `created_at`     | timestamp with time zone | NOT NULL | `now()`                   |       |
|   9 | `updated_at`     | timestamp with time zone | NOT NULL | `now()`                   |       |

Constraints:

- `ck_pimg_published_has_license` (CHECK) — `CHECK (((status <> 'published'::publish_status) OR (license_id IS NOT NULL)))`
- `product_images_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                           | Columns          | References           | On delete | On update | Deferrable |
| ------------------------------------ | ---------------- | -------------------- | --------- | --------- | ---------- |
| `product_images_license_id_fkey`     | `license_id`     | `asset_licenses`(id) | NO ACTION | NO ACTION | yes        |
| `product_images_media_asset_id_fkey` | `media_asset_id` | `media_assets`(id)   | NO ACTION | NO ACTION | yes        |
| `product_images_product_id_fkey`     | `product_id`     | `products`(id)       | NO ACTION | NO ACTION | yes        |

Triggers:

- `trg_pimg_license_guard` → `license_guard()` — `trg_pimg_license_guard BEFORE INSERT OR UPDATE ON public.product_images FOR EACH ROW EXECUTE FUNCTION license_guard()`

Indexes:

| Index                 | Definition                                                                                   |
| --------------------- | -------------------------------------------------------------------------------------------- |
| `ix_pimg_product`     | `CREATE INDEX ix_pimg_product ON public.product_images USING btree (product_id, sort_order)` |
| `product_images_pkey` | `CREATE UNIQUE INDEX product_images_pkey ON public.product_images USING btree (id)`          |

### `product_reviews`

CHECK rating BETWEEN 1 AND 5.

|   # | Column          | Type                     | Null     | Default             | Notes |
| --: | --------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`            | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `product_id`    | uuid                     | NOT NULL |                     |       |
|   3 | `user_id`       | uuid                     | NOT NULL |                     |       |
|   4 | `order_item_id` | uuid                     | NULL     |                     |       |
|   5 | `rating`        | smallint                 | NOT NULL |                     |       |
|   6 | `title`         | character varying(160)   | NULL     |                     |       |
|   7 | `body`          | text                     | NULL     |                     |       |
|   8 | `status`        | character varying(15)    | NOT NULL | `'pending'`         |       |
|   9 | `created_at`    | timestamp with time zone | NOT NULL | `now()`             |       |
|  10 | `updated_at`    | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `ck_review_rating` (CHECK) — `CHECK (((rating >= 1) AND (rating <= 5)))`
- `product_reviews_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                           | Columns         | References        | On delete | On update | Deferrable |
| ------------------------------------ | --------------- | ----------------- | --------- | --------- | ---------- |
| `product_reviews_order_item_id_fkey` | `order_item_id` | `order_items`(id) | NO ACTION | NO ACTION | yes        |
| `product_reviews_product_id_fkey`    | `product_id`    | `products`(id)    | NO ACTION | NO ACTION | yes        |
| `product_reviews_user_id_fkey`       | `user_id`       | `users`(id)       | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                  | Definition                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| `product_reviews_pkey` | `CREATE UNIQUE INDEX product_reviews_pkey ON public.product_reviews USING btree (id)`            |
| `uq_review_once`       | `CREATE UNIQUE INDEX uq_review_once ON public.product_reviews USING btree (product_id, user_id)` |

### `product_specifications`

Typed product attributes (bolt pattern, diameter, offset, material).

|   # | Column          | Type                     | Null     | Default             | Notes |
| --: | --------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`            | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `product_id`    | uuid                     | NOT NULL |                     |       |
|   3 | `definition_id` | uuid                     | NOT NULL |                     |       |
|   4 | `value_number`  | numeric(14,4)            | NULL     |                     |       |
|   5 | `value_text`    | text                     | NULL     |                     |       |
|   6 | `created_at`    | timestamp with time zone | NOT NULL | `now()`             |       |
|   7 | `updated_at`    | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `ck_pspec_exactly_one_value` (CHECK) — `CHECK (((((value_number IS NOT NULL))::integer + ((value_text IS NOT NULL))::integer) = 1))`
- `product_specifications_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                                  | Columns         | References                      | On delete | On update | Deferrable |
| ------------------------------------------- | --------------- | ------------------------------- | --------- | --------- | ---------- |
| `product_specifications_definition_id_fkey` | `definition_id` | `specification_definitions`(id) | NO ACTION | NO ACTION | yes        |
| `product_specifications_product_id_fkey`    | `product_id`    | `products`(id)                  | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                         | Definition                                                                                                     |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `product_specifications_pkey` | `CREATE UNIQUE INDEX product_specifications_pkey ON public.product_specifications USING btree (id)`            |
| `uq_product_spec`             | `CREATE UNIQUE INDEX uq_product_spec ON public.product_specifications USING btree (product_id, definition_id)` |

### `production_years`

One model year of one generation in one market. Specs can differ per row.

|   # | Column             | Type                     | Null     | Default             | Notes                                                                                                        |
| --: | ------------------ | ------------------------ | -------- | ------------------- | ------------------------------------------------------------------------------------------------------------ |
|   1 | `id`               | uuid                     | NOT NULL | `gen_random_uuid()` |                                                                                                              |
|   2 | `generation_id`    | uuid                     | NOT NULL |                     |                                                                                                              |
|   3 | `market_id`        | uuid                     | NOT NULL |                     |                                                                                                              |
|   4 | `model_year`       | smallint                 | NULL     |                     | The model year the record publishes. NULL means the record states none; the car is still catalogue-eligible. |
|   5 | `production_start` | date                     | NULL     |                     |                                                                                                              |
|   6 | `production_end`   | date                     | NULL     |                     |                                                                                                              |
|   7 | `is_facelift`      | boolean                  | NOT NULL | `false`             |                                                                                                              |
|   8 | `notes`            | text                     | NULL     |                     |                                                                                                              |
|   9 | `created_at`       | timestamp with time zone | NOT NULL | `now()`             |                                                                                                              |
|  10 | `updated_at`       | timestamp with time zone | NOT NULL | `now()`             |                                                                                                              |

Constraints:

- `ck_production_dates` (CHECK) — `CHECK (((production_end IS NULL) OR (production_start IS NULL) OR (production_end >= production_start)))`
- `production_years_model_year_check` (CHECK) — `CHECK (((model_year IS NULL) OR ((model_year >= 1900) AND (model_year <= 2100))))`
- `production_years_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                            | Columns         | References        | On delete | On update | Deferrable |
| ------------------------------------- | --------------- | ----------------- | --------- | --------- | ---------- |
| `production_years_generation_id_fkey` | `generation_id` | `generations`(id) | NO ACTION | NO ACTION | yes        |
| `production_years_market_id_fkey`     | `market_id`     | `markets`(id)     | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                            | Definition                                                                                                                                     |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `ix_production_years_model_year` | `CREATE INDEX ix_production_years_model_year ON public.production_years USING btree (model_year)`                                              |
| `production_years_pkey`          | `CREATE UNIQUE INDEX production_years_pkey ON public.production_years USING btree (id)`                                                        |
| `uq_production_year`             | `CREATE UNIQUE INDEX uq_production_year ON public.production_years USING btree (generation_id, market_id, COALESCE((model_year)::integer, 0))` |

### `products`

Catalog product (the thing), independent of who sells it. Sellers list it in commerce.listings.

|   # | Column             | Type                     | Null     | Default                   | Notes |
| --: | ------------------ | ------------------------ | -------- | ------------------------- | ----- |
|   1 | `id`               | uuid                     | NOT NULL | `gen_random_uuid()`       |       |
|   2 | `product_brand_id` | uuid                     | NOT NULL |                           |       |
|   3 | `category_id`      | uuid                     | NOT NULL |                           |       |
|   4 | `sku`              | character varying(80)    | NOT NULL |                           |       |
|   5 | `mpn`              | character varying(80)    | NULL     |                           |       |
|   6 | `name`             | character varying(200)   | NOT NULL |                           |       |
|   7 | `slug`             | character varying(220)   | NOT NULL |                           |       |
|   8 | `description`      | text                     | NULL     |                           |       |
|   9 | `status`           | publish_status           | NOT NULL | `'draft'::publish_status` |       |
|  10 | `created_at`       | timestamp with time zone | NOT NULL | `now()`                   |       |
|  11 | `updated_at`       | timestamp with time zone | NOT NULL | `now()`                   |       |

Constraints:

- `products_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `products_sku_key` (UNIQUE) — `UNIQUE (sku)`
- `products_slug_key` (UNIQUE) — `UNIQUE (slug)`

Foreign keys:

| Constraint                       | Columns            | References               | On delete | On update | Deferrable |
| -------------------------------- | ------------------ | ------------------------ | --------- | --------- | ---------- |
| `products_category_id_fkey`      | `category_id`      | `product_categories`(id) | NO ACTION | NO ACTION | yes        |
| `products_product_brand_id_fkey` | `product_brand_id` | `product_brands`(id)     | NO ACTION | NO ACTION | yes        |

Indexes:

| Index | Definition |
| ------------------------ | -------------------------------------------------------------------------------------------------- | --- | ---------- | --- | ----------------------------- |
| `ix_product_cat_status` | `CREATE INDEX ix_product_cat_status ON public.products USING btree (category_id, status)` |
| `ix_search_products_doc` | `CREATE INDEX ix_search_products_doc ON public.products USING gin (search_normalize((((name)::text |     | ' '::text) |     | (slug)::text)) gin_trgm_ops)` |
| `products_pkey` | `CREATE UNIQUE INDEX products_pkey ON public.products USING btree (id)` |
| `products_sku_key` | `CREATE UNIQUE INDEX products_sku_key ON public.products USING btree (sku)` |
| `products_slug_key` | `CREATE UNIQUE INDEX products_slug_key ON public.products USING btree (slug)` |
| `uq_product_mpn` | `CREATE UNIQUE INDEX uq_product_mpn ON public.products USING btree (product_brand_id, mpn)` |

### `roles`

member, seller, editor, moderator, admin, super_admin.

|   # | Column       | Type                     | Null     | Default             | Notes |
| --: | ------------ | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`         | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `code`       | character varying(40)    | NOT NULL |                     |       |
|   3 | `name`       | character varying(80)    | NOT NULL |                     |       |
|   4 | `created_at` | timestamp with time zone | NOT NULL | `now()`             |       |
|   5 | `updated_at` | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `roles_code_key` (UNIQUE) — `UNIQUE (code)`
- `roles_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Indexes:

| Index            | Definition                                                              |
| ---------------- | ----------------------------------------------------------------------- |
| `roles_code_key` | `CREATE UNIQUE INDEX roles_code_key ON public.roles USING btree (code)` |
| `roles_pkey`     | `CREATE UNIQUE INDEX roles_pkey ON public.roles USING btree (id)`       |

### `saved_builds`

A saved customized vehicle. Versions live in build_configurations.

|   # | Column                     | Type                     | Null     | Default                 | Notes |
| --: | -------------------------- | ------------------------ | -------- | ----------------------- | ----- |
|   1 | `id`                       | uuid                     | NOT NULL | `gen_random_uuid()`     |       |
|   2 | `user_id`                  | uuid                     | NOT NULL |                         |       |
|   3 | `user_vehicle_id`          | uuid                     | NULL     |                         |       |
|   4 | `vehicle_configuration_id` | uuid                     | NOT NULL |                         |       |
|   5 | `vehicle_3d_model_id`      | uuid                     | NOT NULL |                         |       |
|   6 | `name`                     | character varying(120)   | NOT NULL |                         |       |
|   7 | `visibility`               | visibility               | NOT NULL | `'private'::visibility` |       |
|   8 | `cover_asset_id`           | uuid                     | NULL     |                         |       |
|   9 | `created_at`               | timestamp with time zone | NOT NULL | `now()`                 |       |
|  10 | `updated_at`               | timestamp with time zone | NOT NULL | `now()`                 |       |

Constraints:

- `saved_builds_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                                   | Columns                    | References                   | On delete | On update | Deferrable |
| -------------------------------------------- | -------------------------- | ---------------------------- | --------- | --------- | ---------- |
| `saved_builds_cover_asset_id_fkey`           | `cover_asset_id`           | `media_assets`(id)           | NO ACTION | NO ACTION | yes        |
| `saved_builds_user_id_fkey`                  | `user_id`                  | `users`(id)                  | NO ACTION | NO ACTION | yes        |
| `saved_builds_user_vehicle_id_fkey`          | `user_vehicle_id`          | `user_vehicles`(id)          | NO ACTION | NO ACTION | yes        |
| `saved_builds_vehicle_3d_model_id_fkey`      | `vehicle_3d_model_id`      | `vehicle_3d_models`(id)      | NO ACTION | NO ACTION | yes        |
| `saved_builds_vehicle_configuration_id_fkey` | `vehicle_configuration_id` | `vehicle_configurations`(id) | NO ACTION | NO ACTION | yes        |

Triggers:

- `trg_saved_builds_model_generation` → `assert_build_model_matches_configuration()` — `trg_saved_builds_model_generation BEFORE INSERT OR UPDATE OF vehicle_3d_model_id, vehicle_configuration_id ON public.saved_builds FOR EACH ROW EXECUTE FUNCTION assert_build_model_matches_configuration()`

Indexes:

| Index                   | Definition                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------- |
| `ix_build_public_feed`  | `CREATE INDEX ix_build_public_feed ON public.saved_builds USING btree (visibility, created_at)` |
| `ix_build_user_updated` | `CREATE INDEX ix_build_user_updated ON public.saved_builds USING btree (user_id, updated_at)`   |
| `saved_builds_pkey`     | `CREATE UNIQUE INDEX saved_builds_pkey ON public.saved_builds USING btree (id)`                 |

### `sellers`

A user who sells. Approved through admin.

|   # | Column         | Type                     | Null     | Default             | Notes |
| --: | -------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`           | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `user_id`      | uuid                     | NOT NULL |                     |       |
|   3 | `display_name` | character varying(160)   | NOT NULL |                     |       |
|   4 | `legal_name`   | character varying(200)   | NULL     |                     |       |
|   5 | `country_code` | character(2)             | NULL     |                     |       |
|   6 | `status`       | character varying(20)    | NOT NULL | `'pending'`         |       |
|   7 | `rating_avg`   | numeric(3,2)             | NULL     |                     |       |
|   8 | `created_at`   | timestamp with time zone | NOT NULL | `now()`             |       |
|   9 | `updated_at`   | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `sellers_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `sellers_user_id_key` (UNIQUE) — `UNIQUE (user_id)`

Foreign keys:

| Constraint             | Columns   | References  | On delete | On update | Deferrable |
| ---------------------- | --------- | ----------- | --------- | --------- | ---------- |
| `sellers_user_id_fkey` | `user_id` | `users`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                 | Definition                                                                        |
| --------------------- | --------------------------------------------------------------------------------- |
| `sellers_pkey`        | `CREATE UNIQUE INDEX sellers_pkey ON public.sellers USING btree (id)`             |
| `sellers_user_id_key` | `CREATE UNIQUE INDEX sellers_user_id_key ON public.sellers USING btree (user_id)` |

### `specification_definitions`

Catalog of spec fields (0-100 km/h, top speed, fuel economy). Adding a spec type needs a row, not a new column. scope is vehicle or product.

|   # | Column       | Type                     | Null     | Default             | Notes |
| --: | ------------ | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`         | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `scope`      | character varying(10)    | NOT NULL | `'vehicle'`         |       |
|   3 | `code`       | character varying(80)    | NOT NULL |                     |       |
|   4 | `name`       | character varying(120)   | NOT NULL |                     |       |
|   5 | `data_type`  | character varying(10)    | NOT NULL |                     |       |
|   6 | `unit`       | character varying(20)    | NULL     |                     |       |
|   7 | `category`   | character varying(40)    | NULL     |                     |       |
|   8 | `sort_order` | smallint                 | NULL     | `0`                 |       |
|   9 | `created_at` | timestamp with time zone | NOT NULL | `now()`             |       |
|  10 | `updated_at` | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `specification_definitions_code_key` (UNIQUE) — `UNIQUE (code)`
- `specification_definitions_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Indexes:

| Index                                | Definition                                                                                                      |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `specification_definitions_code_key` | `CREATE UNIQUE INDEX specification_definitions_code_key ON public.specification_definitions USING btree (code)` |
| `specification_definitions_pkey`     | `CREATE UNIQUE INDEX specification_definitions_pkey ON public.specification_definitions USING btree (id)`       |

### `translations`

Multilingual text for any entity (polymorphic by design). Default-language text stays on the entity row. Orphans checked by a nightly job.

|   # | Column        | Type                     | Null     | Default             | Notes |
| --: | ------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`          | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `entity_type` | character varying(60)    | NOT NULL |                     |       |
|   3 | `entity_id`   | uuid                     | NOT NULL |                     |       |
|   4 | `field`       | character varying(60)    | NOT NULL |                     |       |
|   5 | `locale_code` | character varying(10)    | NOT NULL |                     |       |
|   6 | `value`       | text                     | NOT NULL |                     |       |
|   7 | `created_at`  | timestamp with time zone | NOT NULL | `now()`             |       |
|   8 | `updated_at`  | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `translations_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                      | Columns       | References      | On delete | On update | Deferrable |
| ------------------------------- | ------------- | --------------- | --------- | --------- | ---------- |
| `translations_locale_code_fkey` | `locale_code` | `locales`(code) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                       | Definition                                                                                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ix_search_translations_ar` | `CREATE INDEX ix_search_translations_ar ON public.translations USING gin (search_normalize(value) gin_trgm_ops) WHERE ((locale_code)::text = 'ar'::text)` |
| `ix_translation_entity`     | `CREATE INDEX ix_translation_entity ON public.translations USING btree (entity_type, entity_id)`                                                          |
| `translations_pkey`         | `CREATE UNIQUE INDEX translations_pkey ON public.translations USING btree (id)`                                                                           |
| `uq_translation`            | `CREATE UNIQUE INDEX uq_translation ON public.translations USING btree (entity_type, entity_id, field, locale_code)`                                      |

### `transmissions`

Gearbox type (8-speed automatic, 6-speed manual).

|   # | Column       | Type                     | Null     | Default             | Notes |
| --: | ------------ | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`         | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `code`       | character varying(40)    | NOT NULL |                     |       |
|   3 | `type`       | character varying(30)    | NOT NULL |                     |       |
|   4 | `gears`      | smallint                 | NULL     |                     |       |
|   5 | `name`       | character varying(120)   | NULL     |                     |       |
|   6 | `created_at` | timestamp with time zone | NOT NULL | `now()`             |       |
|   7 | `updated_at` | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `transmissions_code_key` (UNIQUE) — `UNIQUE (code)`
- `transmissions_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Indexes:

| Index                    | Definition                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------- |
| `transmissions_code_key` | `CREATE UNIQUE INDEX transmissions_code_key ON public.transmissions USING btree (code)` |
| `transmissions_pkey`     | `CREATE UNIQUE INDEX transmissions_pkey ON public.transmissions USING btree (id)`       |

### `trims`

Trim level for one production year (Competition).

|   # | Column               | Type                     | Null     | Default                   | Notes                                                                                                      |
| --: | -------------------- | ------------------------ | -------- | ------------------------- | ---------------------------------------------------------------------------------------------------------- |
|   1 | `id`                 | uuid                     | NOT NULL | `gen_random_uuid()`       |                                                                                                            |
|   2 | `production_year_id` | uuid                     | NOT NULL |                           |                                                                                                            |
|   3 | `name`               | character varying(120)   | NULL     |                           | The trim name the record publishes. NULL means the record names none; the car is still catalogue-eligible. |
|   4 | `code`               | character varying(40)    | NULL     |                           |                                                                                                            |
|   5 | `sort_order`         | smallint                 | NULL     | `0`                       |                                                                                                            |
|   6 | `status`             | publish_status           | NOT NULL | `'draft'::publish_status` |                                                                                                            |
|   7 | `created_at`         | timestamp with time zone | NOT NULL | `now()`                   |                                                                                                            |
|   8 | `updated_at`         | timestamp with time zone | NOT NULL | `now()`                   |                                                                                                            |

Constraints:

- `trims_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                      | Columns              | References             | On delete | On update | Deferrable |
| ------------------------------- | -------------------- | ---------------------- | --------- | --------- | ---------- |
| `trims_production_year_id_fkey` | `production_year_id` | `production_years`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                  | Definition                                                                                                  |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| `ix_search_trims_name` | `CREATE INDEX ix_search_trims_name ON public.trims USING gin (search_normalize((name)::text) gin_trgm_ops)` |
| `trims_pkey`           | `CREATE UNIQUE INDEX trims_pkey ON public.trims USING btree (id)`                                           |
| `uq_trim_name`         | `CREATE UNIQUE INDEX uq_trim_name ON public.trims USING btree (production_year_id, name)`                   |

### `user_profiles`

|   # | Column            | Type                     | Null     | Default             | Notes |
| --: | ----------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`              | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `user_id`         | uuid                     | NOT NULL |                     |       |
|   3 | `display_name`    | character varying(80)    | NOT NULL |                     |       |
|   4 | `handle`          | character varying(40)    | NOT NULL |                     |       |
|   5 | `avatar_asset_id` | uuid                     | NULL     |                     |       |
|   6 | `bio`             | character varying(500)   | NULL     |                     |       |
|   7 | `country_code`    | character(2)             | NULL     |                     |       |
|   8 | `units`           | character varying(10)    | NOT NULL | `'metric'`          |       |
|   9 | `is_public`       | boolean                  | NOT NULL | `true`              |       |
|  10 | `created_at`      | timestamp with time zone | NOT NULL | `now()`             |       |
|  11 | `updated_at`      | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `user_profiles_handle_key` (UNIQUE) — `UNIQUE (handle)`
- `user_profiles_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `user_profiles_user_id_key` (UNIQUE) — `UNIQUE (user_id)`

Foreign keys:

| Constraint                           | Columns           | References         | On delete | On update | Deferrable |
| ------------------------------------ | ----------------- | ------------------ | --------- | --------- | ---------- |
| `user_profiles_avatar_asset_id_fkey` | `avatar_asset_id` | `media_assets`(id) | NO ACTION | NO ACTION | yes        |
| `user_profiles_user_id_fkey`         | `user_id`         | `users`(id)        | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                       | Definition                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------- |
| `user_profiles_handle_key`  | `CREATE UNIQUE INDEX user_profiles_handle_key ON public.user_profiles USING btree (handle)`   |
| `user_profiles_pkey`        | `CREATE UNIQUE INDEX user_profiles_pkey ON public.user_profiles USING btree (id)`             |
| `user_profiles_user_id_key` | `CREATE UNIQUE INDEX user_profiles_user_id_key ON public.user_profiles USING btree (user_id)` |

### `user_roles`

|   # | Column       | Type                     | Null     | Default | Notes |
| --: | ------------ | ------------------------ | -------- | ------- | ----- |
|   1 | `user_id`    | uuid                     | NOT NULL |         |       |
|   2 | `role_id`    | uuid                     | NOT NULL |         |       |
|   3 | `created_at` | timestamp with time zone | NOT NULL | `now()` |       |
|   4 | `updated_at` | timestamp with time zone | NOT NULL | `now()` |       |

Constraints:

- `user_roles_pkey` (PRIMARY KEY) — `PRIMARY KEY (user_id, role_id)`

Foreign keys:

| Constraint                | Columns   | References  | On delete | On update | Deferrable |
| ------------------------- | --------- | ----------- | --------- | --------- | ---------- |
| `user_roles_role_id_fkey` | `role_id` | `roles`(id) | NO ACTION | NO ACTION | yes        |
| `user_roles_user_id_fkey` | `user_id` | `users`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index             | Definition                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------- |
| `user_roles_pkey` | `CREATE UNIQUE INDEX user_roles_pkey ON public.user_roles USING btree (user_id, role_id)` |

### `user_vehicles`

A car in a users garage.

|   # | Column                     | Type                     | Null     | Default             | Notes |
| --: | -------------------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`                       | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `user_id`                  | uuid                     | NOT NULL |                     |       |
|   3 | `vehicle_configuration_id` | uuid                     | NOT NULL |                     |       |
|   4 | `nickname`                 | character varying(80)    | NULL     |                     |       |
|   5 | `color_name`               | character varying(60)    | NULL     |                     |       |
|   6 | `notes`                    | text                     | NULL     |                     |       |
|   7 | `is_public`                | boolean                  | NOT NULL | `false`             |       |
|   8 | `created_at`               | timestamp with time zone | NOT NULL | `now()`             |       |
|   9 | `updated_at`               | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `user_vehicles_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                                    | Columns                    | References                   | On delete | On update | Deferrable |
| --------------------------------------------- | -------------------------- | ---------------------------- | --------- | --------- | ---------- |
| `user_vehicles_user_id_fkey`                  | `user_id`                  | `users`(id)                  | NO ACTION | NO ACTION | yes        |
| `user_vehicles_vehicle_configuration_id_fkey` | `vehicle_configuration_id` | `vehicle_configurations`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                | Definition                                                                        |
| -------------------- | --------------------------------------------------------------------------------- |
| `ix_uveh_user`       | `CREATE INDEX ix_uveh_user ON public.user_vehicles USING btree (user_id)`         |
| `user_vehicles_pkey` | `CREATE UNIQUE INDEX user_vehicles_pkey ON public.user_vehicles USING btree (id)` |

### `users`

Account. Email stored lower-case (unique index on lower(email)). password_hash is Argon2id, null for social-only accounts.

|   # | Column              | Type                     | Null     | Default                     | Notes |
| --: | ------------------- | ------------------------ | -------- | --------------------------- | ----- |
|   1 | `id`                | uuid                     | NOT NULL | `gen_random_uuid()`         |       |
|   2 | `email`             | character varying(320)   | NOT NULL |                             |       |
|   3 | `password_hash`     | character varying(255)   | NULL     |                             |       |
|   4 | `status`            | account_status           | NOT NULL | `'pending'::account_status` |       |
|   5 | `email_verified_at` | timestamp with time zone | NULL     |                             |       |
|   6 | `locale_code`       | character varying(10)    | NULL     |                             |       |
|   7 | `last_login_at`     | timestamp with time zone | NULL     |                             |       |
|   8 | `created_at`        | timestamp with time zone | NOT NULL | `now()`                     |       |
|   9 | `updated_at`        | timestamp with time zone | NOT NULL | `now()`                     |       |

Constraints:

- `users_email_key` (UNIQUE) — `UNIQUE (email)`
- `users_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint               | Columns       | References      | On delete | On update | Deferrable |
| ------------------------ | ------------- | --------------- | --------- | --------- | ---------- |
| `users_locale_code_fkey` | `locale_code` | `locales`(code) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                  | Definition                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| `uq_users_email_lower` | `CREATE UNIQUE INDEX uq_users_email_lower ON public.users USING btree (lower((email)::text))` |
| `users_email_key`      | `CREATE UNIQUE INDEX users_email_key ON public.users USING btree (email)`                     |
| `users_pkey`           | `CREATE UNIQUE INDEX users_pkey ON public.users USING btree (id)`                             |

### `vehicle_3d_models`

A 3D vehicle. Scope can be generation, year or trim. Most specific scope wins at runtime. Several models per vehicle are allowed (e.g. facelift).

|   # | Column               | Type                     | Null     | Default                   | Notes |
| --: | -------------------- | ------------------------ | -------- | ------------------------- | ----- |
|   1 | `id`                 | uuid                     | NOT NULL | `gen_random_uuid()`       |       |
|   2 | `generation_id`      | uuid                     | NOT NULL |                           |       |
|   3 | `production_year_id` | uuid                     | NULL     |                           |       |
|   4 | `trim_id`            | uuid                     | NULL     |                           |       |
|   5 | `name`               | character varying(160)   | NOT NULL |                           |       |
|   6 | `version`            | integer                  | NOT NULL | `1`                       |       |
|   7 | `status`             | publish_status           | NOT NULL | `'draft'::publish_status` |       |
|   8 | `poly_count`         | integer                  | NULL     |                           |       |
|   9 | `license_id`         | uuid                     | NULL     |                           |       |
|  10 | `source_note`        | text                     | NULL     |                           |       |
|  11 | `created_at`         | timestamp with time zone | NOT NULL | `now()`                   |       |
|  12 | `updated_at`         | timestamp with time zone | NOT NULL | `now()`                   |       |

Constraints:

- `ck_v3d_published_has_license` (CHECK) — `CHECK (((status <> 'published'::publish_status) OR (license_id IS NOT NULL)))`
- `vehicle_3d_models_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                                  | Columns              | References             | On delete | On update | Deferrable |
| ------------------------------------------- | -------------------- | ---------------------- | --------- | --------- | ---------- |
| `vehicle_3d_models_generation_id_fkey`      | `generation_id`      | `generations`(id)      | NO ACTION | NO ACTION | yes        |
| `vehicle_3d_models_license_id_fkey`         | `license_id`         | `asset_licenses`(id)   | NO ACTION | NO ACTION | yes        |
| `vehicle_3d_models_production_year_id_fkey` | `production_year_id` | `production_years`(id) | NO ACTION | NO ACTION | yes        |
| `vehicle_3d_models_trim_id_fkey`            | `trim_id`            | `trims`(id)            | NO ACTION | NO ACTION | yes        |

Triggers:

- `trg_v3d_license_guard` → `license_guard()` — `trg_v3d_license_guard BEFORE INSERT OR UPDATE ON public.vehicle_3d_models FOR EACH ROW EXECUTE FUNCTION license_guard()`
- `trg_vehicle_3d_models_publishable` → `assert_3d_model_publishable()` — `trg_vehicle_3d_models_publishable BEFORE INSERT OR UPDATE OF status, license_id, poly_count ON public.vehicle_3d_models FOR EACH ROW EXECUTE FUNCTION assert_3d_model_publishable()`

Indexes:

| Index                                       | Definition                                                                                                                                                                    |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ix_vehicle_3d_models_generation_published` | `CREATE INDEX ix_vehicle_3d_models_generation_published ON public.vehicle_3d_models USING btree (generation_id) WHERE (status = 'published'::publish_status)`                 |
| `ix_vehicle_3d_models_trim_published`       | `CREATE INDEX ix_vehicle_3d_models_trim_published ON public.vehicle_3d_models USING btree (trim_id) WHERE ((status = 'published'::publish_status) AND (trim_id IS NOT NULL))` |
| `uq_v3d_version`                            | `CREATE UNIQUE INDEX uq_v3d_version ON public.vehicle_3d_models USING btree (generation_id, name, version)`                                                                   |
| `vehicle_3d_models_pkey`                    | `CREATE UNIQUE INDEX vehicle_3d_models_pkey ON public.vehicle_3d_models USING btree (id)`                                                                                     |

### `vehicle_configurations`

The exact specifiable vehicle: Manufacturer \> Model \> Generation \> Production Year \> Trim \> Engine Configuration (+ gearbox + drivetrain). Garage, builds and compatibility point here or at a parent level.

|   # | Column                    | Type                     | Null     | Default                             | Notes                                                                                              |
| --: | ------------------------- | ------------------------ | -------- | ----------------------------------- | -------------------------------------------------------------------------------------------------- |
|   1 | `id`                      | uuid                     | NOT NULL | `gen_random_uuid()`                 |                                                                                                    |
|   2 | `trim_id`                 | uuid                     | NOT NULL |                                     |                                                                                                    |
|   3 | `engine_configuration_id` | uuid                     | NOT NULL |                                     |                                                                                                    |
|   4 | `transmission_id`         | uuid                     | NOT NULL |                                     |                                                                                                    |
|   5 | `drivetrain_id`           | uuid                     | NOT NULL |                                     |                                                                                                    |
|   6 | `is_default`              | boolean                  | NOT NULL | `false`                             |                                                                                                    |
|   7 | `content_level`           | smallint                 | NOT NULL | `1`                                 |                                                                                                    |
|   8 | `verification_status`     | verification_status      | NOT NULL | `'unverified'::verification_status` |                                                                                                    |
|   9 | `source_id`               | uuid                     | NULL     |                                     |                                                                                                    |
|  10 | `created_at`              | timestamp with time zone | NOT NULL | `now()`                             |                                                                                                    |
|  11 | `updated_at`              | timestamp with time zone | NOT NULL | `now()`                             |                                                                                                    |
|  12 | `price_amount`            | numeric(12,2)            | NULL     |                                     | The figure the source record states, in price_currency. NULL means the record states none.         |
|  13 | `price_currency`          | character(3)             | NULL     |                                     |                                                                                                    |
|  14 | `price_type`              | text                     | NULL     |                                     | starting_price \| list_price \| price_on_request. NULL means the record does not classify a price. |
|  15 | `acceleration_0_100_s`    | numeric(4,2)             | NULL     |                                     | Seconds, 0-100 km/h, as the source record states it. NULL means the record states none.            |
|  16 | `verified_by`             | uuid                     | NULL     |                                     |                                                                                                    |
|  17 | `verified_at`             | timestamp with time zone | NULL     |                                     |                                                                                                    |

Constraints:

- `ck_vcfg_content_level` (CHECK) — `CHECK (((content_level >= 1) AND (content_level <= 5)))`
- `ck_vehicle_configurations_verified_fields` (CHECK) — `CHECK (((verification_status <> 'verified'::verification_status) OR ((verified_by IS NOT NULL) AND (verified_at IS NOT NULL)))) NOT VALID`
- `vehicle_configurations_acceleration_check` (CHECK) — `CHECK (((acceleration_0_100_s IS NULL) OR (acceleration_0_100_s > (0)::numeric)))`
- `vehicle_configurations_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `vehicle_configurations_price_complete_check` (CHECK) — `CHECK ((((price_type IS NULL) AND (price_amount IS NULL) AND (price_currency IS NULL)) OR ((price_type = 'price_on_request'::text) AND (price_amount IS NULL)) OR ((price_type = ANY (ARRAY['starting_price'::text, 'list_price'::text])) AND (price_amount IS NOT NULL) AND (price_amount >= (0)::numeric) AND (price_currency IS NOT NULL))))`
- `vehicle_configurations_price_type_check` (CHECK) — `CHECK (((price_type IS NULL) OR (price_type = ANY (ARRAY['starting_price'::text, 'list_price'::text, 'price_on_request'::text]))))`

Foreign keys:

| Constraint                                            | Columns                   | References                  | On delete | On update | Deferrable |
| ----------------------------------------------------- | ------------------------- | --------------------------- | --------- | --------- | ---------- |
| `vehicle_configurations_content_level_fkey`           | `content_level`           | `content_levels`(level)     | NO ACTION | NO ACTION | yes        |
| `vehicle_configurations_drivetrain_id_fkey`           | `drivetrain_id`           | `drivetrains`(id)           | NO ACTION | NO ACTION | yes        |
| `vehicle_configurations_engine_configuration_id_fkey` | `engine_configuration_id` | `engine_configurations`(id) | NO ACTION | NO ACTION | yes        |
| `vehicle_configurations_source_id_fkey`               | `source_id`               | `data_sources`(id)          | NO ACTION | NO ACTION | yes        |
| `vehicle_configurations_transmission_id_fkey`         | `transmission_id`         | `transmissions`(id)         | NO ACTION | NO ACTION | yes        |
| `vehicle_configurations_trim_id_fkey`                 | `trim_id`                 | `trims`(id)                 | NO ACTION | NO ACTION | yes        |
| `vehicle_configurations_verified_by_fkey`             | `verified_by`             | `users`(id)                 | NO ACTION | NO ACTION | yes        |

Triggers:

- `trg_vcfg_level_guard` → `vcfg_level_guard()` — `trg_vcfg_level_guard BEFORE INSERT OR UPDATE OF content_level, trim_id ON public.vehicle_configurations FOR EACH ROW EXECUTE FUNCTION vcfg_level_guard()`
- `trg_vdv_require_approval` → `vdv_require_approval()` — `trg_vdv_require_approval BEFORE INSERT OR UPDATE ON public.vehicle_configurations FOR EACH ROW EXECUTE FUNCTION vdv_require_approval()`
- `trg_vehicle_configurations_verification_status_audit` → `verification_status_audit()` — `trg_vehicle_configurations_verification_status_audit AFTER INSERT OR UPDATE OF verification_status ON public.vehicle_configurations FOR EACH ROW EXECUTE FUNCTION verification_status_audit()`

Indexes:

| Index                                  | Definition                                                                                                                                                 |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ix_vcfg_engcfg`                       | `CREATE INDEX ix_vcfg_engcfg ON public.vehicle_configurations USING btree (engine_configuration_id)`                                                       |
| `ix_vcfg_trim`                         | `CREATE INDEX ix_vcfg_trim ON public.vehicle_configurations USING btree (trim_id)`                                                                         |
| `ix_vehicle_configurations_spec_block` | `CREATE INDEX ix_vehicle_configurations_spec_block ON public.vehicle_configurations USING btree (engine_configuration_id, transmission_id, drivetrain_id)` |
| `uq_vehicle_config`                    | `CREATE UNIQUE INDEX uq_vehicle_config ON public.vehicle_configurations USING btree (trim_id, engine_configuration_id, transmission_id, drivetrain_id)`    |
| `uq_vehicle_config_per_trim`           | `CREATE UNIQUE INDEX uq_vehicle_config_per_trim ON public.vehicle_configurations USING btree (trim_id)`                                                    |
| `vehicle_configurations_pkey`          | `CREATE UNIQUE INDEX vehicle_configurations_pkey ON public.vehicle_configurations USING btree (id)`                                                        |

### `vehicle_customization_slots`

What each vehicle can customize and where it attaches in the GLB (node_name). This is what makes support per vehicle.

|   # | Column                | Type                     | Null     | Default             | Notes |
| --: | --------------------- | ------------------------ | -------- | ------------------- | ----- |
|   1 | `id`                  | uuid                     | NOT NULL | `gen_random_uuid()` |       |
|   2 | `vehicle_3d_model_id` | uuid                     | NOT NULL |                     |       |
|   3 | `category_id`         | uuid                     | NOT NULL |                     |       |
|   4 | `node_name`           | character varying(120)   | NOT NULL |                     |       |
|   5 | `is_required`         | boolean                  | NOT NULL | `false`             |       |
|   6 | `max_selections`      | smallint                 | NOT NULL | `1`                 |       |
|   7 | `anchor_data`         | jsonb                    | NULL     |                     |       |
|   8 | `created_at`          | timestamp with time zone | NOT NULL | `now()`             |       |
|   9 | `updated_at`          | timestamp with time zone | NOT NULL | `now()`             |       |

Constraints:

- `vehicle_customization_slots_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                                             | Columns               | References                     | On delete | On update | Deferrable |
| ------------------------------------------------------ | --------------------- | ------------------------------ | --------- | --------- | ---------- |
| `vehicle_customization_slots_category_id_fkey`         | `category_id`         | `customization_categories`(id) | NO ACTION | NO ACTION | yes        |
| `vehicle_customization_slots_vehicle_3d_model_id_fkey` | `vehicle_3d_model_id` | `vehicle_3d_models`(id)        | NO ACTION | NO ACTION | yes        |

Indexes:

| Index                              | Definition                                                                                                                    |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `uq_slot`                          | `CREATE UNIQUE INDEX uq_slot ON public.vehicle_customization_slots USING btree (vehicle_3d_model_id, category_id, node_name)` |
| `vehicle_customization_slots_pkey` | `CREATE UNIQUE INDEX vehicle_customization_slots_pkey ON public.vehicle_customization_slots USING btree (id)`                 |

### `vehicle_images`

Exterior and interior images. trim_id is optional when the image fits the whole year.

|   # | Column               | Type                     | Null     | Default                   | Notes |
| --: | -------------------- | ------------------------ | -------- | ------------------------- | ----- |
|   1 | `id`                 | uuid                     | NOT NULL | `gen_random_uuid()`       |       |
|   2 | `production_year_id` | uuid                     | NOT NULL |                           |       |
|   3 | `trim_id`            | uuid                     | NULL     |                           |       |
|   4 | `media_asset_id`     | uuid                     | NOT NULL |                           |       |
|   5 | `view_type`          | image_view               | NOT NULL |                           |       |
|   6 | `angle`              | character varying(30)    | NULL     |                           |       |
|   7 | `color_name`         | character varying(60)    | NULL     |                           |       |
|   8 | `sort_order`         | smallint                 | NULL     | `0`                       |       |
|   9 | `is_primary`         | boolean                  | NOT NULL | `false`                   |       |
|  10 | `license_id`         | uuid                     | NULL     |                           |       |
|  11 | `status`             | publish_status           | NOT NULL | `'draft'::publish_status` |       |
|  12 | `created_at`         | timestamp with time zone | NOT NULL | `now()`                   |       |
|  13 | `updated_at`         | timestamp with time zone | NOT NULL | `now()`                   |       |

Constraints:

- `ck_vimg_published_has_license` (CHECK) — `CHECK (((status <> 'published'::publish_status) OR (license_id IS NOT NULL)))`
- `vehicle_images_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                               | Columns              | References             | On delete | On update | Deferrable |
| ---------------------------------------- | -------------------- | ---------------------- | --------- | --------- | ---------- |
| `vehicle_images_license_id_fkey`         | `license_id`         | `asset_licenses`(id)   | NO ACTION | NO ACTION | yes        |
| `vehicle_images_media_asset_id_fkey`     | `media_asset_id`     | `media_assets`(id)     | NO ACTION | NO ACTION | yes        |
| `vehicle_images_production_year_id_fkey` | `production_year_id` | `production_years`(id) | NO ACTION | NO ACTION | yes        |
| `vehicle_images_trim_id_fkey`            | `trim_id`            | `trims`(id)            | NO ACTION | NO ACTION | yes        |

Triggers:

- `trg_vimg_license_guard` → `license_guard()` — `trg_vimg_license_guard BEFORE INSERT OR UPDATE ON public.vehicle_images FOR EACH ROW EXECUTE FUNCTION license_guard()`

Indexes:

| Index                              | Definition                                                                                                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ix_vehicle_images_py_published`   | `CREATE INDEX ix_vehicle_images_py_published ON public.vehicle_images USING btree (production_year_id, is_primary DESC, sort_order, created_at) WHERE (status = 'published'::publish_status)` |
| `ix_vehicle_images_trim_published` | `CREATE INDEX ix_vehicle_images_trim_published ON public.vehicle_images USING btree (trim_id) WHERE ((status = 'published'::publish_status) AND (trim_id IS NOT NULL))`                       |
| `ix_vimg_year_view`                | `CREATE INDEX ix_vimg_year_view ON public.vehicle_images USING btree (production_year_id, view_type, sort_order)`                                                                             |
| `vehicle_images_pkey`              | `CREATE UNIQUE INDEX vehicle_images_pkey ON public.vehicle_images USING btree (id)`                                                                                                           |

### `vehicle_models`

A model name (M4). NOT a unique vehicle configuration. Generations, years, trims and engines hang below it.

|   # | Column       | Type                     | Null     | Default                   | Notes |
| --: | ------------ | ------------------------ | -------- | ------------------------- | ----- |
|   1 | `id`         | uuid                     | NOT NULL | `gen_random_uuid()`       |       |
|   2 | `brand_id`   | uuid                     | NOT NULL |                           |       |
|   3 | `name`       | character varying(120)   | NOT NULL |                           |       |
|   4 | `slug`       | character varying(160)   | NOT NULL |                           |       |
|   5 | `body_style` | character varying(40)    | NULL     |                           |       |
|   6 | `segment`    | character varying(40)    | NULL     |                           |       |
|   7 | `status`     | publish_status           | NOT NULL | `'draft'::publish_status` |       |
|   8 | `created_at` | timestamp with time zone | NOT NULL | `now()`                   |       |
|   9 | `updated_at` | timestamp with time zone | NOT NULL | `now()`                   |       |

Constraints:

- `vehicle_models_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `uq_model_slug_per_brand` (UNIQUE) — `UNIQUE (brand_id, slug)` — added by `0046`; it replaced
  `vehicle_models_slug_key` (`UNIQUE (slug)`), because two brands sell a Duster and two a Leon

Foreign keys:

| Constraint                     | Columns    | References   | On delete | On update | Deferrable |
| ------------------------------ | ---------- | ------------ | --------- | --------- | ---------- |
| `vehicle_models_brand_id_fkey` | `brand_id` | `brands`(id) | NO ACTION | NO ACTION | yes        |

Indexes:

| Index | Definition |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------- | --- | ---------- | --- | ----------------------------- |
| `ix_model_status` | `CREATE INDEX ix_model_status ON public.vehicle_models USING btree (status)` |
| `ix_search_vehicle_models_doc` | `CREATE INDEX ix_search_vehicle_models_doc ON public.vehicle_models USING gin (search_normalize((((name)::text |     | ' '::text) |     | (slug)::text)) gin_trgm_ops)` |
| `uq_model_name` | `CREATE UNIQUE INDEX uq_model_name ON public.vehicle_models USING btree (brand_id, name)` |
| `vehicle_models_pkey` | `CREATE UNIQUE INDEX vehicle_models_pkey ON public.vehicle_models USING btree (id)` |
| `uq_model_slug_per_brand` | `CREATE UNIQUE INDEX uq_model_slug_per_brand ON public.vehicle_models USING btree (brand_id, slug)` (0046) |

### `vehicle_slot_options`

Vehicle-part relationship: which options fit which slot of which 3D vehicle.

|   # | Column                | Type                     | Null     | Default                             | Notes |
| --: | --------------------- | ------------------------ | -------- | ----------------------------------- | ----- |
|   1 | `slot_id`             | uuid                     | NOT NULL |                                     |       |
|   2 | `option_id`           | uuid                     | NOT NULL |                                     |       |
|   3 | `is_default`          | boolean                  | NOT NULL | `false`                             |       |
|   4 | `sort_order`          | smallint                 | NULL     | `0`                                 |       |
|   5 | `verification_status` | verification_status      | NOT NULL | `'unverified'::verification_status` |       |
|   6 | `created_at`          | timestamp with time zone | NOT NULL | `now()`                             |       |
|   7 | `updated_at`          | timestamp with time zone | NOT NULL | `now()`                             |       |
|   8 | `id`                  | uuid                     | NOT NULL | `gen_random_uuid()`                 |       |
|   9 | `source_id`           | uuid                     | NULL     |                                     |       |
|  10 | `verified_by`         | uuid                     | NULL     |                                     |       |
|  11 | `verified_at`         | timestamp with time zone | NULL     |                                     |       |

Constraints:

- `ck_vehicle_slot_options_verified_fields` (CHECK) — `CHECK (((verification_status <> 'verified'::verification_status) OR ((verified_by IS NOT NULL) AND (verified_at IS NOT NULL))))`
- `uq_vehicle_slot_options_id` (UNIQUE) — `UNIQUE (id)`
- `vehicle_slot_options_pkey` (PRIMARY KEY) — `PRIMARY KEY (slot_id, option_id)`

Foreign keys:

| Constraint                              | Columns       | References                        | On delete | On update | Deferrable |
| --------------------------------------- | ------------- | --------------------------------- | --------- | --------- | ---------- |
| `vehicle_slot_options_option_id_fkey`   | `option_id`   | `customization_options`(id)       | NO ACTION | NO ACTION | yes        |
| `vehicle_slot_options_slot_id_fkey`     | `slot_id`     | `vehicle_customization_slots`(id) | NO ACTION | NO ACTION | yes        |
| `vehicle_slot_options_source_id_fkey`   | `source_id`   | `data_sources`(id)                | NO ACTION | NO ACTION | yes        |
| `vehicle_slot_options_verified_by_fkey` | `verified_by` | `users`(id)                       | NO ACTION | NO ACTION | yes        |

Triggers:

- `trg_vdv_require_approval` → `vdv_require_approval()` — `trg_vdv_require_approval BEFORE INSERT OR UPDATE ON public.vehicle_slot_options FOR EACH ROW EXECUTE FUNCTION vdv_require_approval()`
- `trg_vehicle_slot_options_fitment` → `assert_slot_option_fitment()` — `trg_vehicle_slot_options_fitment BEFORE INSERT OR UPDATE OF option_id, verification_status ON public.vehicle_slot_options FOR EACH ROW EXECUTE FUNCTION assert_slot_option_fitment()`
- `trg_vehicle_slot_options_verification_status_audit` → `verification_status_audit()` — `trg_vehicle_slot_options_verification_status_audit AFTER INSERT OR UPDATE OF verification_status ON public.vehicle_slot_options FOR EACH ROW EXECUTE FUNCTION verification_status_audit()`

Indexes:

| Index                        | Definition                                                                                                      |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `uq_vehicle_slot_options_id` | `CREATE UNIQUE INDEX uq_vehicle_slot_options_id ON public.vehicle_slot_options USING btree (id)`                |
| `vehicle_slot_options_pkey`  | `CREATE UNIQUE INDEX vehicle_slot_options_pkey ON public.vehicle_slot_options USING btree (slot_id, option_id)` |

### `vehicle_specifications`

Long-tail specs as typed rows. CHECK exactly one of value_number, value_text is set.

|   # | Column                     | Type                     | Null     | Default                             | Notes |
| --: | -------------------------- | ------------------------ | -------- | ----------------------------------- | ----- |
|   1 | `id`                       | uuid                     | NOT NULL | `gen_random_uuid()`                 |       |
|   2 | `vehicle_configuration_id` | uuid                     | NOT NULL |                                     |       |
|   3 | `definition_id`            | uuid                     | NOT NULL |                                     |       |
|   4 | `value_number`             | numeric(14,4)            | NULL     |                                     |       |
|   5 | `value_text`               | text                     | NULL     |                                     |       |
|   6 | `verification_status`      | verification_status      | NOT NULL | `'unverified'::verification_status` |       |
|   7 | `source_id`                | uuid                     | NULL     |                                     |       |
|   8 | `created_at`               | timestamp with time zone | NOT NULL | `now()`                             |       |
|   9 | `updated_at`               | timestamp with time zone | NOT NULL | `now()`                             |       |
|  10 | `verified_by`              | uuid                     | NULL     |                                     |       |
|  11 | `verified_at`              | timestamp with time zone | NULL     |                                     |       |

Constraints:

- `ck_vehicle_specifications_verified_fields` (CHECK) — `CHECK (((verification_status <> 'verified'::verification_status) OR ((verified_by IS NOT NULL) AND (verified_at IS NOT NULL)))) NOT VALID`
- `ck_vspec_exactly_one_value` (CHECK) — `CHECK (((((value_number IS NOT NULL))::integer + ((value_text IS NOT NULL))::integer) = 1))`
- `vehicle_specifications_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

| Constraint                                             | Columns                    | References                      | On delete | On update | Deferrable |
| ------------------------------------------------------ | -------------------------- | ------------------------------- | --------- | --------- | ---------- |
| `vehicle_specifications_definition_id_fkey`            | `definition_id`            | `specification_definitions`(id) | NO ACTION | NO ACTION | yes        |
| `vehicle_specifications_source_id_fkey`                | `source_id`                | `data_sources`(id)              | NO ACTION | NO ACTION | yes        |
| `vehicle_specifications_vehicle_configuration_id_fkey` | `vehicle_configuration_id` | `vehicle_configurations`(id)    | NO ACTION | NO ACTION | yes        |
| `vehicle_specifications_verified_by_fkey`              | `verified_by`              | `users`(id)                     | NO ACTION | NO ACTION | yes        |

Triggers:

- `trg_vdv_require_approval` → `vdv_require_approval()` — `trg_vdv_require_approval BEFORE INSERT OR UPDATE ON public.vehicle_specifications FOR EACH ROW EXECUTE FUNCTION vdv_require_approval()`
- `trg_vehicle_specifications_verification_status_audit` → `verification_status_audit()` — `trg_vehicle_specifications_verification_status_audit AFTER INSERT OR UPDATE OF verification_status ON public.vehicle_specifications FOR EACH ROW EXECUTE FUNCTION verification_status_audit()`

Indexes:

| Index                         | Definition                                                                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `uq_vehicle_spec`             | `CREATE UNIQUE INDEX uq_vehicle_spec ON public.vehicle_specifications USING btree (vehicle_configuration_id, definition_id)` |
| `vehicle_specifications_pkey` | `CREATE UNIQUE INDEX vehicle_specifications_pkey ON public.vehicle_specifications USING btree (id)`                          |

### `verification_audit`

Append-only trail of data verification levels. A record's level is its newest row here; no row means unknown. No UPDATE and no DELETE: a correction is a new row. Protection: BEFORE UPDATE OR DELETE (row) and BEFORE TRUNCATE (statement) both raise. Limits: the table owner can DISABLE TRIGGER, nothing prevents DROP TABLE, and the real lock is a role holding INSERT and SELECT only (M2).

|   # | Column             | Type                     | Null     | Default                                          | Notes                                                                                                                                                                                         |
| --: | ------------------ | ------------------------ | -------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|   1 | `id`               | bigint                   | NOT NULL | `nextval('verification_audit_id_seq'::regclass)` |                                                                                                                                                                                               |
|   2 | `table_name`       | character varying(63)    | NOT NULL |                                                  | Physical table the record lives in (e.g. vehicle_configurations). No FK: the trail covers many tables.                                                                                        |
|   3 | `record_id`        | uuid                     | NOT NULL |                                                  | Primary key of the record in table_name. The pair is the join key; a polymorphic FK cannot exist in PostgreSQL. vehicle_slot_options is identified by its surrogate id column, added in 0010. |
|   4 | `old_status`       | verification_status      | NULL     |                                                  | The level this row replaces. NULL only on the first row for a record.                                                                                                                         |
|   5 | `new_status`       | verification_status      | NOT NULL |                                                  | The level from this row onward. Newest row wins.                                                                                                                                              |
|   6 | `confidence_level` | integer                  | NULL     |                                                  |                                                                                                                                                                                               |
|   7 | `reviewer`         | character varying(120)   | NULL     |                                                  | Who recorded the level: a person's name, or a reserved machine actor such as system:seed or system:migration-0010. NULL means the writer did not say who it was, which the report counts.     |
|   8 | `reason`           | text                     | NULL     |                                                  | Why the level changed, with the sources when the level is verified. A level change with no reason is a defect, not a shorthand.                                                               |
|   9 | `at`               | timestamp with time zone | NOT NULL | `now()`                                          |                                                                                                                                                                                               |

Constraints:

- `ck_verification_audit_confidence` (CHECK) — `CHECK (((confidence_level IS NULL) OR ((confidence_level >= 0) AND (confidence_level <= 100))))`
- `verification_audit_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Triggers:

- `trg_verification_audit_no_truncate` → `verification_audit_append_only()` — `trg_verification_audit_no_truncate BEFORE TRUNCATE ON public.verification_audit FOR EACH STATEMENT EXECUTE FUNCTION verification_audit_append_only()`
- `trg_verification_audit_no_update_or_delete` → `verification_audit_append_only()` — `trg_verification_audit_no_update_or_delete BEFORE DELETE OR UPDATE ON public.verification_audit FOR EACH ROW EXECUTE FUNCTION verification_audit_append_only()`

Indexes:

| Index                          | Definition                                                                                                            |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `ix_verification_audit_record` | `CREATE INDEX ix_verification_audit_record ON public.verification_audit USING btree (table_name, record_id, at DESC)` |
| `verification_audit_pkey`      | `CREATE UNIQUE INDEX verification_audit_pkey ON public.verification_audit USING btree (id)`                           |

## `vdv_internal.approval_context`

The one table outside `public`. `0012_confidence_guard.sql` creates it so the verification
guard can prove that an approval came from `fn_approve_verified` and not from a client that
merely set `app.actor` and `app.confidence`. `REVOKE ALL` keeps it away from `PUBLIC`, and a
row lives only for the statement that wrote it: `fn_approve_verified` inserts it, the
`trg_vdv_require_approval` trigger deletes it in the same call, and the function then raises if
it is still there. It holds no catalogue data.

| Column        | Type    | Null     | Default                               |
| ------------- | ------- | -------- | ------------------------------------- |
| `backend_pid` | integer | NOT NULL |                                       |
| `table_name`  | text    | NOT NULL |                                       |
| `record_id`   | uuid    | NOT NULL |                                       |
| `actor_id`    | uuid    | NOT NULL |                                       |
| `confidence`  | integer | NOT NULL | CHECK (confidence BETWEEN 90 AND 100) |

`backend_pid` is the primary key, so one backend can hold at most one approval at a time.

## Added by `0014_contact_users.sql` (WP15)

Two tables, measured the same way as everything above: a fresh database built by the
migration chain, read through `information_schema` and `pg_catalog`.

This branch's chain is `0001` … `0014`, so the totals below also include `0013`
(`currencies`, `exchange_rates`, WP14) and `0018` (the CC-BY-SA guard), which arrived from
their own pull requests. The delta column is what `0014` alone adds, measured by running
the same queries before and after it on the same server.

| Object                   | This branch (0001–0014) | Delta from 0014 |
| ------------------------ | ----------------------: | --------------: |
| Tables in `public`       |                  **69** |              +2 |
| Foreign keys in `public` |                 **136** |              +1 |
| Columns                  |                 **633** |             +14 |
| Indexes                  |                 **180** |              +5 |
| Non-FK constraints       |                 **155** |             +13 |
| Triggers (non-internal)  |                  **28** |               0 |

The one foreign key `0014` adds is `contact_messages.handled_by` → `users(id)`. Neither
table asserts anything about a vehicle, so neither carries `source_id` or
`verification_status`.

### `contact_messages`

A message submitted from the public /contact form. `status` says whether anyone has picked it up; `handled_by` and `handled_at` record who closed it and when, and the table refuses a closed row with neither.

|   # | Column       | Type                     | Null     | Default                    |
| --: | ------------ | ------------------------ | -------- | -------------------------- |
|   1 | `id`         | uuid                     | NOT NULL | `gen_random_uuid()`        |
|   2 | `name`       | character varying(120)   | NOT NULL |                            |
|   3 | `email`      | character varying(320)   | NOT NULL |                            |
|   4 | `subject`    | character varying(160)   | NULL     |                            |
|   5 | `body`       | text                     | NOT NULL |                            |
|   6 | `status`     | character varying(16)    | NOT NULL | `'new'::character varying` |
|   7 | `created_at` | timestamp with time zone | NOT NULL | `now()`                    |
|   8 | `handled_at` | timestamp with time zone | NULL     |                            |
|   9 | `handled_by` | uuid                     | NULL     |                            |

Constraints:

- `contact_messages_body_not_blank` (CHECK) — `CHECK ((length(btrim(body)) > 0))`
- `contact_messages_closed_is_handled` (CHECK) — `CHECK ((((status)::text <> 'closed'::text) OR (handled_at IS NOT NULL)))`
- `contact_messages_email_lower` (CHECK) — `CHECK (((email)::text = lower((email)::text)))`
- `contact_messages_email_shape` (CHECK) — `CHECK (((email)::text ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'::text))`
- `contact_messages_handled_pair` (CHECK) — `CHECK (((handled_at IS NULL) = (handled_by IS NULL)))`
- `contact_messages_name_not_blank` (CHECK) — `CHECK ((length(btrim((name)::text)) > 0))`
- `contact_messages_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`
- `contact_messages_status_known` (CHECK) — `CHECK (((status)::text = ANY ((ARRAY['new'::character varying, 'in_progress'::character varying, 'closed'::character varying])::text[])))`

Foreign keys:

| Constraint                         | Definition                                      |
| ---------------------------------- | ----------------------------------------------- |
| `contact_messages_handled_by_fkey` | `FOREIGN KEY (handled_by) REFERENCES users(id)` |

Indexes:

| Index                        | Definition                                                                                                 |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `contact_messages_pkey`      | `CREATE UNIQUE INDEX contact_messages_pkey ON public.contact_messages USING btree (id)`                    |
| `idx_contact_messages_queue` | `CREATE INDEX idx_contact_messages_queue ON public.contact_messages USING btree (status, created_at DESC)` |

### `user_accounts`

A person's account identity: an email address, a phone number, or both. It holds no credential and no role, so a row here grants no access to anything; `users` (0001) remains the login identity.

|   # | Column       | Type                     | Null     | Default                     |
| --: | ------------ | ------------------------ | -------- | --------------------------- |
|   1 | `id`         | uuid                     | NOT NULL | `gen_random_uuid()`         |
|   2 | `email`      | character varying(320)   | NULL     |                             |
|   3 | `phone`      | character varying(16)    | NULL     |                             |
|   4 | `status`     | account_status           | NOT NULL | `'pending'::account_status` |
|   5 | `created_at` | timestamp with time zone | NOT NULL | `now()`                     |

Constraints:

- `user_accounts_email_lower` (CHECK) — `CHECK (((email IS NULL) OR ((email)::text = lower((email)::text))))`
- `user_accounts_email_shape` (CHECK) — `CHECK (((email IS NULL) OR ((email)::text ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'::text)))`
- `user_accounts_identity_present` (CHECK) — `CHECK (((email IS NOT NULL) OR (phone IS NOT NULL)))`
- `user_accounts_phone_e164` (CHECK) — `CHECK (((phone IS NULL) OR ((phone)::text ~ '^\+[1-9][0-9]{7,14}$'::text)))`
- `user_accounts_pkey` (PRIMARY KEY) — `PRIMARY KEY (id)`

Foreign keys:

None.

Indexes:

| Index                    | Definition                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `user_accounts_pkey`     | `CREATE UNIQUE INDEX user_accounts_pkey ON public.user_accounts USING btree (id)`                                  |
| `ux_user_accounts_email` | `CREATE UNIQUE INDEX ux_user_accounts_email ON public.user_accounts USING btree (email) WHERE (email IS NOT NULL)` |
| `ux_user_accounts_phone` | `CREATE UNIQUE INDEX ux_user_accounts_phone ON public.user_accounts USING btree (phone) WHERE (phone IS NOT NULL)` |

## What this document does not claim

- It does not describe the seed data, the dataset files under `data/`, or the API DTOs. It
  describes the physical schema only.
- It does not restate what a column _should_ mean where the schema itself does not say. Where
  the database carries a comment, it is quoted in the Notes column; where it does not, the
  note is empty rather than invented.
- The per-table row counts are not here on purpose: a fresh migrated database is empty, and a
  seeded one changes with every ingestion run. Counts belong in the ingestion reports, which
  carry the run that produced them.
