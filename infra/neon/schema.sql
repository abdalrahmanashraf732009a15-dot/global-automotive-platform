-- ---------------------------------------------------------------------------
-- VISION: first-pass schema for a fresh Neon database (vision-prod)
--
-- GENERATED FILE. Do not edit it by hand; regenerate it from the migrations.
--
-- Source : packages/db/migrations/0001 to 0008_car_row_uniqueness.sql, Up halves only, in file
--          order, at commit e56933929f421efb0223c3a059d59837190a3f3e
--          (feat/vision-phase-a, generated 2026-12-12).
-- Built  : each section below is the Up half of the migration named above it,
--          byte for byte, followed by the node-pg-migrate ledger rows.
--
-- This is not a migration. It lives outside packages/db/migrations, so
-- node-pg-migrate never reads it, and no CI job runs it. The supported path for
-- a fresh database is `pnpm db:migrate:deploy`, which applies the same eight
-- migrations and writes the same ledger rows this file writes.
--
-- Why it exists: the owner creates the Neon project by hand
-- (infra/neon/README.md), and one paste in the SQL editor is easier to review
-- than eight files in order.
--
-- Verified: every section is byte-identical to its migration, and the finished
-- file was re-read and each section compared back to its source. The file
-- creates 64 tables.
-- Not verified: this file was not executed against a PostgreSQL server in this
-- change. No database was created. The first run is the owner's. Everything is
-- inside one transaction, so a bad statement stops the script instead of leaving
-- half a schema behind.
--
-- Requires PostgreSQL 13 or newer: gen_random_uuid() is built in from 13.
-- CI runs the migrations on PostgreSQL 16.
-- ---------------------------------------------------------------------------

BEGIN;

-- >>> BEGIN 0001_baseline_v1.3.1  (0001_baseline_v1.3.1.sql, Up half, sha256 4ea77c9abaab75f6cf6d0baffe93678ae48eab19220e6efcb66ff5df59dacb07)
-- (verbatim copy of DATABASE_SCHEMA_postgres_v1.3.1.sql from Stage 01; only these two marker lines were added)
-- DATABASE_SCHEMA_postgres.sql | Global Automotive Platform | Phase 01 v1.3.1 (SQL content unchanged since v1.2, header label only) | PostgreSQL 15 or newer
-- Part 1 is generated from DATABASE_ERD.dbml. Part 2 (CONSTRAINTS) is hand-written SQL.
-- Needs gen_random_uuid() (built in since PostgreSQL 13).

CREATE TYPE "publish_status" AS ENUM (
  'draft',
  'in_review',
  'published',
  'archived'
);

CREATE TYPE "verification_status" AS ENUM (
  'unverified',
  'in_review',
  'verified',
  'rejected',
  'deprecated'
);

CREATE TYPE "image_view" AS ENUM (
  'exterior',
  'interior',
  'detail'
);

CREATE TYPE "asset_kind" AS ENUM (
  'body',
  'wheel',
  'part',
  'interior',
  'environment',
  'texture_pack'
);

CREATE TYPE "visibility" AS ENUM (
  'private',
  'unlisted',
  'public'
);

CREATE TYPE "account_status" AS ENUM (
  'pending',
  'active',
  'suspended',
  'deleted'
);

CREATE TYPE "order_status" AS ENUM (
  'pending',
  'paid',
  'shipped',
  'delivered',
  'cancelled',
  'refunded'
);

CREATE TYPE "article_type" AS ENUM (
  'news',
  'article',
  'guide',
  'technical'
);

CREATE TABLE "locales" (
  "code" varchar(10) PRIMARY KEY,
  "name" varchar(60) NOT NULL,
  "direction" varchar(3) NOT NULL DEFAULT 'ltr',
  "is_enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "translations" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "entity_type" varchar(60) NOT NULL,
  "entity_id" uuid NOT NULL,
  "field" varchar(60) NOT NULL,
  "locale_code" varchar(10) NOT NULL,
  "value" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "media_assets" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "storage_key" varchar(500) UNIQUE NOT NULL,
  "mime_type" varchar(100) NOT NULL,
  "byte_size" bigint NOT NULL,
  "width" int,
  "height" int,
  "checksum_sha256" char(64) NOT NULL,
  "alt_text" varchar(300),
  "uploaded_by" uuid,
  "license_id" uuid,
  "status" publish_status NOT NULL DEFAULT 'draft',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "data_sources" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "name" varchar(200) NOT NULL,
  "url" varchar(500),
  "license_id" uuid,
  "retrieved_at" date,
  "notes" text,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "asset_licenses" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "license_type" varchar(60) NOT NULL,
  "source_url" varchar(500) NOT NULL,
  "source_name" varchar(200) NOT NULL,
  "commercial_use_allowed" boolean NOT NULL,
  "modification_allowed" boolean,
  "attribution_required" boolean,
  "attribution_text" text,
  "redistribution_allowed" boolean,
  "brand_logo_rights" boolean,
  "verification_status" verification_status NOT NULL DEFAULT 'unverified',
  "verified_by" uuid,
  "verified_at" timestamptz,
  "evidence_media_asset_id" uuid,
  "notes" text,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "content_levels" (
  "level" smallint PRIMARY KEY,
  "code" varchar(30) UNIQUE NOT NULL,
  "name" varchar(80) NOT NULL,
  "description" text NOT NULL,
  "requires_approved_license" boolean NOT NULL DEFAULT false,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "actor_user_id" uuid,
  "action" varchar(60) NOT NULL,
  "entity_type" varchar(60) NOT NULL,
  "entity_id" uuid,
  "changes" jsonb,
  "ip_address" inet,
  "created_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "manufacturers" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "name" varchar(120) UNIQUE NOT NULL,
  "slug" varchar(120) UNIQUE NOT NULL,
  "country_code" char(2),
  "founded_year" smallint,
  "website" varchar(300),
  "logo_asset_id" uuid,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "brands" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "manufacturer_id" uuid NOT NULL,
  "name" varchar(120) NOT NULL,
  "slug" varchar(120) UNIQUE NOT NULL,
  "logo_asset_id" uuid,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "vehicle_models" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "brand_id" uuid NOT NULL,
  "name" varchar(120) NOT NULL,
  "slug" varchar(160) UNIQUE NOT NULL,
  "body_style" varchar(40),
  "segment" varchar(40),
  "status" publish_status NOT NULL DEFAULT 'draft',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "generations" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "model_id" uuid NOT NULL,
  "code" varchar(40) NOT NULL,
  "name" varchar(120),
  "start_year" smallint NOT NULL,
  "end_year" smallint,
  "sort_order" smallint DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "markets" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "code" varchar(10) UNIQUE NOT NULL,
  "name" varchar(80) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "production_years" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "generation_id" uuid NOT NULL,
  "market_id" uuid NOT NULL,
  "model_year" smallint NOT NULL,
  "production_start" date,
  "production_end" date,
  "is_facelift" boolean NOT NULL DEFAULT false,
  "notes" text,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "trims" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "production_year_id" uuid NOT NULL,
  "name" varchar(120) NOT NULL,
  "code" varchar(40),
  "sort_order" smallint DEFAULT 0,
  "status" publish_status NOT NULL DEFAULT 'draft',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "engines" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "manufacturer_id" uuid,
  "engine_code" varchar(40) NOT NULL,
  "name" varchar(120),
  "layout" varchar(30),
  "cylinders" smallint,
  "displacement_cc" int,
  "aspiration" varchar(30),
  "fuel_type" varchar(30),
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "engine_configurations" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "engine_id" uuid NOT NULL,
  "name" varchar(120),
  "power_hp" numeric(6,1),
  "power_kw" numeric(6,1),
  "torque_nm" numeric(6,1),
  "max_rpm" int,
  "emissions_standard" varchar(30),
  "electrification" varchar(20),
  "verification_status" verification_status NOT NULL DEFAULT 'unverified',
  "source_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "transmissions" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "code" varchar(40) UNIQUE NOT NULL,
  "type" varchar(30) NOT NULL,
  "gears" smallint,
  "name" varchar(120),
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "drivetrains" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "code" varchar(10) UNIQUE NOT NULL,
  "name" varchar(60) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "vehicle_configurations" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "trim_id" uuid NOT NULL,
  "engine_configuration_id" uuid NOT NULL,
  "transmission_id" uuid NOT NULL,
  "drivetrain_id" uuid NOT NULL,
  "is_default" boolean NOT NULL DEFAULT false,
  "content_level" smallint NOT NULL DEFAULT 1,
  "verification_status" verification_status NOT NULL DEFAULT 'unverified',
  "source_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "dimensions" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "vehicle_configuration_id" uuid UNIQUE NOT NULL,
  "length_mm" int,
  "width_mm" int,
  "height_mm" int,
  "wheelbase_mm" int,
  "front_track_mm" int,
  "rear_track_mm" int,
  "ground_clearance_mm" int,
  "curb_weight_kg" int,
  "gross_weight_kg" int,
  "cargo_volume_l" int,
  "fuel_tank_l" numeric(5,1),
  "verification_status" verification_status NOT NULL DEFAULT 'unverified',
  "source_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "specification_definitions" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "scope" varchar(10) NOT NULL DEFAULT 'vehicle',
  "code" varchar(80) UNIQUE NOT NULL,
  "name" varchar(120) NOT NULL,
  "data_type" varchar(10) NOT NULL,
  "unit" varchar(20),
  "category" varchar(40),
  "sort_order" smallint DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "vehicle_specifications" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "vehicle_configuration_id" uuid NOT NULL,
  "definition_id" uuid NOT NULL,
  "value_number" numeric(14,4),
  "value_text" text,
  "verification_status" verification_status NOT NULL DEFAULT 'unverified',
  "source_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "vehicle_images" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "production_year_id" uuid NOT NULL,
  "trim_id" uuid,
  "media_asset_id" uuid NOT NULL,
  "view_type" image_view NOT NULL,
  "angle" varchar(30),
  "color_name" varchar(60),
  "sort_order" smallint DEFAULT 0,
  "is_primary" boolean NOT NULL DEFAULT false,
  "license_id" uuid,
  "status" publish_status NOT NULL DEFAULT 'draft',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "vehicle_3d_models" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "generation_id" uuid NOT NULL,
  "production_year_id" uuid,
  "trim_id" uuid,
  "name" varchar(160) NOT NULL,
  "version" int NOT NULL DEFAULT 1,
  "status" publish_status NOT NULL DEFAULT 'draft',
  "poly_count" int,
  "license_id" uuid,
  "source_note" text,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "assets_3d" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "vehicle_3d_model_id" uuid,
  "kind" asset_kind NOT NULL,
  "media_asset_id" uuid NOT NULL,
  "lod" smallint NOT NULL DEFAULT 0,
  "format" varchar(10) NOT NULL DEFAULT 'glb',
  "compression" varchar(20),
  "triangle_count" int,
  "file_size_bytes" bigint,
  "version" int NOT NULL DEFAULT 1,
  "license_id" uuid,
  "status" publish_status NOT NULL DEFAULT 'draft',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "materials" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "code" varchar(60) UNIQUE NOT NULL,
  "name" varchar(120) NOT NULL,
  "material_type" varchar(30) NOT NULL,
  "finish" varchar(30),
  "pbr_params" jsonb NOT NULL,
  "base_texture_asset_id" uuid,
  "status" publish_status NOT NULL DEFAULT 'draft',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "customization_categories" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "parent_id" uuid,
  "code" varchar(60) UNIQUE NOT NULL,
  "name" varchar(120) NOT NULL,
  "area" varchar(20) NOT NULL,
  "selection_mode" varchar(10) NOT NULL DEFAULT 'single',
  "sort_order" smallint DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "vehicle_customization_slots" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "vehicle_3d_model_id" uuid NOT NULL,
  "category_id" uuid NOT NULL,
  "node_name" varchar(120) NOT NULL,
  "is_required" boolean NOT NULL DEFAULT false,
  "max_selections" smallint NOT NULL DEFAULT 1,
  "anchor_data" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "customization_options" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "category_id" uuid NOT NULL,
  "code" varchar(80) UNIQUE NOT NULL,
  "name" varchar(160) NOT NULL,
  "option_type" varchar(15) NOT NULL,
  "material_id" uuid,
  "asset_3d_id" uuid,
  "product_id" uuid,
  "parameter_data" jsonb,
  "status" publish_status NOT NULL DEFAULT 'draft',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "vehicle_slot_options" (
  "slot_id" uuid,
  "option_id" uuid,
  "is_default" boolean NOT NULL DEFAULT false,
  "sort_order" smallint DEFAULT 0,
  "verification_status" verification_status NOT NULL DEFAULT 'unverified',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  PRIMARY KEY ("slot_id", "option_id")
);

CREATE TABLE "product_categories" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "parent_id" uuid,
  "code" varchar(60) UNIQUE NOT NULL,
  "name" varchar(120) NOT NULL,
  "customization_category_id" uuid,
  "sort_order" smallint DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "product_brands" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "name" varchar(120) UNIQUE NOT NULL,
  "slug" varchar(120) UNIQUE NOT NULL,
  "country_code" char(2),
  "website" varchar(300),
  "logo_asset_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "products" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "product_brand_id" uuid NOT NULL,
  "category_id" uuid NOT NULL,
  "sku" varchar(80) UNIQUE NOT NULL,
  "mpn" varchar(80),
  "name" varchar(200) NOT NULL,
  "slug" varchar(220) UNIQUE NOT NULL,
  "description" text,
  "status" publish_status NOT NULL DEFAULT 'draft',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "product_images" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "product_id" uuid NOT NULL,
  "media_asset_id" uuid NOT NULL,
  "sort_order" smallint DEFAULT 0,
  "is_primary" boolean NOT NULL DEFAULT false,
  "license_id" uuid,
  "status" publish_status NOT NULL DEFAULT 'draft',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "product_specifications" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "product_id" uuid NOT NULL,
  "definition_id" uuid NOT NULL,
  "value_number" numeric(14,4),
  "value_text" text,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "compatibility_records" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "product_id" uuid NOT NULL,
  "generation_id" uuid,
  "production_year_id" uuid,
  "trim_id" uuid,
  "vehicle_configuration_id" uuid,
  "fitment_notes" text,
  "constraints" jsonb,
  "verification_status" verification_status NOT NULL DEFAULT 'unverified',
  "verified_by" uuid,
  "verified_at" timestamptz,
  "source_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "sellers" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid UNIQUE NOT NULL,
  "display_name" varchar(160) NOT NULL,
  "legal_name" varchar(200),
  "country_code" char(2),
  "status" varchar(20) NOT NULL DEFAULT 'pending',
  "rating_avg" numeric(3,2),
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "listings" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "seller_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "price_amount" numeric(12,2) NOT NULL,
  "currency_code" char(3) NOT NULL,
  "stock_qty" int NOT NULL DEFAULT 0,
  "condition" varchar(10) NOT NULL DEFAULT 'new',
  "status" varchar(20) NOT NULL DEFAULT 'draft',
  "shipping_profile" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "carts" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "status" varchar(15) NOT NULL DEFAULT 'open',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "cart_items" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "cart_id" uuid NOT NULL,
  "listing_id" uuid NOT NULL,
  "quantity" int NOT NULL DEFAULT 1,
  "fit_checked_for" uuid,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "orders" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "order_number" varchar(30) UNIQUE NOT NULL,
  "status" order_status NOT NULL DEFAULT 'pending',
  "currency_code" char(3) NOT NULL,
  "subtotal_amount" numeric(12,2) NOT NULL,
  "shipping_amount" numeric(12,2) NOT NULL DEFAULT 0,
  "tax_amount" numeric(12,2) NOT NULL DEFAULT 0,
  "total_amount" numeric(12,2) NOT NULL,
  "shipping_address" jsonb,
  "placed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "order_items" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "order_id" uuid NOT NULL,
  "listing_id" uuid,
  "product_id" uuid NOT NULL,
  "seller_id" uuid NOT NULL,
  "quantity" int NOT NULL,
  "unit_price_amount" numeric(12,2) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "payments" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "order_id" uuid NOT NULL,
  "provider" varchar(30) NOT NULL,
  "provider_reference" varchar(120) UNIQUE NOT NULL,
  "amount" numeric(12,2) NOT NULL,
  "currency_code" char(3) NOT NULL,
  "status" varchar(20) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "product_reviews" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "product_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "order_item_id" uuid,
  "rating" smallint NOT NULL,
  "title" varchar(160),
  "body" text,
  "status" varchar(15) NOT NULL DEFAULT 'pending',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "users" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "email" varchar(320) UNIQUE NOT NULL,
  "password_hash" varchar(255),
  "status" account_status NOT NULL DEFAULT 'pending',
  "email_verified_at" timestamptz,
  "locale_code" varchar(10),
  "last_login_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "roles" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "code" varchar(40) UNIQUE NOT NULL,
  "name" varchar(80) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "user_roles" (
  "user_id" uuid,
  "role_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  PRIMARY KEY ("user_id", "role_id")
);

CREATE TABLE "oauth_accounts" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "provider" varchar(30) NOT NULL,
  "provider_user_id" varchar(200) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "user_profiles" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid UNIQUE NOT NULL,
  "display_name" varchar(80) NOT NULL,
  "handle" varchar(40) UNIQUE NOT NULL,
  "avatar_asset_id" uuid,
  "bio" varchar(500),
  "country_code" char(2),
  "units" varchar(10) NOT NULL DEFAULT 'metric',
  "is_public" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "user_vehicles" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "vehicle_configuration_id" uuid NOT NULL,
  "nickname" varchar(80),
  "color_name" varchar(60),
  "notes" text,
  "is_public" boolean NOT NULL DEFAULT false,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "saved_builds" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "user_vehicle_id" uuid,
  "vehicle_configuration_id" uuid NOT NULL,
  "vehicle_3d_model_id" uuid NOT NULL,
  "name" varchar(120) NOT NULL,
  "visibility" visibility NOT NULL DEFAULT 'private',
  "cover_asset_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "build_configurations" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "saved_build_id" uuid NOT NULL,
  "version_no" int NOT NULL,
  "config_json" jsonb NOT NULL,
  "schema_version" int NOT NULL DEFAULT 1,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "build_selections" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "build_configuration_id" uuid NOT NULL,
  "slot_id" uuid NOT NULL,
  "option_id" uuid NOT NULL,
  "material_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "community_posts" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "post_type" varchar(20) NOT NULL,
  "title" varchar(200),
  "body" text,
  "saved_build_id" uuid,
  "visibility" visibility NOT NULL DEFAULT 'public',
  "status" varchar(15) NOT NULL DEFAULT 'published',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "comments" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "post_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "parent_comment_id" uuid,
  "body" text NOT NULL,
  "status" varchar(15) NOT NULL DEFAULT 'published',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "likes" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "post_id" uuid,
  "comment_id" uuid,
  "saved_build_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "favorites" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "generation_id" uuid,
  "product_id" uuid,
  "saved_build_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "follows" (
  "follower_id" uuid,
  "followed_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  PRIMARY KEY ("follower_id", "followed_id")
);

CREATE TABLE "notifications" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "user_id" uuid NOT NULL,
  "type" varchar(40) NOT NULL,
  "payload" jsonb,
  "read_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "articles" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "author_id" uuid NOT NULL,
  "article_type" article_type NOT NULL,
  "slug" varchar(200) UNIQUE NOT NULL,
  "status" publish_status NOT NULL DEFAULT 'draft',
  "cover_asset_id" uuid,
  "related_generation_id" uuid,
  "published_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "competitions" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "title" varchar(200) NOT NULL,
  "rules" text,
  "starts_at" timestamptz NOT NULL,
  "ends_at" timestamptz NOT NULL,
  "status" varchar(15) NOT NULL DEFAULT 'draft',
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE TABLE "competition_entries" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "competition_id" uuid NOT NULL,
  "saved_build_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "vote_count" int NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

CREATE UNIQUE INDEX "uq_translation" ON "translations" ("entity_type", "entity_id", "field", "locale_code");

CREATE INDEX "ix_translation_entity" ON "translations" ("entity_type", "entity_id");

CREATE INDEX "ix_media_checksum" ON "media_assets" ("checksum_sha256");

CREATE INDEX "ix_license_type" ON "asset_licenses" ("license_type");

CREATE INDEX "ix_license_status" ON "asset_licenses" ("verification_status");

CREATE INDEX "ix_audit_entity" ON "audit_logs" ("entity_type", "entity_id", "created_at");

CREATE INDEX "ix_audit_actor" ON "audit_logs" ("actor_user_id", "created_at");

CREATE UNIQUE INDEX "uq_brand_name" ON "brands" ("manufacturer_id", "name");

CREATE UNIQUE INDEX "uq_model_name" ON "vehicle_models" ("brand_id", "name");

CREATE INDEX "ix_model_status" ON "vehicle_models" ("status");

CREATE UNIQUE INDEX "uq_generation_code" ON "generations" ("model_id", "code");

CREATE UNIQUE INDEX "uq_production_year" ON "production_years" ("generation_id", "market_id", "model_year");

CREATE UNIQUE INDEX "uq_trim_name" ON "trims" ("production_year_id", "name");

CREATE UNIQUE INDEX "uq_engine_code" ON "engines" ("manufacturer_id", "engine_code");

CREATE INDEX "ix_engcfg_engine" ON "engine_configurations" ("engine_id");

CREATE UNIQUE INDEX "uq_vehicle_config" ON "vehicle_configurations" ("trim_id", "engine_configuration_id", "transmission_id", "drivetrain_id");

CREATE INDEX "ix_vcfg_engcfg" ON "vehicle_configurations" ("engine_configuration_id");

CREATE INDEX "ix_vcfg_trim" ON "vehicle_configurations" ("trim_id");

CREATE UNIQUE INDEX "uq_vehicle_spec" ON "vehicle_specifications" ("vehicle_configuration_id", "definition_id");

CREATE INDEX "ix_vimg_year_view" ON "vehicle_images" ("production_year_id", "view_type", "sort_order");

CREATE UNIQUE INDEX "uq_v3d_version" ON "vehicle_3d_models" ("generation_id", "name", "version");

CREATE INDEX "ix_asset3d_model_kind_lod" ON "assets_3d" ("vehicle_3d_model_id", "kind", "lod");

CREATE UNIQUE INDEX "uq_slot" ON "vehicle_customization_slots" ("vehicle_3d_model_id", "category_id", "node_name");

CREATE UNIQUE INDEX "uq_product_mpn" ON "products" ("product_brand_id", "mpn");

CREATE INDEX "ix_product_cat_status" ON "products" ("category_id", "status");

CREATE INDEX "ix_pimg_product" ON "product_images" ("product_id", "sort_order");

CREATE UNIQUE INDEX "uq_product_spec" ON "product_specifications" ("product_id", "definition_id");

CREATE INDEX "ix_compat_product" ON "compatibility_records" ("product_id");

CREATE INDEX "ix_compat_generation" ON "compatibility_records" ("generation_id");

CREATE INDEX "ix_compat_vcfg" ON "compatibility_records" ("vehicle_configuration_id");

CREATE UNIQUE INDEX "uq_listing" ON "listings" ("seller_id", "product_id", "condition");

CREATE INDEX "ix_listing_product_status" ON "listings" ("product_id", "status");

CREATE INDEX "ix_cart_user_status" ON "carts" ("user_id", "status");

CREATE UNIQUE INDEX "uq_cart_item" ON "cart_items" ("cart_id", "listing_id");

CREATE INDEX "ix_order_user_date" ON "orders" ("user_id", "placed_at");

CREATE INDEX "ix_oitem_order" ON "order_items" ("order_id");

CREATE UNIQUE INDEX "uq_review_once" ON "product_reviews" ("product_id", "user_id");

CREATE UNIQUE INDEX "uq_oauth" ON "oauth_accounts" ("provider", "provider_user_id");

CREATE INDEX "ix_uveh_user" ON "user_vehicles" ("user_id");

CREATE INDEX "ix_build_user_updated" ON "saved_builds" ("user_id", "updated_at");

CREATE INDEX "ix_build_public_feed" ON "saved_builds" ("visibility", "created_at");

CREATE UNIQUE INDEX "uq_build_version" ON "build_configurations" ("saved_build_id", "version_no");

CREATE UNIQUE INDEX "uq_build_selection" ON "build_selections" ("build_configuration_id", "slot_id", "option_id");

CREATE INDEX "ix_bsel_option" ON "build_selections" ("option_id");

CREATE INDEX "ix_post_user" ON "community_posts" ("user_id", "created_at");

CREATE INDEX "ix_post_feed" ON "community_posts" ("status", "created_at");

CREATE INDEX "ix_comment_post" ON "comments" ("post_id", "created_at");

CREATE UNIQUE INDEX "uq_like_post" ON "likes" ("user_id", "post_id");

CREATE UNIQUE INDEX "uq_like_comment" ON "likes" ("user_id", "comment_id");

CREATE UNIQUE INDEX "uq_like_build" ON "likes" ("user_id", "saved_build_id");

CREATE UNIQUE INDEX "uq_fav_generation" ON "favorites" ("user_id", "generation_id");

CREATE UNIQUE INDEX "uq_fav_product" ON "favorites" ("user_id", "product_id");

CREATE UNIQUE INDEX "uq_fav_build" ON "favorites" ("user_id", "saved_build_id");

CREATE INDEX "ix_notif_inbox" ON "notifications" ("user_id", "read_at", "created_at");

CREATE INDEX "ix_article_feed" ON "articles" ("status", "published_at");

CREATE UNIQUE INDEX "uq_entry" ON "competition_entries" ("competition_id", "saved_build_id");

COMMENT ON TABLE "locales" IS 'Supported languages. direction is ltr or rtl. English (en) and Arabic (ar) enabled first.';

COMMENT ON TABLE "translations" IS 'Multilingual text for any entity (polymorphic by design). Default-language text stays on the entity row. Orphans checked by a nightly job.';

COMMENT ON TABLE "media_assets" IS 'Every stored file (image, GLB, texture) has one row. Files live in object storage, never in the database.';

COMMENT ON TABLE "data_sources" IS 'Where a fact came from. Referenced by every verifiable record so verified always has provenance. Licence terms are NOT stored here as free text: link asset_licenses through license_id.';

COMMENT ON TABLE "asset_licenses" IS 'One row per licence grant for a file or dataset. A licence is APPROVED only when verification_status = verified, verified_by and verified_at are set, evidence is attached and commercial_use_allowed is true. Content with a published status must point to an approved licence (trigger trg_*_license_guard). Unknown rights are stored as NULL, never guessed.';

COMMENT ON TABLE "content_levels" IS 'Lookup for vehicle_configurations.content_level. 1 Info only, 2 Detailed data plus photos, 3 3D view-only, 4 Customizable 3D, 5 Full professional model. Level 2 or higher requires a published vehicle image with an approved licence. Level 3 or higher also requires a published 3D model with an approved licence (trigger trg_vcfg_level_guard).';

COMMENT ON TABLE "audit_logs" IS 'Append-only log of admin and moderation changes. created_at is added below.';

COMMENT ON TABLE "manufacturers" IS 'Company that builds vehicles or engines (Toyota). Add or remove rows freely, no schema change.';

COMMENT ON TABLE "brands" IS 'Marketing brand under a manufacturer (Lexus under Toyota). Often 1:1 with the manufacturer.';

COMMENT ON TABLE "vehicle_models" IS 'A model name (M4). NOT a unique vehicle configuration. Generations, years, trims and engines hang below it.';

COMMENT ON TABLE "generations" IS 'Platform generation (G82). CHECK end_year IS NULL OR end_year >= start_year.';

COMMENT ON TABLE "markets" IS 'Sales region, because specs differ by market (EU, US, GCC, JDM).';

COMMENT ON TABLE "production_years" IS 'One model year of one generation in one market. Specs can differ per row.';

COMMENT ON TABLE "trims" IS 'Trim level for one production year (Competition).';

COMMENT ON TABLE "engines" IS 'Physical engine family (S58). Capacity lives here. Output varies by tune, see engine_configurations.';

COMMENT ON TABLE "engine_configurations" IS 'A tune of an engine (power, torque). Horsepower and torque belong here, not on the model.';

COMMENT ON TABLE "transmissions" IS 'Gearbox type (8-speed automatic, 6-speed manual).';

COMMENT ON TABLE "drivetrains" IS 'FWD, RWD, AWD, 4WD.';

COMMENT ON TABLE "vehicle_configurations" IS 'The exact specifiable vehicle: Manufacturer > Model > Generation > Production Year > Trim > Engine Configuration (+ gearbox + drivetrain). Garage, builds and compatibility point here or at a parent level.';

COMMENT ON TABLE "dimensions" IS 'Physical size and weight. One row per vehicle configuration.';

COMMENT ON TABLE "specification_definitions" IS 'Catalog of spec fields (0-100 km/h, top speed, fuel economy). Adding a spec type needs a row, not a new column. scope is vehicle or product.';

COMMENT ON TABLE "vehicle_specifications" IS 'Long-tail specs as typed rows. CHECK exactly one of value_number, value_text is set.';

COMMENT ON TABLE "vehicle_images" IS 'Exterior and interior images. trim_id is optional when the image fits the whole year.';

COMMENT ON TABLE "vehicle_3d_models" IS 'A 3D vehicle. Scope can be generation, year or trim. Most specific scope wins at runtime. Several models per vehicle are allowed (e.g. facelift).';

COMMENT ON TABLE "assets_3d" IS 'One row per GLB file and level of detail (LOD0 high, LOD1 mid, LOD2 low). The file itself is a media_asset in object storage.';

COMMENT ON TABLE "materials" IS 'PBR material presets (metallic paint, matte, carbon fiber, leather). pbr_params holds base color, metalness, roughness, clearcoat.';

COMMENT ON TABLE "customization_categories" IS 'Tree: Exterior > Wheels, Interior > Seats, Camera, Environment. area is exterior, interior, camera or environment.';

COMMENT ON TABLE "vehicle_customization_slots" IS 'What each vehicle can customize and where it attaches in the GLB (node_name). This is what makes support per vehicle.';

COMMENT ON TABLE "customization_options" IS 'A choosable option. option_type is material, part or parameter. CHECK the matching reference is set. product_id links a part to a real purchasable product.';

COMMENT ON TABLE "vehicle_slot_options" IS 'Vehicle-part relationship: which options fit which slot of which 3D vehicle.';

COMMENT ON TABLE "product_categories" IS 'Wheels, tires, body kits, bumpers, spoilers, suspension, exhaust, performance, engine, interior and exterior accessories, carbon fiber.';

COMMENT ON TABLE "product_brands" IS 'Aftermarket brands (distinct from vehicle brands).';

COMMENT ON TABLE "products" IS 'Catalog product (the thing), independent of who sells it. Sellers list it in commerce.listings.';

COMMENT ON TABLE "product_specifications" IS 'Typed product attributes (bolt pattern, diameter, offset, material).';

COMMENT ON TABLE "compatibility_records" IS 'Fitment. CHECK exactly one scope column (generation, year, trim or configuration) is set. Only rows with verification_status = verified are ever shown as compatible. Partial index ix_compat_verified_only (WHERE verification_status = verified) is created in the constraints SQL.';

COMMENT ON TABLE "sellers" IS 'A user who sells. Approved through admin.';

COMMENT ON TABLE "listings" IS 'A sellers offer for a product (price, stock).';

COMMENT ON TABLE "cart_items" IS 'fit_checked_for records the vehicle the fitment was verified against at add time. Re-checked at checkout.';

COMMENT ON TABLE "order_items" IS 'Price snapshot at purchase time.';

COMMENT ON TABLE "payments" IS 'Only provider references and status. No card data is stored (payment provider holds it).';

COMMENT ON TABLE "product_reviews" IS 'CHECK rating BETWEEN 1 AND 5.';

COMMENT ON TABLE "users" IS 'Account. Email stored lower-case (unique index on lower(email)). password_hash is Argon2id, null for social-only accounts.';

COMMENT ON TABLE "roles" IS 'member, seller, editor, moderator, admin, super_admin.';

COMMENT ON TABLE "user_vehicles" IS 'A car in a users garage.';

COMMENT ON TABLE "saved_builds" IS 'A saved customized vehicle. Versions live in build_configurations.';

COMMENT ON TABLE "build_configurations" IS 'Immutable snapshot per save. Latest = highest version_no.';

COMMENT ON TABLE "build_selections" IS 'Queryable copy of what config_json chose, so builds that use part X is fast.';

COMMENT ON TABLE "likes" IS 'CHECK exactly one target column is set.';

COMMENT ON TABLE "favorites" IS 'CHECK exactly one target column is set.';

COMMENT ON TABLE "follows" IS 'CHECK follower_id <> followed_id.';

COMMENT ON TABLE "articles" IS 'News, articles, guides. Title, summary and body are in translations (EN and AR).';

COMMENT ON TABLE "competitions" IS 'Customization competitions. CHECK ends_at > starts_at.';

ALTER TABLE "translations" ADD FOREIGN KEY ("locale_code") REFERENCES "locales" ("code") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "media_assets" ADD FOREIGN KEY ("uploaded_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "media_assets" ADD FOREIGN KEY ("license_id") REFERENCES "asset_licenses" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "data_sources" ADD FOREIGN KEY ("license_id") REFERENCES "asset_licenses" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "asset_licenses" ADD FOREIGN KEY ("verified_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "asset_licenses" ADD FOREIGN KEY ("evidence_media_asset_id") REFERENCES "media_assets" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "audit_logs" ADD FOREIGN KEY ("actor_user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "manufacturers" ADD FOREIGN KEY ("logo_asset_id") REFERENCES "media_assets" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "brands" ADD FOREIGN KEY ("manufacturer_id") REFERENCES "manufacturers" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "brands" ADD FOREIGN KEY ("logo_asset_id") REFERENCES "media_assets" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_models" ADD FOREIGN KEY ("brand_id") REFERENCES "brands" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "generations" ADD FOREIGN KEY ("model_id") REFERENCES "vehicle_models" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "production_years" ADD FOREIGN KEY ("generation_id") REFERENCES "generations" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "production_years" ADD FOREIGN KEY ("market_id") REFERENCES "markets" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "trims" ADD FOREIGN KEY ("production_year_id") REFERENCES "production_years" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "engines" ADD FOREIGN KEY ("manufacturer_id") REFERENCES "manufacturers" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "engine_configurations" ADD FOREIGN KEY ("engine_id") REFERENCES "engines" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "engine_configurations" ADD FOREIGN KEY ("source_id") REFERENCES "data_sources" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_configurations" ADD FOREIGN KEY ("trim_id") REFERENCES "trims" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_configurations" ADD FOREIGN KEY ("engine_configuration_id") REFERENCES "engine_configurations" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_configurations" ADD FOREIGN KEY ("transmission_id") REFERENCES "transmissions" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_configurations" ADD FOREIGN KEY ("drivetrain_id") REFERENCES "drivetrains" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_configurations" ADD FOREIGN KEY ("content_level") REFERENCES "content_levels" ("level") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_configurations" ADD FOREIGN KEY ("source_id") REFERENCES "data_sources" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "dimensions" ADD FOREIGN KEY ("vehicle_configuration_id") REFERENCES "vehicle_configurations" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "dimensions" ADD FOREIGN KEY ("source_id") REFERENCES "data_sources" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_specifications" ADD FOREIGN KEY ("vehicle_configuration_id") REFERENCES "vehicle_configurations" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_specifications" ADD FOREIGN KEY ("definition_id") REFERENCES "specification_definitions" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_specifications" ADD FOREIGN KEY ("source_id") REFERENCES "data_sources" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_images" ADD FOREIGN KEY ("production_year_id") REFERENCES "production_years" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_images" ADD FOREIGN KEY ("trim_id") REFERENCES "trims" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_images" ADD FOREIGN KEY ("media_asset_id") REFERENCES "media_assets" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_images" ADD FOREIGN KEY ("license_id") REFERENCES "asset_licenses" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_3d_models" ADD FOREIGN KEY ("generation_id") REFERENCES "generations" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_3d_models" ADD FOREIGN KEY ("production_year_id") REFERENCES "production_years" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_3d_models" ADD FOREIGN KEY ("trim_id") REFERENCES "trims" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_3d_models" ADD FOREIGN KEY ("license_id") REFERENCES "asset_licenses" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "assets_3d" ADD FOREIGN KEY ("vehicle_3d_model_id") REFERENCES "vehicle_3d_models" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "assets_3d" ADD FOREIGN KEY ("media_asset_id") REFERENCES "media_assets" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "assets_3d" ADD FOREIGN KEY ("license_id") REFERENCES "asset_licenses" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "materials" ADD FOREIGN KEY ("base_texture_asset_id") REFERENCES "media_assets" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "customization_categories" ADD FOREIGN KEY ("parent_id") REFERENCES "customization_categories" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_customization_slots" ADD FOREIGN KEY ("vehicle_3d_model_id") REFERENCES "vehicle_3d_models" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_customization_slots" ADD FOREIGN KEY ("category_id") REFERENCES "customization_categories" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "customization_options" ADD FOREIGN KEY ("category_id") REFERENCES "customization_categories" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "customization_options" ADD FOREIGN KEY ("material_id") REFERENCES "materials" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "customization_options" ADD FOREIGN KEY ("asset_3d_id") REFERENCES "assets_3d" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "customization_options" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_slot_options" ADD FOREIGN KEY ("slot_id") REFERENCES "vehicle_customization_slots" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_slot_options" ADD FOREIGN KEY ("option_id") REFERENCES "customization_options" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "product_categories" ADD FOREIGN KEY ("parent_id") REFERENCES "product_categories" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "product_categories" ADD FOREIGN KEY ("customization_category_id") REFERENCES "customization_categories" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "product_brands" ADD FOREIGN KEY ("logo_asset_id") REFERENCES "media_assets" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "products" ADD FOREIGN KEY ("product_brand_id") REFERENCES "product_brands" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "products" ADD FOREIGN KEY ("category_id") REFERENCES "product_categories" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "product_images" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "product_images" ADD FOREIGN KEY ("media_asset_id") REFERENCES "media_assets" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "product_images" ADD FOREIGN KEY ("license_id") REFERENCES "asset_licenses" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "product_specifications" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "product_specifications" ADD FOREIGN KEY ("definition_id") REFERENCES "specification_definitions" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "compatibility_records" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "compatibility_records" ADD FOREIGN KEY ("generation_id") REFERENCES "generations" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "compatibility_records" ADD FOREIGN KEY ("production_year_id") REFERENCES "production_years" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "compatibility_records" ADD FOREIGN KEY ("trim_id") REFERENCES "trims" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "compatibility_records" ADD FOREIGN KEY ("vehicle_configuration_id") REFERENCES "vehicle_configurations" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "compatibility_records" ADD FOREIGN KEY ("verified_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "compatibility_records" ADD FOREIGN KEY ("source_id") REFERENCES "data_sources" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "sellers" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "listings" ADD FOREIGN KEY ("seller_id") REFERENCES "sellers" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "listings" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "carts" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "cart_items" ADD FOREIGN KEY ("cart_id") REFERENCES "carts" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "cart_items" ADD FOREIGN KEY ("listing_id") REFERENCES "listings" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "cart_items" ADD FOREIGN KEY ("fit_checked_for") REFERENCES "vehicle_configurations" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "orders" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "order_items" ADD FOREIGN KEY ("order_id") REFERENCES "orders" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "order_items" ADD FOREIGN KEY ("listing_id") REFERENCES "listings" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "order_items" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "order_items" ADD FOREIGN KEY ("seller_id") REFERENCES "sellers" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "payments" ADD FOREIGN KEY ("order_id") REFERENCES "orders" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "product_reviews" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "product_reviews" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "product_reviews" ADD FOREIGN KEY ("order_item_id") REFERENCES "order_items" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "users" ADD FOREIGN KEY ("locale_code") REFERENCES "locales" ("code") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_roles" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_roles" ADD FOREIGN KEY ("role_id") REFERENCES "roles" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "oauth_accounts" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_profiles" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_profiles" ADD FOREIGN KEY ("avatar_asset_id") REFERENCES "media_assets" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_vehicles" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_vehicles" ADD FOREIGN KEY ("vehicle_configuration_id") REFERENCES "vehicle_configurations" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "saved_builds" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "saved_builds" ADD FOREIGN KEY ("user_vehicle_id") REFERENCES "user_vehicles" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "saved_builds" ADD FOREIGN KEY ("vehicle_configuration_id") REFERENCES "vehicle_configurations" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "saved_builds" ADD FOREIGN KEY ("vehicle_3d_model_id") REFERENCES "vehicle_3d_models" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "saved_builds" ADD FOREIGN KEY ("cover_asset_id") REFERENCES "media_assets" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "build_configurations" ADD FOREIGN KEY ("saved_build_id") REFERENCES "saved_builds" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "build_selections" ADD FOREIGN KEY ("build_configuration_id") REFERENCES "build_configurations" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "build_selections" ADD FOREIGN KEY ("slot_id") REFERENCES "vehicle_customization_slots" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "build_selections" ADD FOREIGN KEY ("option_id") REFERENCES "customization_options" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "build_selections" ADD FOREIGN KEY ("material_id") REFERENCES "materials" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "community_posts" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "community_posts" ADD FOREIGN KEY ("saved_build_id") REFERENCES "saved_builds" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "comments" ADD FOREIGN KEY ("post_id") REFERENCES "community_posts" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "comments" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "comments" ADD FOREIGN KEY ("parent_comment_id") REFERENCES "comments" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "likes" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "likes" ADD FOREIGN KEY ("post_id") REFERENCES "community_posts" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "likes" ADD FOREIGN KEY ("comment_id") REFERENCES "comments" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "likes" ADD FOREIGN KEY ("saved_build_id") REFERENCES "saved_builds" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "favorites" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "favorites" ADD FOREIGN KEY ("generation_id") REFERENCES "generations" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "favorites" ADD FOREIGN KEY ("product_id") REFERENCES "products" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "favorites" ADD FOREIGN KEY ("saved_build_id") REFERENCES "saved_builds" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "follows" ADD FOREIGN KEY ("follower_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "follows" ADD FOREIGN KEY ("followed_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "notifications" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "articles" ADD FOREIGN KEY ("author_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "articles" ADD FOREIGN KEY ("cover_asset_id") REFERENCES "media_assets" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "articles" ADD FOREIGN KEY ("related_generation_id") REFERENCES "generations" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "competition_entries" ADD FOREIGN KEY ("competition_id") REFERENCES "competitions" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "competition_entries" ADD FOREIGN KEY ("saved_build_id") REFERENCES "saved_builds" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "competition_entries" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY IMMEDIATE;

-- =====================================================================
-- CONSTRAINTS, PARTIAL INDEXES, TRIGGERS AND REFERENCE DATA  (v1.1)
-- Everything below is real SQL. It is appended to the generated table
-- definitions above. Target: PostgreSQL 15 or newer.
-- =====================================================================

-- ---------- reference data: content levels ----------
INSERT INTO content_levels (level, code, name, description, requires_approved_license) VALUES
 (1, 'info_only',        'Info only',                  'Vehicle data without photos or 3D.', false),
 (2, 'data_photos',      'Detailed data + photos',     'Full specifications and licensed photos.', false),
 (3, '3d_view_only',     '3D view-only',               '3D model can be viewed, rotated and inspected. No customization.', true),
 (4, '3d_customizable',  'Customizable 3D',            'Selected parts, wheels, materials and colors can be changed in the Studio.', true),
 (5, '3d_professional',  'Full professional model',    'Detailed exterior and interior, full customization, highest quality assets.', true);

-- ---------- CHECK constraints (previously only comments) ----------
ALTER TABLE generations ADD CONSTRAINT ck_generation_years
  CHECK (end_year IS NULL OR end_year >= start_year);

ALTER TABLE production_years ADD CONSTRAINT ck_production_dates
  CHECK (production_end IS NULL OR production_start IS NULL OR production_end >= production_start);

ALTER TABLE vehicle_specifications ADD CONSTRAINT ck_vspec_exactly_one_value
  CHECK ((value_number IS NOT NULL)::int + (value_text IS NOT NULL)::int = 1);

ALTER TABLE product_specifications ADD CONSTRAINT ck_pspec_exactly_one_value
  CHECK ((value_number IS NOT NULL)::int + (value_text IS NOT NULL)::int = 1);

ALTER TABLE customization_options ADD CONSTRAINT ck_option_type_values
  CHECK (option_type IN ('material', 'part', 'parameter'));
ALTER TABLE customization_options ADD CONSTRAINT ck_option_reference_matches_type
  CHECK (
    (option_type = 'material'  AND material_id IS NOT NULL AND asset_3d_id IS NULL AND parameter_data IS NULL)
 OR (option_type = 'part'      AND asset_3d_id IS NOT NULL AND material_id IS NULL AND parameter_data IS NULL)
 OR (option_type = 'parameter' AND parameter_data IS NOT NULL AND material_id IS NULL AND asset_3d_id IS NULL)
  );

ALTER TABLE compatibility_records ADD CONSTRAINT ck_compat_exactly_one_scope
  CHECK ((generation_id IS NOT NULL)::int + (production_year_id IS NOT NULL)::int
       + (trim_id IS NOT NULL)::int + (vehicle_configuration_id IS NOT NULL)::int = 1);

ALTER TABLE product_reviews ADD CONSTRAINT ck_review_rating
  CHECK (rating BETWEEN 1 AND 5);

ALTER TABLE likes ADD CONSTRAINT ck_like_exactly_one_target
  CHECK ((post_id IS NOT NULL)::int + (comment_id IS NOT NULL)::int + (saved_build_id IS NOT NULL)::int = 1);

ALTER TABLE favorites ADD CONSTRAINT ck_favorite_exactly_one_target
  CHECK ((generation_id IS NOT NULL)::int + (product_id IS NOT NULL)::int + (saved_build_id IS NOT NULL)::int = 1);

ALTER TABLE follows ADD CONSTRAINT ck_follow_not_self
  CHECK (follower_id <> followed_id);

ALTER TABLE competitions ADD CONSTRAINT ck_competition_dates
  CHECK (ends_at > starts_at);

ALTER TABLE vehicle_configurations ADD CONSTRAINT ck_vcfg_content_level
  CHECK (content_level BETWEEN 1 AND 5);

-- Published content must carry a licence (NOT NULL for published content)
ALTER TABLE media_assets      ADD CONSTRAINT ck_media_published_has_license   CHECK (status <> 'published' OR license_id IS NOT NULL);
ALTER TABLE assets_3d         ADD CONSTRAINT ck_asset3d_published_has_license CHECK (status <> 'published' OR license_id IS NOT NULL);
ALTER TABLE vehicle_3d_models ADD CONSTRAINT ck_v3d_published_has_license     CHECK (status <> 'published' OR license_id IS NOT NULL);
ALTER TABLE vehicle_images    ADD CONSTRAINT ck_vimg_published_has_license    CHECK (status <> 'published' OR license_id IS NOT NULL);
ALTER TABLE product_images    ADD CONSTRAINT ck_pimg_published_has_license    CHECK (status <> 'published' OR license_id IS NOT NULL);

-- A licence record must be internally consistent
ALTER TABLE asset_licenses ADD CONSTRAINT ck_license_verified_fields
  CHECK (verification_status <> 'verified'
         OR (verified_by IS NOT NULL AND verified_at IS NOT NULL AND evidence_media_asset_id IS NOT NULL));
ALTER TABLE asset_licenses ADD CONSTRAINT ck_license_attribution_text
  CHECK (attribution_required IS DISTINCT FROM true OR attribution_text IS NOT NULL);

-- ---------- indexes that DBML cannot express ----------
CREATE INDEX ix_compat_verified_only ON compatibility_records (product_id)
  WHERE verification_status = 'verified';
CREATE UNIQUE INDEX uq_users_email_lower ON users (lower(email));
CREATE INDEX ix_media_published_license ON media_assets (license_id) WHERE status = 'published';

-- ---------- licence enforcement ----------
CREATE FUNCTION license_is_approved(lid uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM asset_licenses l
    WHERE l.id = lid
      AND l.verification_status = 'verified'
      AND l.commercial_use_allowed IS TRUE
      AND l.verified_by IS NOT NULL
      AND l.verified_at IS NOT NULL
      AND l.evidence_media_asset_id IS NOT NULL)
$$;

CREATE FUNCTION license_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'published' AND NOT license_is_approved(NEW.license_id) THEN
    RAISE EXCEPTION '% row cannot be published: licence % is missing or not approved', TG_TABLE_NAME, NEW.license_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_media_license_guard   BEFORE INSERT OR UPDATE ON media_assets      FOR EACH ROW EXECUTE FUNCTION license_guard();
CREATE TRIGGER trg_asset3d_license_guard BEFORE INSERT OR UPDATE ON assets_3d         FOR EACH ROW EXECUTE FUNCTION license_guard();
CREATE TRIGGER trg_v3d_license_guard     BEFORE INSERT OR UPDATE ON vehicle_3d_models FOR EACH ROW EXECUTE FUNCTION license_guard();
CREATE TRIGGER trg_vimg_license_guard    BEFORE INSERT OR UPDATE ON vehicle_images    FOR EACH ROW EXECUTE FUNCTION license_guard();
CREATE TRIGGER trg_pimg_license_guard    BEFORE INSERT OR UPDATE ON product_images    FOR EACH ROW EXECUTE FUNCTION license_guard();

-- A licence cannot lose approval while published content still uses it
CREATE FUNCTION license_revocation_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE in_use boolean;
BEGIN
  IF license_is_approved(OLD.id) AND NOT (
       NEW.verification_status = 'verified' AND NEW.commercial_use_allowed IS TRUE
       AND NEW.verified_by IS NOT NULL AND NEW.verified_at IS NOT NULL AND NEW.evidence_media_asset_id IS NOT NULL) THEN
    SELECT EXISTS (SELECT 1 FROM media_assets      WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM assets_3d         WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM vehicle_3d_models WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM vehicle_images    WHERE license_id = OLD.id AND status = 'published')
        OR EXISTS (SELECT 1 FROM product_images    WHERE license_id = OLD.id AND status = 'published')
      INTO in_use;
    IF in_use THEN
      RAISE EXCEPTION 'licence % is used by published content: unpublish the content first', OLD.id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_license_revocation_guard BEFORE UPDATE ON asset_licenses FOR EACH ROW EXECUTE FUNCTION license_revocation_guard();

-- Content level rules (v1.2):
--   level >= 2  needs at least one PUBLISHED vehicle_images row with an APPROVED licence
--               (verified, commercial use allowed, evidence present) for this trim or its production year
--   level >= 3  also needs a PUBLISHED 3D model with an APPROVED licence
-- Values outside 1..5 are not judged here: the CHECK ck_vcfg_content_level rejects them.
CREATE FUNCTION vcfg_level_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE gen uuid; yr uuid; ok boolean;
BEGIN
  IF NEW.content_level IS NULL OR NEW.content_level NOT BETWEEN 1 AND 5 THEN
    RETURN NEW;
  END IF;
  IF NEW.content_level >= 2 THEN
    SELECT t.production_year_id, py.generation_id INTO yr, gen
    FROM trims t JOIN production_years py ON py.id = t.production_year_id
    WHERE t.id = NEW.trim_id;
    SELECT EXISTS (
      SELECT 1 FROM vehicle_images i
      WHERE i.production_year_id = yr
        AND (i.trim_id IS NULL OR i.trim_id = NEW.trim_id)
        AND i.status = 'published'
        AND license_is_approved(i.license_id)) INTO ok;
    IF NOT ok THEN
      RAISE EXCEPTION 'content_level % needs at least one published vehicle image with an approved licence', NEW.content_level
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  IF NEW.content_level >= 3 THEN
    SELECT EXISTS (
      SELECT 1 FROM vehicle_3d_models m
      WHERE m.generation_id = gen
        AND (m.trim_id IS NULL OR m.trim_id = NEW.trim_id)
        AND m.status = 'published'
        AND license_is_approved(m.license_id)) INTO ok;
    IF NOT ok THEN
      RAISE EXCEPTION 'content_level % needs a published 3D model with an approved licence', NEW.content_level
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_vcfg_level_guard BEFORE INSERT OR UPDATE OF content_level, trim_id ON vehicle_configurations
  FOR EACH ROW EXECUTE FUNCTION vcfg_level_guard();

-- Audit view for the cases a trigger cannot see (a model unpublished later):
-- run nightly, expect zero rows.
CREATE VIEW v_content_level_violations AS
SELECT vc.id AS vehicle_configuration_id, vc.content_level,
       CASE WHEN NOT EXISTS (
              SELECT 1 FROM vehicle_images i
              WHERE i.production_year_id = py.id
                AND (i.trim_id IS NULL OR i.trim_id = vc.trim_id)
                AND i.status = 'published' AND license_is_approved(i.license_id))
            THEN 'no published image with approved licence'
            ELSE 'no published 3D model with approved licence' END AS reason
FROM vehicle_configurations vc
JOIN trims t ON t.id = vc.trim_id
JOIN production_years py ON py.id = t.production_year_id
WHERE (vc.content_level >= 2
       AND NOT EXISTS (
         SELECT 1 FROM vehicle_images i
         WHERE i.production_year_id = py.id
           AND (i.trim_id IS NULL OR i.trim_id = vc.trim_id)
           AND i.status = 'published' AND license_is_approved(i.license_id)))
   OR (vc.content_level >= 3
       AND NOT EXISTS (
         SELECT 1 FROM vehicle_3d_models m
         WHERE m.generation_id = py.generation_id
           AND (m.trim_id IS NULL OR m.trim_id = vc.trim_id)
           AND m.status = 'published' AND license_is_approved(m.license_id)));

-- <<< END 0001_baseline_v1.3.1

-- >>> BEGIN 0002_auth_sessions_and_roles  (0002_auth_sessions_and_roles.sql, Up half, sha256 f1207adc75bc103a4a08c774f55972074231de0d33f488bd8bb7e30c90f24986)
-- Stage 02 addition (decision recorded in docs/DECISIONS-STAGE-02.md, D-02-03):
-- v1.3.1 has users, roles and user_roles but no place to store refresh sessions.
-- The refresh token itself is never stored, only its SHA-256 hash.

CREATE TABLE auth_sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id    uuid NOT NULL,
  token_hash   char(64) NOT NULL UNIQUE,
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz,
  replaced_by  uuid REFERENCES auth_sessions(id),
  user_agent   varchar(300),
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_session_hash_hex CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT ck_session_expiry CHECK (expires_at > created_at)
);
CREATE INDEX ix_auth_sessions_user ON auth_sessions (user_id);
CREATE INDEX ix_auth_sessions_family ON auth_sessions (family_id);

INSERT INTO roles (code, name) VALUES
  ('user', 'User'),
  ('moderator', 'Moderator'),
  ('admin', 'Administrator');

-- <<< END 0002_auth_sessions_and_roles

-- >>> BEGIN 0003_spec_block_uniqueness  (0003_spec_block_uniqueness.sql, Up half, sha256 6424ef6ab661df0dcc60c5e27b8adb6bc70f97a29f90da4b194e7a96a9dbdc26)
-- 0003: D3 as a database constraint, not only a rule in the dataset tooling.
--
-- The uniqueness key for a vehicle configuration is the spec block: engine configuration,
-- transmission, drivetrain and the published dimensions, inside one production year.
-- `trim_id` is deliberately NOT part of the key, which is the point: two trims that
-- describe the same vehicle must not be storable as two configurations. The old index
-- uq_vehicle_config (trim_id, engine_configuration_id, transmission_id, drivetrain_id)
-- allowed exactly that, because a different trim always made the tuple unique.
--
-- The dimensions live in their own table, one row per configuration, so this cannot be a
-- plain UNIQUE index. Two triggers enforce it instead:
--   * after a configuration is inserted or its powertrain changes,
--   * after a dimensions row is inserted or changes.
-- Both run the same check.
--
-- Hardening (reviewer finding A on PR #34)
-- ----------------------------------------
-- 1. Nothing is skipped for a missing or empty dimensions row. The check runs on every
--    write, and the four dimension columns are compared NULL-safely with
--    `IS NOT DISTINCT FROM` against a LEFT JOIN, so "no dimensions row" is a value
--    (four NULLs) that only matches another configuration that also has none. The earlier
--    version returned early in that case, which let two identical configurations through
--    as soon as both lacked dimensions.
-- 2. The three powertrain columns are compared NULL-safely too, through identity keys that
--    are `IS NOT DISTINCT FROM`-comparable text. `engine_configuration_id`,
--    `transmission_id` and `drivetrain_id` are NOT NULL in the schema, so this costs
--    nothing today; it stops the check from silently skipping a component if a column is
--    ever relaxed, and it is what makes the engine-content rule below expressible.
-- 3. Concurrent writers cannot both pass. The check takes
--    `pg_advisory_xact_lock(hashtextextended(<spec block key>, 0))` before it looks for a
--    duplicate, so two transactions inserting the same spec block are serialised: the
--    second one blocks until the first commits, then sees the committed row and raises.
--    Without the lock, two inserts that both started before either committed would each
--    find nothing and both succeed.
--
-- Remaining limit, stated rather than implied: `engine_configuration_id` is not the same
-- thing as "one engine". Two `engine_configurations` rows can point at two `engines` rows
-- that describe the same engine, so comparing ids alone would let the same vehicle be
-- stored twice. The identity key therefore compares engine *content* (displacement,
-- cylinders, fuel type, aspiration, power, torque) when any of it is published, and falls
-- back to the id only when all six are unknown, because then there is nothing else to
-- compare. That is the residual gap: two configurations whose engines are different rows
-- with identical published content are treated as one spec block (intended), and two whose
-- engines are different rows with no published content at all are treated as two (not
-- detectable). A test for each side is in packages/db/tests/constraint_tests.sql.

CREATE OR REPLACE FUNCTION engine_identity_key(p_engine_configuration uuid) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT CASE
           WHEN ec.id IS NULL THEN NULL
           WHEN coalesce(eng.displacement_cc::text, eng.cylinders::text, eng.fuel_type,
                         eng.aspiration, ec.power_hp::text, ec.torque_nm::text) IS NULL
             THEN 'id:' || ec.id::text
           ELSE 'content:' || concat_ws('|', eng.displacement_cc, eng.cylinders, eng.fuel_type,
                                        eng.aspiration, ec.power_hp, ec.torque_nm)
         END
    FROM engine_configurations ec
    LEFT JOIN engines eng ON eng.id = ec.engine_id
   WHERE ec.id = p_engine_configuration
$$;

CREATE OR REPLACE FUNCTION transmission_identity_key(p_transmission uuid) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT CASE
           WHEN tr.id IS NULL THEN NULL
           WHEN coalesce(tr.type, tr.gears::text, tr.name) IS NULL THEN 'id:' || tr.id::text
           ELSE 'content:' || concat_ws('|', tr.type, tr.gears, tr.name)
         END
    FROM transmissions tr
   WHERE tr.id = p_transmission
$$;

CREATE OR REPLACE FUNCTION drivetrain_identity_key(p_drivetrain uuid) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT CASE
           WHEN dr.id IS NULL THEN NULL
           WHEN coalesce(dr.code, dr.name) IS NULL THEN 'id:' || dr.id::text
           ELSE 'content:' || concat_ws('|', dr.code, dr.name)
         END
    FROM drivetrains dr
   WHERE dr.id = p_drivetrain
$$;

CREATE OR REPLACE FUNCTION assert_spec_block_unique(p_configuration uuid) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_py        uuid;
  v_engine    uuid;
  v_trans     uuid;
  v_drive     uuid;
  v_len       int;
  v_wid       int;
  v_hgt       int;
  v_wb        int;
  v_eng_key   text;
  v_tr_key    text;
  v_dr_key    text;
  v_key       text;
  v_dup       uuid;
BEGIN
  SELECT t.production_year_id, c.engine_configuration_id, c.transmission_id, c.drivetrain_id
    INTO v_py, v_engine, v_trans, v_drive
    FROM vehicle_configurations c
    JOIN trims t ON t.id = c.trim_id
   WHERE c.id = p_configuration;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- no early return here: a configuration with no dimensions row has four NULL dimensions,
  -- which is a value the comparison below handles
  SELECT d.length_mm, d.width_mm, d.height_mm, d.wheelbase_mm
    INTO v_len, v_wid, v_hgt, v_wb
    FROM dimensions d
   WHERE d.vehicle_configuration_id = p_configuration;

  v_eng_key := engine_identity_key(v_engine);
  v_tr_key  := transmission_identity_key(v_trans);
  v_dr_key  := drivetrain_identity_key(v_drive);
  v_key := concat_ws('#', v_py, v_eng_key, v_tr_key, v_dr_key,
                     coalesce(v_len::text, '-'), coalesce(v_wid::text, '-'),
                     coalesce(v_hgt::text, '-'), coalesce(v_wb::text, '-'));

  -- serialise writers on this spec block before looking for a duplicate
  PERFORM pg_advisory_xact_lock(hashtextextended(v_key, 0));

  SELECT c2.id
    INTO v_dup
    FROM vehicle_configurations c2
    JOIN trims t2 ON t2.id = c2.trim_id
    LEFT JOIN dimensions d2 ON d2.vehicle_configuration_id = c2.id
   WHERE c2.id <> p_configuration
     AND t2.production_year_id        IS NOT DISTINCT FROM v_py
     AND d2.length_mm                 IS NOT DISTINCT FROM v_len
     AND d2.width_mm                  IS NOT DISTINCT FROM v_wid
     AND d2.height_mm                 IS NOT DISTINCT FROM v_hgt
     AND d2.wheelbase_mm              IS NOT DISTINCT FROM v_wb
     AND engine_identity_key(c2.engine_configuration_id)  IS NOT DISTINCT FROM v_eng_key
     AND transmission_identity_key(c2.transmission_id)    IS NOT DISTINCT FROM v_tr_key
     AND drivetrain_identity_key(c2.drivetrain_id)        IS NOT DISTINCT FROM v_dr_key
   LIMIT 1;

  IF v_dup IS NOT NULL THEN
    RAISE EXCEPTION
      'spec block already stored on configuration %: same engine, transmission, drivetrain and dimensions in production year %',
      v_dup, v_py
      USING ERRCODE = 'unique_violation';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION vehicle_configurations_spec_block_check() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM assert_spec_block_unique(NEW.id);
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION dimensions_spec_block_check() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM assert_spec_block_unique(NEW.vehicle_configuration_id);
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_vehicle_configurations_spec_block ON vehicle_configurations;
CREATE TRIGGER trg_vehicle_configurations_spec_block
  AFTER INSERT OR UPDATE OF trim_id, engine_configuration_id, transmission_id, drivetrain_id
  ON vehicle_configurations
  FOR EACH ROW EXECUTE FUNCTION vehicle_configurations_spec_block_check();

DROP TRIGGER IF EXISTS trg_dimensions_spec_block ON dimensions;
CREATE TRIGGER trg_dimensions_spec_block
  AFTER INSERT OR UPDATE OF length_mm, width_mm, height_mm, wheelbase_mm
  ON dimensions
  FOR EACH ROW EXECUTE FUNCTION dimensions_spec_block_check();

-- the lookup the check runs on every write
CREATE INDEX IF NOT EXISTS ix_vehicle_configurations_spec_block
  ON vehicle_configurations (engine_configuration_id, transmission_id, drivetrain_id);

COMMENT ON FUNCTION assert_spec_block_unique(uuid) IS
  'D3: rejects a second configuration with the same engine, transmission, drivetrain and dimensions in one production year, whatever the trim. Compares every component NULL-safely, also when the dimensions row is missing, and serialises writers with an advisory lock.';
COMMENT ON FUNCTION engine_identity_key(uuid) IS
  'Engine identity for the D3 key: published engine content when any is known, the engine_configuration id only when nothing is.';

-- <<< END 0003_spec_block_uniqueness

-- >>> BEGIN 0004_s04_enforcement  (0004_s04_enforcement.sql, Up half, sha256 97e90868babe27364a4ba9474f397eb9f7ddbde42ac22d10641d27d736e31cbe)
-- 0004: the Stage 04 enforcement layer for the seven product standards.
--
-- The reviewer's standards were, until now, rules in documents and habits in
-- components. This migration turns the four that can be expressed as data rules
-- into database gates, adds the storage the interior view and the A-B comparison
-- need, and seeds the wheel specification definitions the fitment gate requires.
--
--   Standard 1  assets_3d publish gate        -> nothing generic can be published
--                                                 as a real asset without licence,
--                                                 poly count and compression.
--   Standard 2  generation/year match gate    -> a build cannot point at a 3D model
--                                                 from a different generation or year.
--   Standard 3  camera_presets table          -> interior view presets have a home.
--               compare_builds()              -> the data shape for A-B comparison.
--   Standard 4  wheel spec definitions        -> diameter_in, width_in, bolt_pattern,
--                                                 offset_mm exist as product specs.
--               vehicle_slot_options gate     -> a product-backed option, and any
--                                                 wheel option, is only offerable with
--                                                 a verified compatibility record.
--
-- Every gate raises with a message that names the rule, so a failure in CI reads as
-- the rule that was broken rather than a bare constraint violation.

-- ---------------------------------------------------------------------------
-- Standard 1: an asset can only be published when it is a real, licensed asset.
-- poly_count lives on the parent vehicle_3d_models row, so the gate reads it there.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION assert_3d_asset_publishable() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  model_poly_count integer;
BEGIN
  IF NEW.status <> 'published' THEN
    RETURN NEW;
  END IF;

  IF NEW.license_id IS NULL THEN
    RAISE EXCEPTION 'standard 1: a published 3D asset needs license_id (asset %)', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.compression IS NULL THEN
    RAISE EXCEPTION 'standard 1: a published 3D asset needs compression (asset %)', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.vehicle_3d_model_id IS NULL THEN
    RAISE EXCEPTION 'standard 1: a published 3D asset must belong to a vehicle_3d_model (asset %)', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT poly_count INTO model_poly_count
  FROM vehicle_3d_models WHERE id = NEW.vehicle_3d_model_id;

  IF model_poly_count IS NULL THEN
    RAISE EXCEPTION 'standard 1: the 3D model % has no poly_count, so its asset % cannot be published',
      NEW.vehicle_3d_model_id, NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_assets_3d_publishable ON assets_3d;
CREATE TRIGGER trg_assets_3d_publishable
  BEFORE INSERT OR UPDATE OF status, license_id, compression, vehicle_3d_model_id ON assets_3d
  FOR EACH ROW EXECUTE FUNCTION assert_3d_asset_publishable();

-- The same rule from the other side: a model cannot be published while its own
-- licence or poly count is missing, even before any asset row is touched.
CREATE OR REPLACE FUNCTION assert_3d_model_publishable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status <> 'published' THEN
    RETURN NEW;
  END IF;

  IF NEW.license_id IS NULL THEN
    RAISE EXCEPTION 'standard 1: a published 3D model needs license_id (model %)', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.poly_count IS NULL THEN
    RAISE EXCEPTION 'standard 1: a published 3D model needs poly_count (model %)', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_vehicle_3d_models_publishable ON vehicle_3d_models;
CREATE TRIGGER trg_vehicle_3d_models_publishable
  BEFORE INSERT OR UPDATE OF status, license_id, poly_count ON vehicle_3d_models
  FOR EACH ROW EXECUTE FUNCTION assert_3d_model_publishable();

-- ---------------------------------------------------------------------------
-- Standard 2: the 3D model a build points at must belong to the same generation
-- as the configuration, and to the same production year when the model sets one.
-- The configuration reaches its generation through trim -> production_year.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION assert_build_model_matches_configuration() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  cfg_generation uuid;
  cfg_production_year uuid;
  model_generation uuid;
  model_production_year uuid;
BEGIN
  IF NEW.vehicle_3d_model_id IS NULL OR NEW.vehicle_configuration_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT py.generation_id, py.id
    INTO cfg_generation, cfg_production_year
  FROM vehicle_configurations c
  JOIN trims t ON t.id = c.trim_id
  JOIN production_years py ON py.id = t.production_year_id
  WHERE c.id = NEW.vehicle_configuration_id;

  SELECT m.generation_id, m.production_year_id
    INTO model_generation, model_production_year
  FROM vehicle_3d_models m
  WHERE m.id = NEW.vehicle_3d_model_id;

  IF cfg_generation IS NULL THEN
    RAISE EXCEPTION 'standard 2: configuration % has no generation through its trim', NEW.vehicle_configuration_id
      USING ERRCODE = 'check_violation';
  END IF;

  IF model_generation IS DISTINCT FROM cfg_generation THEN
    RAISE EXCEPTION 'standard 2: 3D model % belongs to generation %, configuration % belongs to generation %',
      NEW.vehicle_3d_model_id, model_generation, NEW.vehicle_configuration_id, cfg_generation
      USING ERRCODE = 'check_violation';
  END IF;

  IF model_production_year IS NOT NULL AND model_production_year IS DISTINCT FROM cfg_production_year THEN
    RAISE EXCEPTION 'standard 2: 3D model % is pinned to production year %, configuration % is production year %',
      NEW.vehicle_3d_model_id, model_production_year, NEW.vehicle_configuration_id, cfg_production_year
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_saved_builds_model_generation ON saved_builds;
CREATE TRIGGER trg_saved_builds_model_generation
  BEFORE INSERT OR UPDATE OF vehicle_3d_model_id, vehicle_configuration_id ON saved_builds
  FOR EACH ROW EXECUTE FUNCTION assert_build_model_matches_configuration();

-- ---------------------------------------------------------------------------
-- Standard 4: wheel specification definitions, and the fitment gate.
-- These four are the numbers the standard names. They are seeded here so the gate
-- below can require them; a wheel product without them cannot be offered.
-- ---------------------------------------------------------------------------
INSERT INTO specification_definitions (scope, code, name, data_type, unit, category, sort_order)
VALUES
  ('product', 'diameter_in',  'Wheel diameter',      'number', 'in', 'wheels', 10),
  ('product', 'width_in',     'Wheel width',         'number', 'in', 'wheels', 20),
  ('product', 'bolt_pattern', 'Bolt pattern',        'text',   NULL, 'wheels', 30),
  ('product', 'offset_mm',    'Wheel offset (ET)',   'number', 'mm', 'wheels', 40)
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION assert_slot_option_fitment() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  opt_product uuid;
  opt_category_code text;
  prod_category_code text;
  is_wheel boolean;
  v_generation uuid;
  v_production_year uuid;
  matched integer;
  diameter numeric;
  width numeric;
  bolt_pattern text;
  offset_mm numeric;
BEGIN
  SELECT o.product_id, cc.code
    INTO opt_product, opt_category_code
  FROM customization_options o
  LEFT JOIN customization_categories cc ON cc.id = o.category_id
  WHERE o.id = NEW.option_id;

  IF opt_product IS NULL THEN
    RETURN NEW; -- a purely parametric option (paint, environment) has no fitment
  END IF;

  -- The vehicle this slot belongs to: a slot hangs off a 3D model, and the model
  -- carries the generation and, when it is year-specific, one production year.
  SELECT m.generation_id, m.production_year_id
    INTO v_generation, v_production_year
  FROM vehicle_customization_slots s
  JOIN vehicle_3d_models m ON m.id = s.vehicle_3d_model_id
  WHERE s.id = NEW.slot_id;

  SELECT pc.code INTO prod_category_code
  FROM products p JOIN product_categories pc ON pc.id = p.category_id
  WHERE p.id = opt_product;

  is_wheel := (coalesce(opt_category_code, '') ILIKE '%wheel%')
           OR (coalesce(prod_category_code, '') ILIKE '%wheel%');

  -- A verified record counts only when its scope actually covers this vehicle: the
  -- same generation, or a year, trim or configuration that belongs to that
  -- generation (and to the model's year, when the model pins one). A verified
  -- record for some other vehicle never satisfies the gate.
  SELECT count(*) INTO matched
  FROM compatibility_records cr
  WHERE cr.product_id = opt_product
    AND cr.verification_status = 'verified'
    AND (
      (cr.generation_id IS NOT NULL AND cr.generation_id = v_generation)
      OR (cr.production_year_id IS NOT NULL AND cr.production_year_id = v_production_year)
      OR (cr.trim_id IS NOT NULL AND EXISTS (
            SELECT 1
            FROM trims t
            JOIN production_years py ON py.id = t.production_year_id
            WHERE t.id = cr.trim_id
              AND py.generation_id = v_generation
              AND (v_production_year IS NULL OR py.id = v_production_year)))
      OR (cr.vehicle_configuration_id IS NOT NULL AND EXISTS (
            SELECT 1
            FROM vehicle_configurations vc
            JOIN trims t ON t.id = vc.trim_id
            JOIN production_years py ON py.id = t.production_year_id
            WHERE vc.id = cr.vehicle_configuration_id
              AND py.generation_id = v_generation
              AND (v_production_year IS NULL OR py.id = v_production_year)))
    );

  IF matched = 0 THEN
    -- Two different failures, told apart in the message so a reviewer can see which one fired:
    -- nothing verified for this product at all, or verified records that cover some other vehicle.
    IF EXISTS (SELECT 1 FROM compatibility_records cr2
               WHERE cr2.product_id = opt_product AND cr2.verification_status = 'verified') THEN
      RAISE EXCEPTION 'standard 4: option % offers product %, whose verified compatibility records do not cover vehicle generation % (production year %)',
        NEW.option_id, opt_product, v_generation, v_production_year
        USING ERRCODE = 'check_violation';
    ELSE
      RAISE EXCEPTION 'standard 4: option % offers product %, which has no verified compatibility record at all',
        NEW.option_id, opt_product
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF is_wheel THEN
    -- Presence is not enough: the four values have to be usable. A wheel with no
    -- diameter, a negative width, a bolt pattern that is not "5x120" shaped, or an
    -- offset outside what a car can take is not a fitment, whatever rows exist.
    SELECT ps.value_number INTO diameter
    FROM product_specifications ps
    JOIN specification_definitions sd ON sd.id = ps.definition_id
    WHERE ps.product_id = opt_product AND sd.scope = 'product' AND sd.code = 'diameter_in';

    IF diameter IS NULL OR diameter <= 0 OR diameter > 30 THEN
      RAISE EXCEPTION 'standard 4: wheel product % has no usable diameter_in (needs a positive diameter in inches, at most 30)',
        opt_product
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT ps.value_number INTO width
    FROM product_specifications ps
    JOIN specification_definitions sd ON sd.id = ps.definition_id
    WHERE ps.product_id = opt_product AND sd.scope = 'product' AND sd.code = 'width_in';

    IF width IS NULL OR width <= 0 OR width > 20 THEN
      RAISE EXCEPTION 'standard 4: wheel product % has no usable width_in (needs a positive width in inches, at most 20)',
        opt_product
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT ps.value_text INTO bolt_pattern
    FROM product_specifications ps
    JOIN specification_definitions sd ON sd.id = ps.definition_id
    WHERE ps.product_id = opt_product AND sd.scope = 'product' AND sd.code = 'bolt_pattern';

    IF bolt_pattern IS NULL OR bolt_pattern !~ '^[0-9]{1,2}x[0-9]{2,3}(\.[0-9]+)?$' THEN
      RAISE EXCEPTION 'standard 4: wheel product % has no usable bolt_pattern (needs a PCD such as 5x120 or 5x120.65)',
        opt_product
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT ps.value_number INTO offset_mm
    FROM product_specifications ps
    JOIN specification_definitions sd ON sd.id = ps.definition_id
    WHERE ps.product_id = opt_product AND sd.scope = 'product' AND sd.code = 'offset_mm';

    IF offset_mm IS NULL OR offset_mm < -60 OR offset_mm > 80 THEN
      RAISE EXCEPTION 'standard 4: wheel product % has no usable offset_mm (needs an ET between -60 and 80 mm)',
        opt_product
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_vehicle_slot_options_fitment ON vehicle_slot_options;
CREATE TRIGGER trg_vehicle_slot_options_fitment
  BEFORE INSERT OR UPDATE OF option_id, verification_status ON vehicle_slot_options
  FOR EACH ROW EXECUTE FUNCTION assert_slot_option_fitment();

-- ---------------------------------------------------------------------------
-- Standard 3: interior camera presets, and the A-B comparison data shape.
-- ---------------------------------------------------------------------------
CREATE TABLE camera_presets (
  id uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  vehicle_3d_model_id uuid NOT NULL REFERENCES vehicle_3d_models(id) ON DELETE CASCADE,
  code varchar(40) NOT NULL,
  kind varchar(10) NOT NULL CHECK (kind IN ('exterior', 'interior')),
  position jsonb NOT NULL,
  target jsonb NOT NULL,
  fov numeric(4, 1) NOT NULL DEFAULT 40,
  sort_order smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT (now()),
  updated_at timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT uq_camera_presets_model_code UNIQUE (vehicle_3d_model_id, code),
  CONSTRAINT ck_camera_presets_position CHECK (jsonb_array_length(position) = 3),
  CONSTRAINT ck_camera_presets_target CHECK (jsonb_array_length(target) = 3),
  CONSTRAINT ck_camera_presets_fov CHECK (fov > 0 AND fov < 180)
);

CREATE INDEX ix_camera_presets_model_kind ON camera_presets (vehicle_3d_model_id, kind, sort_order);

COMMENT ON TABLE camera_presets IS
  'Standard 3: named camera positions per 3D model, interior presets included, so the studio can offer an inspectable interior instead of one fixed orbit camera.';

-- A-B comparison over two stored configurations: one row per slot that differs,
-- plus rows where a slot exists on only one side.
CREATE OR REPLACE FUNCTION compare_builds(build_a uuid, build_b uuid) RETURNS TABLE (
  slot_id uuid,
  option_a uuid,
  option_b uuid,
  material_a uuid,
  material_b uuid,
  state text
)
LANGUAGE sql STABLE AS $$
  WITH a AS (
    SELECT bs.slot_id, bs.option_id, bs.material_id
    FROM build_selections bs
    WHERE bs.build_configuration_id = build_a
  ), b AS (
    SELECT bs.slot_id, bs.option_id, bs.material_id
    FROM build_selections bs
    WHERE bs.build_configuration_id = build_b
  )
  SELECT
    coalesce(a.slot_id, b.slot_id) AS slot_id,
    a.option_id, b.option_id, a.material_id, b.material_id,
    CASE
      WHEN a.slot_id IS NULL THEN 'only_in_b'
      WHEN b.slot_id IS NULL THEN 'only_in_a'
      WHEN a.option_id IS NOT DISTINCT FROM b.option_id
       AND a.material_id IS NOT DISTINCT FROM b.material_id THEN 'same'
      ELSE 'changed'
    END AS state
  FROM a FULL OUTER JOIN b ON a.slot_id = b.slot_id
$$;

COMMENT ON FUNCTION compare_builds(uuid, uuid) IS
  'Standard 3: the data shape for the A-B comparison. One row per slot with both sides and a state of same, changed, only_in_a or only_in_b. The comparison view itself is UI work that is not part of this migration.';

-- <<< END 0004_s04_enforcement

-- >>> BEGIN 0005_s04_fitment_consistency  (0005_s04_fitment_consistency.sql, Up half, sha256 b4bd04bf9b9f93dc7e19877d7404138fbc3fa4639b36c1aad3f1bf99a7b27152)
-- ---------------------------------------------------------------------------
-- Standard 4, the other direction: a fitment that is offered must not lose the
-- record that justified it.
--
-- assert_slot_option_fitment() checks the record when a slot option is created or
-- re-verified. Nothing checked the record afterwards, so revoking or deleting it
-- left an offered fitment standing on a record that no longer says what it said.
-- This trigger refuses that, and names how many slot options depend on the record.
-- Verifying a record is always allowed: it can only add coverage.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION assert_compat_record_stays_offered() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  dependent integer;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.verification_status IS NOT DISTINCT FROM OLD.verification_status THEN
    RETURN NEW; -- not a status change; nothing to police
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.verification_status = 'verified' THEN
    RETURN NEW; -- verifying only ever adds coverage
  END IF;

  SELECT count(*) INTO dependent
  FROM vehicle_slot_options vso
  JOIN customization_options o ON o.id = vso.option_id
  WHERE o.product_id = OLD.product_id;

  IF dependent > 0 THEN
    RAISE EXCEPTION 'standard 4: compatibility record % for product % cannot be revoked or deleted while % slot option(s) offer that product; unoffer it first',
      OLD.id, OLD.product_id, dependent
      USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_compat_record_stays_offered ON compatibility_records;
CREATE TRIGGER trg_compat_record_stays_offered
  BEFORE UPDATE OF verification_status OR DELETE ON compatibility_records
  FOR EACH ROW EXECUTE FUNCTION assert_compat_record_stays_offered();

-- <<< END 0005_s04_fitment_consistency

-- >>> BEGIN 0006_vehicle_price_and_acceleration  (0006_vehicle_price_and_acceleration.sql, Up half, sha256 044cfc58aa619c0c159d3066668a78aeec9d3be297a2e0ea8c582ad074b64266)
-- ---------------------------------------------------------------------------
-- The catalogue card prints a price and a 0-100 km/h time. Both figures are in
-- the source dataset the importer reads, and neither had a column, so the API
-- could not return them and the card was reading a file instead of the database.
--
-- Four nullable columns on the configuration, because that is the level the
-- figures belong to: a price is a trim's price in a market, and the sprint time
-- is the same configuration's. Nullable on purpose. Nothing is backfilled and
-- no default is invented: a configuration whose record does not carry a figure
-- keeps NULL, and the client draws nothing rather than a zero.
--
-- price_type names what the amount means. 'price_on_request' carries no amount
-- at all, which is why the amount is not constrained when the type says so.
-- ---------------------------------------------------------------------------
ALTER TABLE vehicle_configurations
  ADD COLUMN price_amount numeric(12, 2),
  ADD COLUMN price_currency char(3),
  ADD COLUMN price_type text,
  ADD COLUMN acceleration_0_100_s numeric(4, 2);

ALTER TABLE vehicle_configurations
  ADD CONSTRAINT vehicle_configurations_price_type_check
  CHECK (
    price_type IS NULL
    OR price_type IN ('starting_price', 'list_price', 'price_on_request')
  );

-- A price is an amount, a currency and a meaning, or it is nothing. Half a price
-- is not a price the card can print, so the database refuses it.
ALTER TABLE vehicle_configurations
  ADD CONSTRAINT vehicle_configurations_price_complete_check
  CHECK (
    (price_type IS NULL AND price_amount IS NULL AND price_currency IS NULL)
    OR (price_type = 'price_on_request' AND price_amount IS NULL)
    OR (
      price_type IN ('starting_price', 'list_price')
      AND price_amount IS NOT NULL
      AND price_amount >= 0
      AND price_currency IS NOT NULL
    )
  );

-- A sprint time is a positive number of seconds, or nothing.
ALTER TABLE vehicle_configurations
  ADD CONSTRAINT vehicle_configurations_acceleration_check
  CHECK (acceleration_0_100_s IS NULL OR acceleration_0_100_s > 0);

COMMENT ON COLUMN vehicle_configurations.price_amount IS
  'The figure the source record states, in price_currency. NULL means the record states none.';
COMMENT ON COLUMN vehicle_configurations.price_type IS
  'starting_price | list_price | price_on_request. NULL means the record does not classify a price.';
COMMENT ON COLUMN vehicle_configurations.acceleration_0_100_s IS
  'Seconds, 0-100 km/h, as the source record states it. NULL means the record states none.';

-- <<< END 0006_vehicle_price_and_acceleration

-- >>> BEGIN 0007_model_year_nullable  (0007_model_year_nullable.sql, Up half, sha256 043ba64baaf244dbc0b32227800a998881913ce64d3680a2fb220c2a639d4fd3)
-- ---------------------------------------------------------------------------
-- A published model year is not always known, and an absent year is a lawful
-- state, not a reason to drop the car from the catalogue. `production_years`
-- carried model_year NOT NULL, so the importer had to exclude 21 of the 111
-- catalogue records for exactly that reason, and with them 19 of the 21 prices.
--
-- Two columns relax, because a generation built from a record without a year
-- also has no start year to state:
--   production_years.model_year   NOT NULL -> NULL
--   generations.start_year        NOT NULL -> NULL
--   trims.name                    NOT NULL -> NULL
-- A record that names no trim is the same kind of absence: four catalogue rows
-- state no trim at all, and a missing name is not a reason to lose the car.
--
-- The unique key on (generation_id, market_id, model_year) is rebuilt over
-- coalesce(model_year, 0) so a generation still has at most one year-unknown row
-- per market: in a plain unique index two NULLs are distinct and a second
-- unknown row would slip through. 0 is outside the plausible-year check below,
-- so no real year can collide with it.
--
-- Nothing is backfilled, no default is invented, and no existing row is touched.
-- ---------------------------------------------------------------------------
ALTER TABLE production_years ALTER COLUMN model_year DROP NOT NULL;
ALTER TABLE generations ALTER COLUMN start_year DROP NOT NULL;
ALTER TABLE trims ALTER COLUMN name DROP NOT NULL;

DROP INDEX IF EXISTS uq_production_year;
CREATE UNIQUE INDEX uq_production_year
  ON production_years (generation_id, market_id, coalesce(model_year, 0));

-- A year, when stated, is a plausible one. The rule forbids inventing a year; it
-- should also refuse an implausible one that reached the table by accident.
ALTER TABLE production_years
  ADD CONSTRAINT production_years_model_year_check
  CHECK (model_year IS NULL OR (model_year BETWEEN 1900 AND 2100));

ALTER TABLE generations
  ADD CONSTRAINT generations_start_year_check
  CHECK (start_year IS NULL OR (start_year BETWEEN 1900 AND 2100));

COMMENT ON COLUMN production_years.model_year IS
  'The model year the record publishes. NULL means the record states none; the car is still catalogue-eligible.';
COMMENT ON COLUMN trims.name IS
  'The trim name the record publishes. NULL means the record names none; the car is still catalogue-eligible.';
COMMENT ON COLUMN generations.start_year IS
  'First model year of the generation, when the record states one. NULL means it does not.';

-- <<< END 0007_model_year_nullable

-- >>> BEGIN 0008_car_row_uniqueness  (0008_car_row_uniqueness.sql, Up half, sha256 b9173d86f58461f72a2bd7b362e5194bc43fd6fe72ccf3cd688aa7e3d54cd4c0)
-- ---------------------------------------------------------------------------
-- 0003 refused two configurations that carried the same spec block (same engine,
-- transmission, drivetrain and dimensions) inside one production year. That rule
-- is wrong for how cars are actually sold: a trim level shares its engine,
-- gearbox, drivetrain and body with the trim above it and differs in equipment.
-- Under 0003 the upper trim could not be stored at all; the importer hit exactly
-- that on EXEED VX Luxury, a real and different car sharing the Comfort trim's
-- spec block.
--
-- What has to be unique is the car row, not the spec block: one configuration per
-- (brand, model, trim, market, model year). A trim belongs to exactly one
-- production year, and a production year belongs to one generation, market and
-- year, so that tuple is `trims.id`. The rule is therefore a unique index on
-- vehicle_configurations.trim_id, and the spec-block trigger goes away.
--
-- The trade-off, stated plainly: a trim with two engine options now needs two
-- trim rows. This dataset holds one configuration per trim, and the owner's rule
-- names the car row as the unique thing, so that is what the schema enforces.
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_vehicle_configurations_spec_block ON vehicle_configurations;
DROP TRIGGER IF EXISTS trg_dimensions_spec_block ON dimensions;

-- The guard 0003 installed stays defined (unattached) so the Down Migration is
-- exact; nothing calls it while 0008 is in force.

CREATE UNIQUE INDEX uq_vehicle_config_per_trim ON vehicle_configurations (trim_id);

COMMENT ON INDEX uq_vehicle_config_per_trim IS
  'One configuration per car row (brand, model, trim, market, model year). Two trims may share a spec block; the same car row twice is refused.';

-- <<< END 0008_car_row_uniqueness

-- ---------------------------------------------------------------------------
-- Migration ledger
--
-- node-pg-migrate records what it has applied in this table and skips those
-- migrations afterwards. The DDL below is the one node-pg-migrate 8.0.4 creates
-- for itself (verified in node_modules/node-pg-migrate/dist/bundle/index.js,
-- ensureMigrationsTable), and the names are the migration filenames without
-- their .sql extension, which is what the tool stores.
--
-- With these rows in place, a later `pnpm db:migrate:deploy` against this
-- database applies nothing new instead of failing on a type that already
-- exists. If you would rather leave the ledger to the tool, stop the script
-- before this section and run the migrations instead.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "public"."pgmigrations" (
  id     SERIAL PRIMARY KEY,
  name   varchar(255) NOT NULL,
  run_on timestamp NOT NULL
);
INSERT INTO "public"."pgmigrations" (name, run_on) VALUES
  ('0001_baseline_v1.3.1', NOW()),
  ('0002_auth_sessions_and_roles', NOW()),
  ('0003_spec_block_uniqueness', NOW()),
  ('0004_s04_enforcement', NOW()),
  ('0005_s04_fitment_consistency', NOW()),
  ('0006_vehicle_price_and_acceleration', NOW()),
  ('0007_model_year_nullable', NOW()),
  ('0008_car_row_uniqueness', NOW());

COMMIT;

-- What a fresh database should now hold: 64 tables from the eight migrations.
SELECT count(*) AS tables_created
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
