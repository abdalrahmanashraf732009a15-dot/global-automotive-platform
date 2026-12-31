-- Up Migration
-- ---------------------------------------------------------------------------
-- 0058 - the final parts-and-dealers system (owner approval 2026-12-31).
--
-- A dealer classifies with a few basic filters (part type, car brand/model,
-- year-or-generation range, optional engine/trim, mounting position when the
-- type needs one, several cars plus explicit exclusions) and writes the exact
-- identity in separate fields. Sale data lives on the offer, apart from the
-- part definition; there is no in-site payment or commission in this phase.
-- Offers describing the same part share one definition through `fingerprint`.
-- Compatibility trust is explicit (oem / reviewed / dealer_claim). Offers are
-- reviewed before publishing and expire 30 days after publishing or the last
-- availability confirmation.
--
-- Existing data is untouched and stays what it is: the 979 draft catalogue
-- parts remain draft and unverified (the catalogue API only ever showed
-- published rows), and the 9,521 transferred fitment claims are reference
-- only — `part_fitments.is_reference_only` / the new column on
-- `compatibility_records` mark such rows so they may seed suggestions but
-- never pose as a verified fitment or enter buyer search as trust.
-- ---------------------------------------------------------------------------

-- ---------- part types: the basic filter list (17+, seeded 26) ----------
CREATE TABLE part_types (
  code varchar(60) PRIMARY KEY,
  name_ar varchar(120) NOT NULL,
  name_en varchar(120) NOT NULL,
  -- 3-6 guided fields per type, each {key,labelAr,labelEn,suggestions,mounting?};
  -- the registry in apps/api/src/parts/parts-marketplace.domain.ts is the
  -- source the API serves; this column keeps the same shape beside the data.
  guided_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT (now()),
  updated_at timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT ck_part_types_guided_count
    CHECK (jsonb_array_length(guided_fields) BETWEEN 0 AND 6)
);

INSERT INTO part_types (code, name_ar, name_en, sort_order) VALUES
  ('spark-plug','بوجيهات','Spark plugs',1),
  ('brake-pad','تيل فرامل','Brake pads',2),
  ('brake-disc','طنابير / أقراص فرامل','Brake discs',3),
  ('brake-shoe','أحذية فرامل','Brake shoes',4),
  ('oil-filter','فلتر زيت','Oil filter',5),
  ('air-filter','فلتر هواء','Air filter',6),
  ('cabin-filter','فلتر تكييف','Cabin filter',7),
  ('fuel-filter','فلتر بنزين / وقود','Fuel filter',8),
  ('shock-absorber','مساعدين','Shock absorbers',9),
  ('battery','بطارية','Battery',10),
  ('alternator','دينامو','Alternator',11),
  ('starter-motor','مارش','Starter motor',12),
  ('water-pump','طلمبة مياه','Water pump',13),
  ('fuel-pump','طلمبة بنزين','Fuel pump',14),
  ('timing-belt-kit','طقم كاتينة','Timing belt kit',15),
  ('clutch-kit','طقم دبرياج','Clutch kit',16),
  ('radiator','رادياتير','Radiator',17),
  ('control-arm','مقصات','Control arms',18),
  ('tie-rod-end','بيض طرف / تيش دركسيون','Tie rod ends',19),
  ('wheel-bearing','بلي عجل','Wheel bearings',20),
  ('cv-joint','كبالن','CV joints',21),
  ('ignition-coil','موبينة / كويل إشعال','Ignition coils',22),
  ('lambda-sensor','حساس أكسجين','Oxygen (lambda) sensor',23),
  ('headlamp','فوانيس أمامية','Headlamps',24),
  ('wiper-blade','مساحات','Wiper blades',25),
  ('ac-compressor','كمبروسر تكييف','A/C compressor',26);

-- Market synonyms for buyer search (baseline: بوجيهات and تيل فرامل).
CREATE TABLE part_synonyms (
  id uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  part_type_code varchar(60) NOT NULL REFERENCES part_types(code) DEFERRABLE,
  term varchar(120) NOT NULL,
  term_normalized varchar(120) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT uq_part_synonyms_term UNIQUE (part_type_code, term_normalized)
);
INSERT INTO part_synonyms (part_type_code, term, term_normalized) VALUES
  ('spark-plug','بوجيه','بوجيه'),('spark-plug','بوجيهات','بوجيهات'),
  ('spark-plug','شمعة احتراق','شمعه احتراق'),('spark-plug','شمعات احتراق','شمعات احتراق'),
  ('brake-pad','تيل فرامل','تيل فرامل'),('brake-pad','تيل','تيل'),
  ('brake-pad','فحمات فرامل','فحمات فرامل'),('brake-pad','لقم فرامل','لقم فرامل'),
  ('brake-disc','طنبورة','طنبوره'),('brake-disc','طنابير','طنابير'),
  ('shock-absorber','مساعدين','مساعدين'),('battery','بطارية','بطاريه'),
  ('alternator','دينامو','دينامو'),('starter-motor','مارش','مارش'),
  ('clutch-kit','دبرياج','دبرياج'),('cv-joint','كبالن','كبالن'),
  ('ignition-coil','موبينة','موبينه'),('headlamp','فوانيس','فوانيس'),
  ('wiper-blade','مساحات','مساحات'),('radiator','رادياتير','رادياتير');

-- ---------- dealer profile on the existing sellers table ----------
ALTER TABLE sellers
  ADD COLUMN slug varchar(160),
  ADD COLUMN city varchar(120),
  ADD COLUMN address text,
  ADD COLUMN phone varchar(60),
  ADD COLUMN whatsapp varchar(60),
  ADD COLUMN description text,
  ADD COLUMN approved_at timestamptz;
CREATE UNIQUE INDEX uq_sellers_slug ON sellers (slug) WHERE slug IS NOT NULL;
COMMENT ON COLUMN sellers.status IS
  'pending / approved / suspended. Only an approved dealer may publish; the public dealer page shows approved dealers only. No in-site payment or commission in this phase: the buyer contacts the dealer directly.';

-- ---------- one definition per real part, linked by fingerprint ----------
CREATE TABLE part_definitions (
  id uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  fingerprint char(64) NOT NULL UNIQUE,
  part_type_code varchar(60) NOT NULL REFERENCES part_types(code) DEFERRABLE,
  market_name varchar(200) NOT NULL,
  manufacturer varchar(160) NOT NULL,
  part_model varchar(160),
  manufacturer_number varchar(120),
  oem_number varchar(120),
  alternate_numbers text[] NOT NULL DEFAULT '{}',
  -- Separator-free uppercase copies for exact-number search.
  manufacturer_number_norm varchar(120),
  oem_number_norm varchar(120),
  country_of_origin varchar(80),
  manufacture_year smallint,
  description text,
  notes text,
  other_fitments text,
  guided_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  no_visible_number boolean NOT NULL DEFAULT false,
  created_by_seller_id uuid REFERENCES sellers(id) DEFERRABLE,
  created_at timestamptz NOT NULL DEFAULT (now()),
  updated_at timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT ck_part_definitions_identity CHECK (
    part_model IS NOT NULL OR manufacturer_number IS NOT NULL OR oem_number IS NOT NULL
  ),
  CONSTRAINT ck_part_definitions_number CHECK (
    no_visible_number
    OR manufacturer_number IS NOT NULL OR oem_number IS NOT NULL
    OR COALESCE(array_length(alternate_numbers, 1), 0) >= 1
  ),
  CONSTRAINT ck_part_definitions_year CHECK (
    manufacture_year IS NULL OR manufacture_year BETWEEN 1950 AND 2100
  )
);
CREATE INDEX ix_part_definitions_type ON part_definitions (part_type_code);
CREATE INDEX ix_part_definitions_mfr_number ON part_definitions (manufacturer_number_norm);
CREATE INDEX ix_part_definitions_oem_number ON part_definitions (oem_number_norm);

-- ---------- fitments: basic filters, several cars, exclusions, trust ----------
CREATE TABLE part_fitments (
  id uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  definition_id uuid NOT NULL REFERENCES part_definitions(id) ON DELETE CASCADE DEFERRABLE,
  car_brand varchar(120) NOT NULL,
  car_model varchar(160) NOT NULL,
  year_from smallint,
  year_to smallint,
  generation varchar(120),
  engine varchar(160),
  trim varchar(160),
  mounting_position varchar(120),
  -- An exclusion row says "fits this range EXCEPT this car/engine/trim".
  is_exclusion boolean NOT NULL DEFAULT false,
  trust_level varchar(20) NOT NULL DEFAULT 'dealer_claim',
  -- Transferred claims (the 9,521) are reference/suggestions only.
  is_reference_only boolean NOT NULL DEFAULT false,
  source_note text,
  reviewed_by uuid REFERENCES users(id) DEFERRABLE,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT (now()),
  updated_at timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT ck_part_fitments_years CHECK (
    (year_from IS NULL OR year_from BETWEEN 1950 AND 2100)
    AND (year_to IS NULL OR year_to BETWEEN 1950 AND 2100)
    AND (year_from IS NULL OR year_to IS NULL OR year_from <= year_to)
  ),
  CONSTRAINT ck_part_fitments_trust CHECK (trust_level IN ('oem','reviewed','dealer_claim')),
  -- Reference-only rows can never claim reviewed/OEM trust.
  CONSTRAINT ck_part_fitments_reference_trust CHECK (
    NOT is_reference_only OR trust_level = 'dealer_claim'
  ),
  CONSTRAINT ck_part_fitments_reviewed_evidence CHECK (
    trust_level = 'dealer_claim' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
  )
);
CREATE INDEX ix_part_fitments_definition ON part_fitments (definition_id);
CREATE INDEX ix_part_fitments_car ON part_fitments (lower(car_brand), lower(car_model))
  WHERE NOT is_exclusion AND NOT is_reference_only;

-- The transferred claims already in compatibility_records get the same marker.
ALTER TABLE compatibility_records
  ADD COLUMN is_reference_only boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN compatibility_records.is_reference_only IS
  'True for transferred/unverified claims kept as reference and suggestions only; never shown as a verified fitment.';

-- ---------- offers: sale data, review states, 30-day expiry ----------
CREATE TABLE part_offers (
  id uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  definition_id uuid NOT NULL REFERENCES part_definitions(id) DEFERRABLE,
  seller_id uuid NOT NULL REFERENCES sellers(id) DEFERRABLE,
  condition varchar(10) NOT NULL DEFAULT 'new',
  quantity int NOT NULL DEFAULT 1,
  price_amount numeric(12,2) NOT NULL,
  currency_code char(3) NOT NULL DEFAULT 'EGP',
  city varchar(120) NOT NULL,
  pickup_available boolean NOT NULL DEFAULT true,
  delivery_available boolean NOT NULL DEFAULT false,
  delivery_note text,
  warranty varchar(200),
  contact_phone varchar(60) NOT NULL,
  contact_whatsapp varchar(60),
  status varchar(20) NOT NULL DEFAULT 'draft',
  completeness smallint NOT NULL DEFAULT 0,
  -- "No visible number" offers are flagged for stricter review.
  stricter_review boolean NOT NULL DEFAULT false,
  review_note text,
  reviewed_by uuid REFERENCES users(id) DEFERRABLE,
  reviewed_at timestamptz,
  published_at timestamptz,
  last_confirmed_at timestamptz,
  expires_at timestamptz,
  sold_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT (now()),
  updated_at timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT ck_part_offers_condition CHECK (condition IN ('new','used')),
  CONSTRAINT ck_part_offers_status CHECK (
    status IN ('draft','in_review','published','sold','suspended','expired')
  ),
  CONSTRAINT ck_part_offers_price CHECK (price_amount >= 0),
  CONSTRAINT ck_part_offers_quantity CHECK (quantity >= 0),
  CONSTRAINT ck_part_offers_completeness CHECK (completeness BETWEEN 0 AND 100),
  -- Published means reviewed, dated, and inside its 30-day window anchor.
  CONSTRAINT ck_part_offers_published CHECK (
    status <> 'published'
    OR (published_at IS NOT NULL AND expires_at IS NOT NULL AND reviewed_at IS NOT NULL)
  ),
  CONSTRAINT ck_part_offers_expiry_window CHECK (
    expires_at IS NULL
    OR (COALESCE(last_confirmed_at, published_at) IS NOT NULL
        AND expires_at <= COALESCE(last_confirmed_at, published_at) + interval '30 days' + interval '1 minute')
  )
);
CREATE INDEX ix_part_offers_public ON part_offers (status, expires_at)
  WHERE status = 'published';
CREATE INDEX ix_part_offers_definition ON part_offers (definition_id, status);
CREATE INDEX ix_part_offers_seller ON part_offers (seller_id, status);
CREATE INDEX ix_part_offers_city ON part_offers (lower(city)) WHERE status = 'published';

-- Minimum 3 photos, directed kinds; enforced at submit-for-review in the API
-- (a draft may be incomplete), the kinds are enforced here.
CREATE TABLE part_offer_photos (
  id uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  offer_id uuid NOT NULL REFERENCES part_offers(id) ON DELETE CASCADE DEFERRABLE,
  kind varchar(20) NOT NULL,
  url varchar(1000) NOT NULL,
  sort_order smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT ck_part_offer_photos_kind CHECK (
    kind IN ('full','label','mounting','defect','other')
  )
);
CREATE INDEX ix_part_offer_photos_offer ON part_offer_photos (offer_id, sort_order);

COMMENT ON TABLE part_offers IS
  'Dealer sale offers over shared part definitions. No in-site payment or commission in this phase; the buyer contacts the dealer. Published offers expire 30 days after publishing or the last availability confirmation.';

-- Down Migration
DROP TABLE IF EXISTS part_offer_photos;
DROP TABLE IF EXISTS part_offers;
ALTER TABLE compatibility_records DROP COLUMN IF EXISTS is_reference_only;
DROP TABLE IF EXISTS part_fitments;
DROP TABLE IF EXISTS part_definitions;
DROP INDEX IF EXISTS uq_sellers_slug;
ALTER TABLE sellers
  DROP COLUMN IF EXISTS approved_at,
  DROP COLUMN IF EXISTS description,
  DROP COLUMN IF EXISTS whatsapp,
  DROP COLUMN IF EXISTS phone,
  DROP COLUMN IF EXISTS address,
  DROP COLUMN IF EXISTS city,
  DROP COLUMN IF EXISTS slug;
DROP TABLE IF EXISTS part_synonyms;
DROP TABLE IF EXISTS part_types;
