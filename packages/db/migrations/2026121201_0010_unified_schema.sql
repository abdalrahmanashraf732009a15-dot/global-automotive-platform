-- Up Migration
-- ---------------------------------------------------------------------------
-- Unified schema v2 — the sixteen tables M0 is built on.
--
-- This runs on a database that already carries the v1 catalogue: migrations
-- 0001–0008 and the 111 imported cars. Nothing here drops, renames or narrows a
-- v1 table, column, constraint or trigger. Four of the sixteen names the order
-- gives already exist in v1, and they are handled two different ways, because
-- the reason for the collision is different in each case:
--
--   brands      ALTER, not CREATE. Same real entity as v1's brands (a car
--               maker), and v1's vehicle_models already points at it. A second
--               brand table would fork brand identity, so the v2 columns are
--               added to the existing row. name_en is backfilled from name and
--               then made NOT NULL, so every existing brand keeps a name.
--               manufacturer_id relaxes to nullable: the v2 brand record has no
--               manufacturer of its own (it has parent_company_id instead), and
--               a NOT NULL there would refuse every v2 brand. Existing rows and
--               existing inserts are unaffected.
--
--   users       ALTER, not CREATE. Same account table the v1 auth tables
--               (auth_sessions, user_roles) point at. A second account table
--               would mean two logins for one person, so display_name and role
--               are added to the existing row. locale_code stays the locale
--               field; v2 does not add a second one.
--
--   favorites   NEW TABLE (user_favorites). v1's favorites holds a build,
--               product or generation target and is held by
--               ck_favorite_exactly_one_target. A v2 favorite points at a
--               variant or a part, so rows of both shapes cannot share one
--               constraint; adding the v2 targets to v1's table would mean
--               dropping a v1 constraint, which this migration does not do.
--               v1 favorites is left exactly as it is.
--
--   assets_3d   NEW TABLE (model_assets_3d). v1's assets_3d is the LOD and
--               compression registry for vehicle_3d_models: kind and
--               media_asset_id are NOT NULL and trg_assets_3d_publishable
--               guards publishing against a licence row. v2's row is a licensed
--               GLB URL per catalogue model. Sharing the table would mean
--               relaxing two NOT NULLs and the guard, so it gets its own name.
--
-- Everything else is created under the name the order gives it.
--
-- Search indexes use pg_trgm (ADR-0006: PostgreSQL + pg_trgm + unaccent). The
-- extension is created here and deliberately not dropped on the way down:
-- extensions are shared, and dropping one because a migration was rolled back
-- would take it away from anything else that started using it.
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ============================================================
-- 1. BRANDS (الشركات المصنعة) — existing table, extended
-- ============================================================
ALTER TABLE brands
  ADD COLUMN name_en text,
  ADD COLUMN name_ar text,
  ADD COLUMN country_of_origin text,
  ADD COLUMN founded_year int,
  ADD COLUMN official_website text,
  ADD COLUMN logo_url text,
  ADD COLUMN parent_company_id uuid REFERENCES brands (id) ON DELETE SET NULL,
  ADD COLUMN verification_status text NOT NULL DEFAULT 'unknown'
    CHECK (verification_status IN ('unknown', 'possible', 'verified')),
  ADD COLUMN source_url text,
  ADD COLUMN source_name text,
  ADD COLUMN collected_at timestamptz,
  ADD COLUMN verified_at timestamptz,
  ADD COLUMN reviewer_notes text;

-- Every v1 brand already states a name; name_en mirrors it before the column
-- becomes NOT NULL. No brand is invented and none is dropped.
UPDATE brands SET name_en = name WHERE name_en IS NULL;

ALTER TABLE brands ALTER COLUMN name_en SET NOT NULL;

-- v2 brands carry no manufacturer; v1 rows all still carry one.
ALTER TABLE brands ALTER COLUMN manufacturer_id DROP NOT NULL;

COMMENT ON COLUMN brands.manufacturer_id IS
  'v1 parent manufacturer. NULL on a v2 brand, which uses parent_company_id instead.';

-- idx_brands_slug from the order is not created: the unique constraint on
-- brands.slug already provides a unique index on that column.

CREATE INDEX idx_brands_name ON brands USING gin (name_en gin_trgm_ops);

-- ============================================================
-- 2. MODELS
-- ============================================================
CREATE TABLE models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id UUID NOT NULL REFERENCES brands (id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT,
  year_from INT,
  year_to INT,
  body_type TEXT,
  segment TEXT,
  image_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unknown'
    CHECK (verification_status IN ('unknown', 'possible', 'verified')),
  source_url TEXT,
  source_name TEXT,
  collected_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  reviewer_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (brand_id, slug, year_from),
  CONSTRAINT models_year_range_check CHECK (year_to IS NULL OR year_from IS NULL OR year_to >= year_from)
);

CREATE INDEX idx_models_brand ON models (brand_id);
CREATE INDEX idx_models_year ON models (year_from, year_to);
CREATE INDEX idx_models_name ON models USING gin (name_en gin_trgm_ops);

-- ============================================================
-- 3. VARIANTS (الفئات/الإصدارات)
-- ============================================================
CREATE TABLE variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id UUID NOT NULL REFERENCES models (id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT,
  year INT NOT NULL,
  trim TEXT,
  market TEXT,
  price_amount NUMERIC(15, 2),
  price_currency TEXT,
  price_source TEXT,
  price_date DATE,
  verification_status TEXT NOT NULL DEFAULT 'unknown'
    CHECK (verification_status IN ('unknown', 'possible', 'verified')),
  source_url TEXT,
  source_name TEXT,
  collected_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  reviewer_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (model_id, slug, year, market),
  CONSTRAINT variants_price_non_negative_check CHECK (price_amount IS NULL OR price_amount >= 0)
);

CREATE INDEX idx_variants_model ON variants (model_id);
CREATE INDEX idx_variants_market ON variants (market);
CREATE INDEX idx_variants_price ON variants (price_amount, price_currency);

-- ============================================================
-- 4. SPECIFICATIONS (المواصفات الفنية)
-- ============================================================
CREATE TABLE specifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id UUID NOT NULL REFERENCES variants (id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  key TEXT NOT NULL,
  value NUMERIC,
  value_text TEXT,
  unit TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unknown',
  source_url TEXT,
  source_name TEXT,
  collected_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  UNIQUE (variant_id, category, key)
);

CREATE INDEX idx_specs_variant ON specifications (variant_id);
CREATE INDEX idx_specs_key ON specifications (key);

-- ============================================================
-- 5. PARTS (قطع الغيار)
-- ============================================================
CREATE TABLE parts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ar TEXT,
  category TEXT NOT NULL,
  subcategory TEXT,
  part_number TEXT,
  brand_id UUID REFERENCES brands (id) ON DELETE SET NULL,
  manufacturer_name TEXT,
  description TEXT,
  image_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unknown',
  source_url TEXT,
  source_name TEXT,
  collected_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  reviewer_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_parts_category ON parts (category);
CREATE INDEX idx_parts_part_number ON parts (part_number);
CREATE INDEX idx_parts_name ON parts USING gin (name_en gin_trgm_ops);

-- ============================================================
-- 6. PART_NUMBERS (أرقام القطع البديلة)
-- ============================================================
CREATE TABLE part_numbers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  part_id UUID NOT NULL REFERENCES parts (id) ON DELETE CASCADE,
  number TEXT NOT NULL,
  manufacturer TEXT,
  number_type TEXT,
  UNIQUE (part_id, number, manufacturer)
);

-- ============================================================
-- 7. FITMENTS (توافق القطع مع السيارات) — sparse by design
-- ============================================================
CREATE TABLE fitments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  part_id UUID NOT NULL REFERENCES parts (id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES variants (id) ON DELETE CASCADE,
  fitment_status TEXT NOT NULL
    CHECK (fitment_status IN ('verified', 'possible', 'unknown')),
  notes TEXT,
  source_url TEXT,
  source_name TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (part_id, variant_id)
);

CREATE INDEX idx_fitments_part ON fitments (part_id);
CREATE INDEX idx_fitments_variant ON fitments (variant_id);
CREATE INDEX idx_fitments_status ON fitments (fitment_status);

-- ============================================================
-- 8. SERVICE_CENTERS (مراكز الخدمة)
-- ============================================================
CREATE TABLE service_centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ar TEXT,
  category TEXT NOT NULL,
  description TEXT,
  address TEXT,
  city TEXT,
  country TEXT,
  phone TEXT,
  email TEXT,
  website TEXT,
  latitude NUMERIC(10, 7),
  longitude NUMERIC(10, 7),
  services JSONB,
  verification_status TEXT NOT NULL DEFAULT 'unknown',
  source_url TEXT,
  source_name TEXT,
  collected_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT service_centers_latitude_check CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  CONSTRAINT service_centers_longitude_check CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180)
);

CREATE INDEX idx_centers_category ON service_centers (category);
CREATE INDEX idx_centers_city ON service_centers (city);
CREATE INDEX idx_centers_name ON service_centers USING gin (name_en gin_trgm_ops);

-- ============================================================
-- 9. USERS (حسابات أساسية) — existing table, extended
-- ============================================================
ALTER TABLE users
  ADD COLUMN display_name text,
  ADD COLUMN role text NOT NULL DEFAULT 'user'
    CHECK (role IN ('user', 'editor', 'reviewer', 'admin'));

COMMENT ON COLUMN users.role IS
  'v2 convenience column for the account type. The authoritative grants stay in user_roles.';

-- ============================================================
-- 10. USER_FAVORITES (المفضلة) — v2 favourite targets
-- ============================================================
CREATE TABLE user_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  variant_id UUID REFERENCES variants (id) ON DELETE CASCADE,
  part_id UUID REFERENCES parts (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT user_favorites_exactly_one_target_check
    CHECK (((variant_id IS NOT NULL)::int + (part_id IS NOT NULL)::int) = 1)
);

CREATE INDEX idx_user_favorites_user ON user_favorites (user_id);
CREATE UNIQUE INDEX uq_user_favorites_variant ON user_favorites (user_id, variant_id)
  WHERE variant_id IS NOT NULL;
CREATE UNIQUE INDEX uq_user_favorites_part ON user_favorites (user_id, part_id)
  WHERE part_id IS NOT NULL;

-- ============================================================
-- 11. SAVED_SEARCHES
-- ============================================================
CREATE TABLE saved_searches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  filters JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_saved_searches_user ON saved_searches (user_id);

-- ============================================================
-- 12. DESIGNS_3D (تصميمات 3D)
-- ============================================================
CREATE TABLE designs_3d (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users (id) ON DELETE SET NULL,
  base_model_id UUID REFERENCES models (id) ON DELETE SET NULL,
  name TEXT,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  thumbnail_url TEXT,
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_designs_user ON designs_3d (user_id);
CREATE INDEX idx_designs_public ON designs_3d (is_public) WHERE is_public = true;

-- ============================================================
-- 13. MODEL_ASSETS_3D (موديلات 3D) — v2 licensed GLB registry
-- ============================================================
CREATE TABLE model_assets_3d (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id UUID REFERENCES models (id) ON DELETE CASCADE,
  glb_url TEXT NOT NULL,
  thumbnail_url TEXT,
  license_type TEXT NOT NULL,
  license_url TEXT,
  attribution TEXT,
  is_production_ready BOOLEAN NOT NULL DEFAULT false,
  verification_status TEXT NOT NULL DEFAULT 'unknown',
  source_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_model_assets_model ON model_assets_3d (model_id);

-- ============================================================
-- 14. IMAGES (سجل الصور)
-- ============================================================
CREATE TABLE images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_type TEXT NOT NULL
    CHECK (owner_type IN ('variant', 'part', 'service_center', 'brand')),
  owner_id UUID NOT NULL,
  url TEXT NOT NULL,
  thumbnail_url TEXT,
  license_type TEXT NOT NULL,
  license_url TEXT,
  attribution TEXT,
  display_status TEXT NOT NULL DEFAULT 'not_displayed'
    CHECK (display_status IN ('not_displayed', 'displayed', 'withheld')),
  display_status_reason TEXT,
  source_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_images_owner ON images (owner_type, owner_id);
CREATE INDEX idx_images_display ON images (display_status) WHERE display_status = 'displayed';

-- ============================================================
-- 15. CONTACT_REQUESTS
-- ============================================================
CREATE TABLE contact_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL
    CHECK (type IN ('contact_us', 'general_inquiry', 'report_incorrect_info')),
  user_id UUID REFERENCES users (id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT,
  message TEXT NOT NULL,
  related_variant_id UUID REFERENCES variants (id) ON DELETE SET NULL,
  related_part_id UUID REFERENCES parts (id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'in_review', 'replied', 'closed')),
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_contact_status ON contact_requests (status);

-- ============================================================
-- 16. SOURCES (سجل المصادر)
-- ============================================================
CREATE TABLE sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  reliability_score INT CHECK (reliability_score BETWEEN 0 AND 100),
  last_fetched_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (url)
);

-- Down Migration
-- ---------------------------------------------------------------------------
-- Removes exactly what the up migration added, newest dependency first, and
-- leaves every v1 table in the shape it had before. The pg_trgm extension stays
-- installed on purpose (see the header): dropping it would take it away from
-- anything else that started using it after this migration ran.
--
-- Restoring brands.manufacturer_id NOT NULL only succeeds while no v2 brand row
-- exists without a manufacturer. A database holding such a row refuses the down
-- migration instead of deleting the row, which is the correct answer.
-- ---------------------------------------------------------------------------
DROP TABLE IF EXISTS fitments;
DROP TABLE IF EXISTS part_numbers;
DROP TABLE IF EXISTS user_favorites;
DROP TABLE IF EXISTS contact_requests;
DROP TABLE IF EXISTS images;
DROP TABLE IF EXISTS saved_searches;
DROP TABLE IF EXISTS designs_3d;
DROP TABLE IF EXISTS model_assets_3d;
DROP TABLE IF EXISTS specifications;
DROP TABLE IF EXISTS variants;
DROP TABLE IF EXISTS parts;
DROP TABLE IF EXISTS service_centers;
DROP TABLE IF EXISTS sources;
DROP TABLE IF EXISTS models;

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_role_check,
  DROP COLUMN IF EXISTS role,
  DROP COLUMN IF EXISTS display_name;

DROP INDEX IF EXISTS idx_brands_name;

ALTER TABLE brands ALTER COLUMN manufacturer_id SET NOT NULL;

ALTER TABLE brands
  DROP COLUMN IF EXISTS reviewer_notes,
  DROP COLUMN IF EXISTS verified_at,
  DROP COLUMN IF EXISTS collected_at,
  DROP COLUMN IF EXISTS source_name,
  DROP COLUMN IF EXISTS source_url,
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS parent_company_id,
  DROP COLUMN IF EXISTS logo_url,
  DROP COLUMN IF EXISTS official_website,
  DROP COLUMN IF EXISTS founded_year,
  DROP COLUMN IF EXISTS country_of_origin,
  DROP COLUMN IF EXISTS name_ar,
  DROP COLUMN IF EXISTS name_en;
