-- The schema 0021 lands on, cut down to what it touches.
--
-- Why a fixture and not the real chain: 0001-0020 needs PostgreSQL with pg_trgm,
-- citext and pgcrypto, and this test runs on PGlite (PostgreSQL 16 on wasm), which
-- has no extensions. So the statements below are the real ones for the columns and
-- constraints 0021 depends on, copied out of the migrations named beside each
-- table, with the columns 0021 never reads left out. A column this file drops that
-- 0021 does read would make the test fail loudly, which is the point: the fixture is
-- the contract, and it is checked against the real files by the test itself
-- (see "the fixture carries every column 0021 reads").
--
-- Not in this file, and not exercised by these tests: the extension-dependent parts
-- of 0001 (trigram search, citext columns), 0002-0005, 0007-0020, the migration
-- runner, and the real 0001-0020 chain.

CREATE TYPE verification_status AS ENUM (
  'unverified',
  'in_review',
  'verified',
  'rejected',
  'deprecated'
);

-- 0006_catalogue_thin_rows.sql:33
CREATE TYPE spec_value_state AS ENUM (
  'value', 'unavailable', 'not_recorded', 'unknown', 'not_applicable'
);

-- 0006_catalogue_thin_rows.sql:30
CREATE TYPE trim_kind AS ENUM ('named_trim', 'model_level');

-- 0001_baseline_v1.3.1.sql: users. Only the key is read (recorded_by / terms_checked_by).
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid()
);

-- 0001_baseline_v1.3.1.sql: markets
CREATE TABLE markets (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code       varchar(10) UNIQUE NOT NULL,
  name       varchar(80) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 0001_baseline_v1.3.1.sql: data_sources
CREATE TABLE data_sources (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         varchar(200) NOT NULL,
  url          varchar(500),
  license_id   uuid,
  retrieved_at date,
  notes        text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- 0001_baseline_v1.3.1.sql: specification_definitions
CREATE TABLE specification_definitions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope      varchar(10) NOT NULL DEFAULT 'vehicle',
  code       varchar(80) UNIQUE NOT NULL,
  name       varchar(120) NOT NULL,
  data_type  varchar(10) NOT NULL,
  unit       varchar(20),
  category   varchar(40),
  sort_order smallint DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 0001_baseline_v1.3.1.sql: vehicle_models
CREATE TABLE vehicle_models (
  id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name    varchar(120) NOT NULL,
  slug    varchar(160) UNIQUE NOT NULL,
  status  varchar(20) NOT NULL DEFAULT 'draft'
);

-- 0001_baseline_v1.3.1.sql: generations (0006 made code and start_year nullable)
CREATE TABLE generations (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id   uuid NOT NULL,
  code       varchar(40),
  start_year smallint
);

-- 0001_baseline_v1.3.1.sql: production_years (0006 made model_year nullable)
CREATE TABLE production_years (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  generation_id uuid NOT NULL,
  market_id     uuid NOT NULL,
  model_year    smallint
);

-- 0001_baseline_v1.3.1.sql: trims (0006 added trim_kind)
CREATE TABLE trims (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  production_year_id uuid NOT NULL,
  name               varchar(120),
  trim_kind          trim_kind NOT NULL DEFAULT 'named_trim'
);

-- 0001_baseline_v1.3.1.sql: vehicle_configurations
CREATE TABLE vehicle_configurations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trim_id         uuid NOT NULL,
  content_level   smallint NOT NULL DEFAULT 1,
  verification_status verification_status NOT NULL DEFAULT 'unverified'
);

-- 0001_baseline_v1.3.1.sql: vehicle_specifications, with 0006's three columns and
-- its replacement of ck_vspec_exactly_one_value by ck_vspec_state_matches_value.
CREATE TABLE vehicle_specifications (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_configuration_id uuid NOT NULL,
  definition_id            uuid NOT NULL,
  value_number             numeric(14,4),
  value_text               text,
  verification_status      verification_status NOT NULL DEFAULT 'unverified',
  source_id                uuid,
  value_state              spec_value_state NOT NULL DEFAULT 'value',
  evidence                 text,
  retrieved_at             date,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_vspec_state_matches_value
    CHECK (((value_state = 'value')
      = (((value_number IS NOT NULL)::int + (value_text IS NOT NULL)::int) = 1)))
);
