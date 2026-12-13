-- WP4 (order 007): the 20 report queries, as raw SQL that psql can run.
--
-- Each block is a comment naming the query a visitor types, then one statement
-- that calls search_catalog() with the terms and category words the API sends
-- for that query (apps/api/src/search/arabic-normalizer.ts produces exactly
-- these, and apps/api/test/search.spec.ts asserts the folding agrees with
-- search_normalize()).
--
-- Run against a migrated and seeded database:
--   psql "$DATABASE_URL" -f scripts/search/test-queries.sql
-- or let scripts/search/run-queries.ts run it and print rows and timings:
--   npx tsx scripts/search/run-queries.ts --database-url "$DATABASE_URL"
--
-- The 20 cover every group the order names: the vehicle words, the five brands
-- in Arabic and in Latin, the transmission words and the parts words.

-- @query: سيارة
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['car', 'vehicle', 'سياره'], ARRAY['vehicle'], 'all', 20);

-- @query: عربية
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['car', 'vehicle', 'عربيه'], ARRAY['vehicle'], 'all', 20);

-- @query: مركبة
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['car', 'vehicle', 'مركبه'], ARRAY['vehicle'], 'all', 20);

-- @query: car
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['car', 'vehicle'], ARRAY['vehicle'], 'all', 20);

-- @query: BMW
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['bmw'], ARRAY[]::text[], 'all', 20);

-- @query: بي ام دبليو
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['bmw', 'بي ام دبليو'], ARRAY[]::text[], 'all', 20);

-- @query: مرسيدس
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['mercedes', 'mercedes-benz', 'benz', 'مرسيدس'], ARRAY[]::text[], 'all', 20);

-- @query: Mercedes
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['mercedes', 'mercedes-benz', 'benz'], ARRAY[]::text[], 'all', 20);

-- @query: تويوتا
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['toyota', 'تويوتا'], ARRAY[]::text[], 'all', 20);

-- @query: Toyota
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['toyota'], ARRAY[]::text[], 'all', 20);

-- @query: هيونداي
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['hyundai', 'هيونداي'], ARRAY[]::text[], 'all', 20);

-- @query: Hyundai
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['hyundai'], ARRAY[]::text[], 'all', 20);

-- @query: نيسان
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['nissan', 'نيسان'], ARRAY[]::text[], 'all', 20);

-- @query: Nissan
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['nissan'], ARRAY[]::text[], 'all', 20);

-- @query: شيفروليه
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['chevrolet', 'chevy', 'شيفروليه'], ARRAY[]::text[], 'all', 20);

-- @query: Chevrolet
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['chevrolet', 'chevy'], ARRAY[]::text[], 'all', 20);

-- @query: فتيس
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(
  ARRAY['transmission', 'gearbox', 'فتيس', 'ناقل حركه'], ARRAY[]::text[], 'all', 20
);

-- @query: ناقل حركة
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(
  ARRAY['transmission', 'gearbox', 'فتيس', 'ناقل حركه'], ARRAY[]::text[], 'all', 20
);

-- @query: transmission
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(
  ARRAY['transmission', 'gearbox', 'فتيس', 'ناقل حركه'], ARRAY[]::text[], 'all', 20
);

-- @query: قطع غيار
SELECT kind, title, subtitle, slug, score, total_count
FROM search_catalog(ARRAY['parts', 'part', 'قطع غيار'], ARRAY['part'], 'all', 20);
