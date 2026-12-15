-- Up Migration
-- ---------------------------------------------------------------------------
-- 0022 - parts and service centres (M2 WP21; order 042 Part D, order 044).
--
-- Three things, all of them provenance rather than features:
--
--   1. `product_categories` and `products` gain the columns the rest of the
--      catalogue already has: `source_id`, the page the row was read from, the
--      day it was read, and `verification_status`. A parts taxonomy whose rows
--      cannot say where they came from is the fake data the orders forbid, and
--      `product_categories` shipped without a source column at all.
--
--   2. `service_centers` is a new table. It did not exist: the ERD has no
--      workshop entity, and WP21 needs one to hold the 10 sourced centres and
--      the 90 labelled placeholders.
--
--   3. Two gates that make a claim cost something. A row may only claim a
--      verification level above `unverified` when it names a source, and a
--      service centre may only be `verified` with the page it was read from, the
--      day it was read, the day it was checked and a note saying what was
--      checked. A placeholder may not carry an address, a phone number or
--      coordinates at all, so a placeholder cannot be mistaken for a business
--      that exists.
--
-- `source_id` was nullable on the two existing tables in this migration and is
-- made NOT NULL by `0023_extend_approve_verified.sql`, which also routes every
-- level change through `fn_approve_verified` and audits it. Read the two
-- together: 0022 creates the columns, 0023 closes them.
--
-- Why `source_id` is nullable on the two existing tables and NOT NULL on the new
-- one. `product_categories` and `products` already hold rows written by the
-- constraint suite and the API tests without provenance (five fixtures), and a
-- NOT NULL would refuse those inserts and take two other suites red for a
-- reason that has nothing to do with this work package. The rule is therefore
-- enforced where it can be enforced today: a row that claims a level above
-- `unverified` must name its source (both tables), and every row the WP21
-- pipeline writes carries one, which `scripts/parts/*` and
-- `scripts/service-centers/validator.ts` refuse to proceed without. The
-- remaining fixtures are a named M2 debt, not a silent hole.
--
-- Number: 0022. 0013-0019 are in use on this base (0015-0017 live on their own
-- branches), 0020 and 0021 are taken by WP15 and WP20 on theirs, so the next
-- free number is 0022 - see docs/migrations-numbering.md, which is on the WP14
-- branch and is not on this base yet.
-- ---------------------------------------------------------------------------

-- ---------- 1. provenance on the parts taxonomy ----------
ALTER TABLE product_categories
  ADD COLUMN source_id uuid REFERENCES data_sources(id) DEFERRABLE,
  ADD COLUMN source_url varchar(500),
  ADD COLUMN source_url_ar varchar(500),
  ADD COLUMN source_note text,
  ADD COLUMN source_fetched_at date,
  ADD COLUMN name_ar varchar(120),
  ADD COLUMN verification_status verification_status NOT NULL DEFAULT 'unverified';

-- NOT VALID: the fixtures above hold rows at the default level, which the check
-- allows; every new row that claims a level must name a source.
ALTER TABLE product_categories ADD CONSTRAINT ck_product_categories_provenance
  CHECK (verification_status = 'unverified' OR source_id IS NOT NULL) NOT VALID;

ALTER TABLE products
  ADD COLUMN source_id uuid REFERENCES data_sources(id) DEFERRABLE,
  ADD COLUMN source_url varchar(500),
  ADD COLUMN source_fetched_at date,
  ADD COLUMN verification_status verification_status NOT NULL DEFAULT 'unverified';

ALTER TABLE products ADD CONSTRAINT ck_products_provenance
  CHECK (verification_status = 'unverified' OR source_id IS NOT NULL) NOT VALID;

CREATE INDEX ix_product_categories_parent ON product_categories (parent_id);
CREATE INDEX ix_products_category ON products (category_id, status);

-- ---------- 2. the workshop entity ----------
CREATE TABLE service_centers (
  id uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  -- NULL for an independent workshop; set for a brand's authorised centre.
  brand_id uuid REFERENCES brands(id) DEFERRABLE,
  name varchar(200) NOT NULL,
  name_ar varchar(200),
  market_code char(2) NOT NULL,
  city varchar(120),
  address text,
  phone varchar(60),
  website varchar(300),
  latitude numeric(9,6),
  longitude numeric(9,6),
  -- A placeholder is a layout slot, not a business. It carries no contact data
  -- and it can never be verified; see the two checks below.
  is_placeholder boolean NOT NULL DEFAULT false,
  source_id uuid NOT NULL REFERENCES data_sources(id) DEFERRABLE,
  source_url varchar(500) NOT NULL,
  source_note text,
  source_fetched_at date,
  verification_status verification_status NOT NULL DEFAULT 'unverified',
  verified_at timestamptz,
  verified_note text,
  created_at timestamptz NOT NULL DEFAULT (now()),
  updated_at timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT uq_service_centers_name_market UNIQUE (name, market_code),
  CONSTRAINT ck_service_centers_market CHECK (market_code IN ('EG', 'AE', 'SA')),
  CONSTRAINT ck_service_centers_coordinates CHECK (
    (latitude IS NULL AND longitude IS NULL)
    OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
  ),
  -- A verified centre says where it was read, when, and what was checked.
  CONSTRAINT ck_service_centers_verified_evidence CHECK (
    verification_status <> 'verified'
    OR (source_url IS NOT NULL AND source_fetched_at IS NOT NULL
        AND verified_at IS NOT NULL AND verified_note IS NOT NULL)
  ),
  -- A placeholder is never verified and never carries contact data.
  CONSTRAINT ck_service_centers_placeholder CHECK (
    NOT is_placeholder
    OR (verification_status = 'unverified'
        AND address IS NULL AND phone IS NULL AND website IS NULL
        AND latitude IS NULL AND longitude IS NULL)
  )
);

COMMENT ON TABLE service_centers IS
  'Workshops a customer can book: brand-authorised service centres and independent garages. Every row names its source. A row with is_placeholder = true is a layout slot with no contact data, never a business.';
COMMENT ON COLUMN service_centers.source_url IS
  'The exact page this row was read from. Required, because a centre nobody can check is not a centre.';
COMMENT ON COLUMN service_centers.verification_status IS
  'verified means the cited page was read and states this centre; the note says what was read and when.';

CREATE INDEX ix_service_centers_market ON service_centers (market_code, verification_status);
CREATE INDEX ix_service_centers_brand ON service_centers (brand_id);
CREATE INDEX ix_service_centers_placeholder ON service_centers (is_placeholder);

-- Down Migration
DROP TABLE IF EXISTS service_centers;
DROP INDEX IF EXISTS ix_products_category;
DROP INDEX IF EXISTS ix_product_categories_parent;
ALTER TABLE products DROP CONSTRAINT IF EXISTS ck_products_provenance;
ALTER TABLE products
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS source_fetched_at,
  DROP COLUMN IF EXISTS source_url,
  DROP COLUMN IF EXISTS source_id;
ALTER TABLE product_categories DROP CONSTRAINT IF EXISTS ck_product_categories_provenance;
ALTER TABLE product_categories
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS name_ar,
  DROP COLUMN IF EXISTS source_fetched_at,
  DROP COLUMN IF EXISTS source_note,
  DROP COLUMN IF EXISTS source_url_ar,
  DROP COLUMN IF EXISTS source_url,
  DROP COLUMN IF EXISTS source_id;
