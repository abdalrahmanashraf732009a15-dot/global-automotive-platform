-- Up Migration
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

-- Down Migration
DROP VIEW IF EXISTS v_content_level_violations;
DROP FUNCTION IF EXISTS license_is_approved CASCADE;
DROP FUNCTION IF EXISTS license_guard CASCADE;
DROP FUNCTION IF EXISTS license_revocation_guard CASCADE;
DROP FUNCTION IF EXISTS vcfg_level_guard CASCADE;
DROP TABLE IF EXISTS "locales" CASCADE;
DROP TABLE IF EXISTS "translations" CASCADE;
DROP TABLE IF EXISTS "media_assets" CASCADE;
DROP TABLE IF EXISTS "data_sources" CASCADE;
DROP TABLE IF EXISTS "asset_licenses" CASCADE;
DROP TABLE IF EXISTS "content_levels" CASCADE;
DROP TABLE IF EXISTS "audit_logs" CASCADE;
DROP TABLE IF EXISTS "manufacturers" CASCADE;
DROP TABLE IF EXISTS "brands" CASCADE;
DROP TABLE IF EXISTS "vehicle_models" CASCADE;
DROP TABLE IF EXISTS "generations" CASCADE;
DROP TABLE IF EXISTS "markets" CASCADE;
DROP TABLE IF EXISTS "production_years" CASCADE;
DROP TABLE IF EXISTS "trims" CASCADE;
DROP TABLE IF EXISTS "engines" CASCADE;
DROP TABLE IF EXISTS "engine_configurations" CASCADE;
DROP TABLE IF EXISTS "transmissions" CASCADE;
DROP TABLE IF EXISTS "drivetrains" CASCADE;
DROP TABLE IF EXISTS "vehicle_configurations" CASCADE;
DROP TABLE IF EXISTS "dimensions" CASCADE;
DROP TABLE IF EXISTS "specification_definitions" CASCADE;
DROP TABLE IF EXISTS "vehicle_specifications" CASCADE;
DROP TABLE IF EXISTS "vehicle_images" CASCADE;
DROP TABLE IF EXISTS "vehicle_3d_models" CASCADE;
DROP TABLE IF EXISTS "assets_3d" CASCADE;
DROP TABLE IF EXISTS "materials" CASCADE;
DROP TABLE IF EXISTS "customization_categories" CASCADE;
DROP TABLE IF EXISTS "vehicle_customization_slots" CASCADE;
DROP TABLE IF EXISTS "customization_options" CASCADE;
DROP TABLE IF EXISTS "vehicle_slot_options" CASCADE;
DROP TABLE IF EXISTS "product_categories" CASCADE;
DROP TABLE IF EXISTS "product_brands" CASCADE;
DROP TABLE IF EXISTS "products" CASCADE;
DROP TABLE IF EXISTS "product_images" CASCADE;
DROP TABLE IF EXISTS "product_specifications" CASCADE;
DROP TABLE IF EXISTS "compatibility_records" CASCADE;
DROP TABLE IF EXISTS "sellers" CASCADE;
DROP TABLE IF EXISTS "listings" CASCADE;
DROP TABLE IF EXISTS "carts" CASCADE;
DROP TABLE IF EXISTS "cart_items" CASCADE;
DROP TABLE IF EXISTS "orders" CASCADE;
DROP TABLE IF EXISTS "order_items" CASCADE;
DROP TABLE IF EXISTS "payments" CASCADE;
DROP TABLE IF EXISTS "product_reviews" CASCADE;
DROP TABLE IF EXISTS "users" CASCADE;
DROP TABLE IF EXISTS "roles" CASCADE;
DROP TABLE IF EXISTS "user_roles" CASCADE;
DROP TABLE IF EXISTS "oauth_accounts" CASCADE;
DROP TABLE IF EXISTS "user_profiles" CASCADE;
DROP TABLE IF EXISTS "user_vehicles" CASCADE;
DROP TABLE IF EXISTS "saved_builds" CASCADE;
DROP TABLE IF EXISTS "build_configurations" CASCADE;
DROP TABLE IF EXISTS "build_selections" CASCADE;
DROP TABLE IF EXISTS "community_posts" CASCADE;
DROP TABLE IF EXISTS "comments" CASCADE;
DROP TABLE IF EXISTS "likes" CASCADE;
DROP TABLE IF EXISTS "favorites" CASCADE;
DROP TABLE IF EXISTS "follows" CASCADE;
DROP TABLE IF EXISTS "notifications" CASCADE;
DROP TABLE IF EXISTS "articles" CASCADE;
DROP TABLE IF EXISTS "competitions" CASCADE;
DROP TABLE IF EXISTS "competition_entries" CASCADE;
DROP TYPE IF EXISTS "publish_status" CASCADE;
DROP TYPE IF EXISTS "verification_status" CASCADE;
DROP TYPE IF EXISTS "image_view" CASCADE;
DROP TYPE IF EXISTS "asset_kind" CASCADE;
DROP TYPE IF EXISTS "visibility" CASCADE;
DROP TYPE IF EXISTS "account_status" CASCADE;
DROP TYPE IF EXISTS "order_status" CASCADE;
DROP TYPE IF EXISTS "article_type" CASCADE;
