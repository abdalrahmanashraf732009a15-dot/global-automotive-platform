-- constraint_tests.sql | run AFTER DATABASE_SCHEMA_postgres.sql on an EMPTY database.
-- v1.3.1 (test content unchanged since v1.2). Seeds minimal valid data, then proves each constraint REJECTS bad data and accepts good data.
-- Output: table test_results (name, expected, passed). All rows must show passed = true.
-- Row count: one row per expect_reject / expect_accept / expect_reject_msg call, plus the two rows
-- the partial-index test and the 0026 status-trail test insert directly. This file has 162 such
-- calls, so 164 rows. A grep for the three helper names finds fewer than 162: some calls sit inside
-- DO blocks and some are wrapped across lines, so the number is counted by running the file, not by
-- grepping it, and CONSTRAINT_TESTS_EXPECTED is that measured number.
-- 0057 replaced 0008's one refusal with three assertions on a single tuple (a category takes a
-- second configuration; the same powertrain with a stated body is a second configuration; the same
-- tuple twice is refused). That is where the last two rows came from.

CREATE TABLE test_results (name text, expected text, passed boolean, reason text);

CREATE FUNCTION expect_reject(test_name text, stmt text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
    INSERT INTO test_results VALUES (test_name, 'rejected', false, 'statement was accepted');   -- statement succeeded: BAD
    RAISE EXCEPTION 'rollback test row' USING ERRCODE = 'P0001';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'rollback test row' THEN
      NULL; -- the failed marker was rolled back with the subtransaction, re-add below
      INSERT INTO test_results VALUES (test_name, 'rejected', false, 'statement was accepted');
    ELSE
      INSERT INTO test_results VALUES (test_name, 'rejected', true, left(SQLERRM, 110));
    END IF;
  END;
END $$;

CREATE FUNCTION expect_accept(test_name text, stmt text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
    INSERT INTO test_results VALUES (test_name, 'accepted', true, 'ok');
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO test_results VALUES (test_name, 'accepted', false, left(SQLERRM, 110));
  END;
END $$;

-- rejected AND the error message must contain a given text (proves WHICH rule fired)
CREATE FUNCTION expect_reject_msg(test_name text, stmt text, needle text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
    INSERT INTO test_results VALUES (test_name, 'rejected by ' || needle, false, 'statement was accepted');
    RAISE EXCEPTION 'rollback test row' USING ERRCODE = 'P0001';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'rollback test row' THEN
      /* The marker row above was written inside the subtransaction the RAISE rolls back, so it
         is gone by the time this branch runs. expect_reject re-writes it here; this helper did
         not, and an accepted statement therefore left no row at all and vanished from the count
         instead of failing. Re-write it, for the same reason. */
      INSERT INTO test_results VALUES (test_name, 'rejected by ' || needle, false, 'statement was accepted');
    ELSIF position(needle in SQLERRM) > 0 THEN
      INSERT INTO test_results VALUES (test_name, 'rejected by ' || needle, true, left(SQLERRM, 110));
    ELSE
      INSERT INTO test_results VALUES (test_name, 'rejected by ' || needle, false, 'rejected by something else: ' || left(SQLERRM, 80));
    END IF;
  END;
END $$;

-- ---------- seed (valid data) ----------
-- 0016 declares 'en' and 'ar' so a translation can name its target locale; the fixture
-- upserts so the suite runs on a schema where those rows already exist.
INSERT INTO locales (code, name) VALUES ('en','English') ON CONFLICT (code) DO NOTHING;
INSERT INTO users (id, email) VALUES ('00000000-0000-0000-0000-000000000001','a@example.test'),
                                     ('00000000-0000-0000-0000-000000000002','b@example.test');
INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256) VALUES
 ('10000000-0000-0000-0000-000000000001','k/evidence.pdf','application/pdf',1,repeat('a',64)),
 ('10000000-0000-0000-0000-000000000002','k/model.glb','model/gltf-binary',1,repeat('b',64)),
 ('10000000-0000-0000-0000-000000000003','k/photo.jpg','image/jpeg',1,repeat('c',64));
-- approved licence. The type is a real one from the allow-list in migration 0018:
-- since then license_is_approved() refuses a type the platform cannot honour.
INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed, evidence_media_asset_id)
 VALUES ('20000000-0000-0000-0000-000000000001','CC-BY-4.0','https://example.test/l','Test source',true,'10000000-0000-0000-0000-000000000001');
SELECT fn_approve_verified('asset_licenses','20000000-0000-0000-0000-000000000001',90,
 '00000000-0000-0000-0000-000000000001','constraint-test fixture');
-- a 3d licence, for the rows that back a 3D asset (order 068 §4: license_scope decides
-- which allow-list applies, and license_guard() refuses a licence attached to the wrong kind)
INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed, evidence_media_asset_id, license_scope)
 VALUES ('20000000-0000-0000-0000-000000000003','CC-BY-4.0','https://example.test/l3','Test source',true,'10000000-0000-0000-0000-000000000001','3d');
SELECT fn_approve_verified('asset_licenses','20000000-0000-0000-0000-000000000003',90,
 '00000000-0000-0000-0000-000000000001','constraint-test fixture');
-- unverified licence
INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed)
 VALUES ('20000000-0000-0000-0000-000000000002','TEST-LICENSE','https://example.test/l2','Unverified source',true);
-- the same, scoped for 3D: an unverified 3d licence, so the "unverified" case fails on
-- approval rather than on the kind (order 068 §4)
INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed, license_scope)
 VALUES ('20000000-0000-0000-0000-000000000004','TEST-LICENSE','https://example.test/l4','Unverified source',true,'3d');
-- vehicle chain
INSERT INTO manufacturers (id,name,slug) VALUES ('30000000-0000-0000-0000-000000000001','TestMaker','testmaker');
INSERT INTO brands (id,manufacturer_id,name,slug) VALUES ('30000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','TestBrand','testbrand');
INSERT INTO vehicle_models (id,brand_id,name,slug) VALUES ('30000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000002','TestModel','testmodel');
INSERT INTO generations (id,model_id,code,start_year) VALUES ('30000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000003','T1',2020);
INSERT INTO markets (id,code,name) VALUES ('30000000-0000-0000-0000-000000000005','EU','Europe');
INSERT INTO production_years (id,generation_id,model_id,market_id,model_year) VALUES ('30000000-0000-0000-0000-000000000006','30000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000005',2021);
INSERT INTO trims (id,production_year_id,name) VALUES ('30000000-0000-0000-0000-000000000007','30000000-0000-0000-0000-000000000006','Base');
INSERT INTO engines (id,engine_code) VALUES ('30000000-0000-0000-0000-000000000008','E1');
INSERT INTO engine_configurations (id,engine_id) VALUES ('30000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-000000000008');
INSERT INTO transmissions (id,code,type) VALUES ('30000000-0000-0000-0000-00000000000a','AT8','automatic');
INSERT INTO drivetrains (id,code,name) VALUES ('30000000-0000-0000-0000-00000000000b','RWD','Rear wheel drive');
INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
 VALUES ('30000000-0000-0000-0000-00000000000c','30000000-0000-0000-0000-000000000007','30000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b');
INSERT INTO specification_definitions (id,code,name,data_type) VALUES ('30000000-0000-0000-0000-00000000000d','top_speed','Top speed','number');
INSERT INTO data_sources (id,name,url) VALUES ('40000000-0000-0000-0000-0000000000aa','Constraint fixture source','https://example.test/constraint-fixture');
INSERT INTO product_brands (id,name,slug) VALUES ('40000000-0000-0000-0000-000000000001','PB','pb');
INSERT INTO product_categories (id,code,name,source_id) VALUES ('40000000-0000-0000-0000-000000000002','wheels','Wheels','40000000-0000-0000-0000-0000000000aa');
INSERT INTO products (id,product_brand_id,category_id,sku,name,slug,source_id) VALUES ('40000000-0000-0000-0000-000000000003','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU1','Wheel','wheel','40000000-0000-0000-0000-0000000000aa');
INSERT INTO community_posts (id,user_id,post_type) VALUES ('50000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','text');
INSERT INTO vehicle_3d_models (id,generation_id,name) VALUES ('60000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000004','Draft model');
INSERT INTO assets_3d (id,vehicle_3d_model_id,kind,media_asset_id) VALUES ('60000000-0000-0000-0000-000000000002','60000000-0000-0000-0000-000000000001','part','10000000-0000-0000-0000-000000000002');
INSERT INTO materials (id,code,name,material_type,pbr_params) VALUES ('60000000-0000-0000-0000-000000000003','m1','Paint','paint','{}');
INSERT INTO customization_categories (id,code,name,area) VALUES ('60000000-0000-0000-0000-000000000004','wheels','Wheels','exterior');
INSERT INTO saved_builds (id,user_id,vehicle_configuration_id,vehicle_3d_model_id,name) VALUES ('70000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-00000000000c','60000000-0000-0000-0000-000000000001','b1');

-- ---------- 1. basic CHECKs ----------
SELECT expect_reject('generations: end_year < start_year',
 $$INSERT INTO generations (model_id,code,start_year,end_year) VALUES ('30000000-0000-0000-0000-000000000003','BAD',2020,2019)$$);
SELECT expect_accept('generations: end_year >= start_year',
 $$INSERT INTO generations (model_id,code,start_year,end_year) VALUES ('30000000-0000-0000-0000-000000000003','OK',2020,2020)$$);
SELECT expect_reject('vehicle_specifications: both values set',
 $$INSERT INTO vehicle_specifications (vehicle_configuration_id,definition_id,value_number,value_text) VALUES ('30000000-0000-0000-0000-00000000000c','30000000-0000-0000-0000-00000000000d',1,'x')$$);
SELECT expect_reject('vehicle_specifications: no value set',
 $$INSERT INTO vehicle_specifications (vehicle_configuration_id,definition_id) VALUES ('30000000-0000-0000-0000-00000000000c','30000000-0000-0000-0000-00000000000d')$$);
SELECT expect_accept('vehicle_specifications: one value',
 $$INSERT INTO vehicle_specifications (vehicle_configuration_id,definition_id,value_number) VALUES ('30000000-0000-0000-0000-00000000000c','30000000-0000-0000-0000-00000000000d',250)$$);
SELECT expect_reject('customization_options: material type without material_id',
 $$INSERT INTO customization_options (category_id,code,name,option_type) VALUES ('60000000-0000-0000-0000-000000000004','o1','O1','material')$$);
SELECT expect_reject('customization_options: part type with material_id',
 $$INSERT INTO customization_options (category_id,code,name,option_type,material_id) VALUES ('60000000-0000-0000-0000-000000000004','o2','O2','part','60000000-0000-0000-0000-000000000003')$$);
SELECT expect_reject('customization_options: unknown option_type',
 $$INSERT INTO customization_options (category_id,code,name,option_type,parameter_data) VALUES ('60000000-0000-0000-0000-000000000004','o3','O3','banana','{}')$$);
SELECT expect_accept('customization_options: material with material_id',
 $$INSERT INTO customization_options (category_id,code,name,option_type,material_id) VALUES ('60000000-0000-0000-0000-000000000004','o4','O4','material','60000000-0000-0000-0000-000000000003')$$);
SELECT expect_accept('customization_options: part with asset_3d_id',
 $$INSERT INTO customization_options (category_id,code,name,option_type,asset_3d_id) VALUES ('60000000-0000-0000-0000-000000000004','o5','O5','part','60000000-0000-0000-0000-000000000002')$$);
SELECT expect_reject('compatibility_records: no scope',
 $$INSERT INTO compatibility_records (product_id) VALUES ('40000000-0000-0000-0000-000000000003')$$);
SELECT expect_reject('compatibility_records: two scopes',
 $$INSERT INTO compatibility_records (product_id,generation_id,trim_id) VALUES ('40000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000007')$$);
SELECT expect_accept('compatibility_records: exactly one scope',
 $$INSERT INTO compatibility_records (product_id,generation_id,source_id,source_url,source_fetched_at) VALUES ('40000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000004','40000000-0000-0000-0000-0000000000aa','https://example.test/constraint-fixture#page=1','2026-12-16')$$);
SELECT expect_reject('product_reviews: rating 0',
 $$INSERT INTO product_reviews (product_id,user_id,rating) VALUES ('40000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001',0)$$);
SELECT expect_reject('product_reviews: rating 6',
 $$INSERT INTO product_reviews (product_id,user_id,rating) VALUES ('40000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001',6)$$);
SELECT expect_accept('product_reviews: rating 5',
 $$INSERT INTO product_reviews (product_id,user_id,rating) VALUES ('40000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001',5)$$);
SELECT expect_reject('likes: no target',
 $$INSERT INTO likes (user_id) VALUES ('00000000-0000-0000-0000-000000000001')$$);
SELECT expect_reject('likes: two targets',
 $$INSERT INTO likes (user_id,post_id,saved_build_id) VALUES ('00000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','70000000-0000-0000-0000-000000000001')$$);
SELECT expect_accept('likes: one target',
 $$INSERT INTO likes (user_id,post_id) VALUES ('00000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001')$$);
SELECT expect_reject('favorites: no target',
 $$INSERT INTO favorites (user_id) VALUES ('00000000-0000-0000-0000-000000000001')$$);
SELECT expect_reject('favorites: two targets',
 $$INSERT INTO favorites (user_id,generation_id,product_id) VALUES ('00000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000004','40000000-0000-0000-0000-000000000003')$$);
SELECT expect_accept('favorites: one target',
 $$INSERT INTO favorites (user_id,product_id) VALUES ('00000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000003')$$);
SELECT expect_reject('follows: self-follow',
 $$INSERT INTO follows (follower_id,followed_id) VALUES ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001')$$);
SELECT expect_accept('follows: different users',
 $$INSERT INTO follows (follower_id,followed_id) VALUES ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002')$$);
SELECT expect_reject('competitions: ends_at = starts_at',
 $$INSERT INTO competitions (title,starts_at,ends_at) VALUES ('c', '2030-01-01', '2030-01-01')$$);
SELECT expect_accept('competitions: ends_at > starts_at',
 $$INSERT INTO competitions (title,starts_at,ends_at) VALUES ('c', '2030-01-01', '2030-02-01')$$);
SELECT expect_reject('users: duplicate email differing only by case',
 $$INSERT INTO users (email) VALUES ('A@EXAMPLE.TEST')$$);

-- ---------- 2. content levels ----------
-- 2a. the CHECK itself (trigger still enabled: the guard lets out-of-range values through to the CHECK)
SELECT expect_reject_msg('content_level 0 rejected by the CHECK (trigger enabled)',
 $$UPDATE vehicle_configurations SET content_level = 0$$, 'ck_vcfg_content_level');
SELECT expect_reject_msg('content_level 6 rejected by the CHECK (trigger enabled)',
 $$UPDATE vehicle_configurations SET content_level = 6$$, 'ck_vcfg_content_level');
-- 2b. same tests with the guard trigger DISABLED, so only the CHECK can fire.
-- 0065's deferred octane constraint triggers leave pending trigger events on
-- this table inside the suite's single transaction, and ALTER TABLE refuses
-- while they pend: flush them first, restore deferral after re-enabling.
SET CONSTRAINTS ALL IMMEDIATE;
ALTER TABLE vehicle_configurations DISABLE TRIGGER trg_vcfg_level_guard;
SELECT expect_reject_msg('content_level 0 rejected by the CHECK (trigger DISABLED)',
 $$UPDATE vehicle_configurations SET content_level = 0$$, 'ck_vcfg_content_level');
SELECT expect_reject_msg('content_level 6 rejected by the CHECK (trigger DISABLED)',
 $$UPDATE vehicle_configurations SET content_level = 6$$, 'ck_vcfg_content_level');
ALTER TABLE vehicle_configurations ENABLE TRIGGER trg_vcfg_level_guard;
SET CONSTRAINTS ALL DEFERRED;
-- 2c. level 1 is the default and needs nothing
SELECT expect_accept('content_level 1 allowed with no photo and no 3D',
 $$UPDATE vehicle_configurations SET content_level = 1$$);
-- 2d. level 2 needs a published photo with an approved licence
SELECT expect_reject_msg('content_level 2 rejected: no photo at all',
 $$UPDATE vehicle_configurations SET content_level = 2$$, 'published vehicle image');
INSERT INTO vehicle_images (id,production_year_id,media_asset_id,view_type,status,license_id)
 VALUES ('70000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000003','exterior','draft','20000000-0000-0000-0000-000000000002');
SELECT expect_reject_msg('content_level 2 rejected: photo has an UNVERIFIED licence (draft)',
 $$UPDATE vehicle_configurations SET content_level = 2$$, 'published vehicle image');
UPDATE vehicle_images SET license_id = '20000000-0000-0000-0000-000000000001' WHERE id = '70000000-0000-0000-0000-000000000001';
SELECT expect_reject_msg('content_level 2 rejected: photo has approved licence but is only a draft',
 $$UPDATE vehicle_configurations SET content_level = 2$$, 'published vehicle image');
UPDATE vehicle_images SET status = 'published' WHERE id = '70000000-0000-0000-0000-000000000001';
SELECT expect_accept('content_level 2 allowed: published photo with approved licence',
 $$UPDATE vehicle_configurations SET content_level = 2$$);
-- 2e. level 3 and above also need a published 3D model with an approved licence
SELECT expect_reject_msg('content_level 3 rejected without published 3D model + approved licence',
 $$UPDATE vehicle_configurations SET content_level = 3$$, 'published 3D model');

-- ---------- 3. licences ----------
SELECT expect_reject('asset_licenses: commercial_use_allowed NULL',
 $$INSERT INTO asset_licenses (license_type,source_url,source_name) VALUES ('x','https://e.test','s')$$);
SELECT expect_reject_msg('asset_licenses: verified without evidence',
 $$SELECT fn_approve_verified('asset_licenses','20000000-0000-0000-0000-000000000002',90,
     '00000000-0000-0000-0000-000000000001','constraint-test fixture')$$, 'ck_license_verified_fields');
SELECT expect_reject('asset_licenses: attribution required without text',
 $$INSERT INTO asset_licenses (license_type,source_url,source_name,commercial_use_allowed,attribution_required) VALUES ('x','https://e.test','s',true,true)$$);
SELECT expect_reject('published image without license_id (CHECK)',
 $$INSERT INTO media_assets (storage_key,mime_type,byte_size,checksum_sha256,status) VALUES ('k/x','image/jpeg',1,repeat('d',64),'published')$$);
SELECT expect_reject('published image with UNVERIFIED licence (trigger)',
 $$INSERT INTO media_assets (storage_key,mime_type,byte_size,checksum_sha256,status,license_id) VALUES ('k/y','image/jpeg',1,repeat('e',64),'published','20000000-0000-0000-0000-000000000002')$$);
SELECT expect_accept('published image with approved licence',
 $$INSERT INTO media_assets (id,storage_key,mime_type,byte_size,checksum_sha256,status,license_id) VALUES ('10000000-0000-0000-0000-000000000009','k/z','image/jpeg',1,repeat('f',64),'published','20000000-0000-0000-0000-000000000001')$$);
SELECT expect_reject('publish vehicle_3d_model without licence',
 $$UPDATE vehicle_3d_models SET status='published' WHERE id='60000000-0000-0000-0000-000000000001'$$);
SELECT expect_reject('publish vehicle_images row with unverified licence',
 $$INSERT INTO vehicle_images (production_year_id,media_asset_id,view_type,status,license_id) VALUES ('30000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000003','exterior','published','20000000-0000-0000-0000-000000000002')$$);
SELECT expect_reject('publish product_images row without licence',
 $$INSERT INTO product_images (product_id,media_asset_id,status) VALUES ('40000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000003','published')$$);
SELECT expect_reject('publish assets_3d (part model) with unverified licence',
 $$UPDATE assets_3d SET status='published', license_id='20000000-0000-0000-0000-000000000004'$$);

-- positive path: approve licence, publish model, then level 4 is allowed
UPDATE vehicle_3d_models SET status='published', license_id='20000000-0000-0000-0000-000000000003', poly_count=120000 WHERE id='60000000-0000-0000-0000-000000000001';
SELECT expect_accept('content_level 4 allowed with approved photo and published 3D model + approved licence',
 $$UPDATE vehicle_configurations SET content_level = 4$$);
SELECT expect_reject('licence revocation blocked while published content uses it',
 $$UPDATE asset_licenses SET verification_status='rejected' WHERE id='20000000-0000-0000-0000-000000000001'$$);
SELECT expect_accept('audit view is empty when data is consistent',
 $q$DO $x$ BEGIN IF EXISTS (SELECT 1 FROM v_content_level_violations) THEN RAISE EXCEPTION 'violations'; END IF; END $x$$q$);

-- ---------- 4. partial index exists ----------
INSERT INTO test_results SELECT 'ix_compat_verified_only is a partial index', 'exists', (SELECT indexdef LIKE '%WHERE%verified%' FROM pg_indexes WHERE indexname='ix_compat_verified_only'), 'pg_indexes';

-- ---------- 5. car-row uniqueness: migration 0008 ----------
-- 0003 made the spec block (engine configuration, transmission, drivetrain, dimensions)
-- unique inside a production year, with trim_id deliberately out of the key. 0008 replaced
-- that with one configuration per car row: uniqueness is on vehicle_configurations.trim_id,
-- so two trims that share a spec block are storable and the same trim twice is not.
SELECT expect_accept('a second trim with a different spec block is accepted (0008)',
 $$WITH t AS (
     INSERT INTO trims (id,production_year_id,name)
     VALUES ('30000000-0000-0000-0000-0000000000d1','30000000-0000-0000-0000-000000000006','Long wheelbase') RETURNING id),
   c AS (
     INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
     SELECT '30000000-0000-0000-0000-0000000000e1', id, '30000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b' FROM t
     RETURNING id)
   INSERT INTO dimensions (vehicle_configuration_id,length_mm,width_mm,height_mm,wheelbase_mm)
   SELECT id, 4600, 1800, 1450, 2700 FROM c$$);
SELECT expect_accept('two trims may share one spec block (0008)',
 $$WITH t AS (
     INSERT INTO trims (id,production_year_id,name)
     VALUES ('30000000-0000-0000-0000-0000000000d2','30000000-0000-0000-0000-000000000006','Same spec, other trim') RETURNING id),
   c AS (
     INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
     SELECT '30000000-0000-0000-0000-0000000000e2', id, '30000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b' FROM t
     RETURNING id)
   INSERT INTO dimensions (vehicle_configuration_id,length_mm,width_mm,height_mm,wheelbase_mm)
   SELECT id, 4600, 1800, 1450, 2700 FROM c$$);

-- ---------- 6. engine content no longer decides; the car row does ----------
-- 0003 compared engine content, so two engine_configurations rows pointing at two engines rows
-- that describe the same engine counted as one spec block. 0008 leaves that rule defined but
-- unattached (its Down Migration restores it), so the tests below assert what the schema
-- enforces now: the same engine content on two trims is two cars.
INSERT INTO engines (id,engine_code,cylinders,displacement_cc,fuel_type,aspiration) VALUES
 ('30000000-0000-0000-0000-0000000000f1','E2',6,2998,'petrol','naturally aspirated'),
 ('30000000-0000-0000-0000-0000000000f2','E3',6,2998,'petrol','naturally aspirated');
INSERT INTO engine_configurations (id,engine_id,power_hp,torque_nm) VALUES
 ('30000000-0000-0000-0000-0000000000f3','30000000-0000-0000-0000-0000000000f1',280,400),
 ('30000000-0000-0000-0000-0000000000f4','30000000-0000-0000-0000-0000000000f2',280,400);
SELECT expect_accept('first config on a content-identified engine is accepted (0008)',
 $$WITH t AS (
     INSERT INTO trims (id,production_year_id,name)
     VALUES ('30000000-0000-0000-0000-0000000000d3','30000000-0000-0000-0000-000000000006','Content engine') RETURNING id),
   c AS (
     INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
     SELECT '30000000-0000-0000-0000-0000000000e3', id, '30000000-0000-0000-0000-0000000000f3','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b' FROM t
     RETURNING id)
   INSERT INTO dimensions (vehicle_configuration_id,length_mm,width_mm,height_mm,wheelbase_mm)
   SELECT id, 4700, 1850, 1460, 2750 FROM c$$);
SELECT expect_accept('the same engine content on another trim is accepted (0008)',
 $$WITH t AS (
     INSERT INTO trims (id,production_year_id,name)
     VALUES ('30000000-0000-0000-0000-0000000000d4','30000000-0000-0000-0000-000000000006','Same engine content') RETURNING id),
   c AS (
     INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
     SELECT '30000000-0000-0000-0000-0000000000e4', id, '30000000-0000-0000-0000-0000000000f4','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b' FROM t
     RETURNING id)
   INSERT INTO dimensions (vehicle_configuration_id,length_mm,width_mm,height_mm,wheelbase_mm)
   SELECT id, 4700, 1850, 1460, 2750 FROM c$$);
SELECT expect_accept('a configuration with no dimensions row is accepted (0008)',
 $$WITH t AS (
     INSERT INTO trims (id,production_year_id,name)
     VALUES ('30000000-0000-0000-0000-0000000000d5','30000000-0000-0000-0000-000000000006','No dimensions yet') RETURNING id)
   INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
   SELECT '30000000-0000-0000-0000-0000000000e5', id, '30000000-0000-0000-0000-0000000000f3','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b' FROM t$$);
-- The same car row twice: a second configuration on the trim seeded above, with a different
-- engine configuration so that only the 0008 index on trim_id can refuse it (uq_vehicle_config
-- from 0001 would answer for the identical tuple, which is not what 0008 added).
-- 0057 replaced 0008's rule. A named category now holds as many configurations as its
-- document states, and what the schema refuses is the same configuration twice: the key
-- is (trim, engine configuration, transmission, drivetrain, body), NULLS NOT DISTINCT.
-- The three assertions below share one tuple on purpose, so the refusal is the refusal
-- of a row this section has just written and not of a row some earlier section wrote:
--   (trim 007, engine configuration f4, transmission 00a, drivetrain 00b)
-- first with no body, then with a stated body, then the stated-body row again.
SELECT expect_accept('a second configuration under one named category is accepted (0057)',
 $$INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
   VALUES ('30000000-0000-0000-0000-0000000000e8','30000000-0000-0000-0000-000000000007','30000000-0000-0000-0000-0000000000f4','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b')$$);
SELECT expect_accept('the same powertrain with a stated body is a second configuration (0057)',
 $$INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,body_style)
   VALUES ('30000000-0000-0000-0000-0000000000e9','30000000-0000-0000-0000-000000000007','30000000-0000-0000-0000-0000000000f4','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b','sedan')$$);
SELECT expect_reject_msg('the same configuration twice is refused (0057)',
 $$INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,body_style)
   VALUES ('30000000-0000-0000-0000-0000000000ea','30000000-0000-0000-0000-000000000007','30000000-0000-0000-0000-0000000000f4','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b','sedan')$$, 'uq_vehicle_config');

-- ---------- 6. Stage 04 enforcement layer: migration 0004 ----------
-- Standard 1: a published asset needs a licence, a poly count and a compression.
SELECT expect_reject_msg('standard 1: publish assets_3d without compression',
 $$UPDATE assets_3d SET status='published', license_id='20000000-0000-0000-0000-000000000003' WHERE id='60000000-0000-0000-0000-000000000002'$$,
 'needs compression');
SELECT expect_accept('standard 1: publish assets_3d with licence, poly count and compression',
 $$UPDATE assets_3d SET status='published', license_id='20000000-0000-0000-0000-000000000003', compression='meshopt' WHERE id='60000000-0000-0000-0000-000000000002'$$);
SELECT expect_reject_msg('standard 1: a published model without poly_count is refused',
 $$UPDATE vehicle_3d_models SET poly_count=NULL WHERE id='60000000-0000-0000-0000-000000000001'$$,
 'needs poly_count');
-- Standard 3: the interior camera preset table rejects a malformed position vector.
SELECT expect_reject('standard 3: camera preset with a two-element position',
 $$INSERT INTO camera_presets (vehicle_3d_model_id,code,kind,position,target) VALUES ('60000000-0000-0000-0000-000000000001','int-dash','interior','[0,1]','[0,0,0]')$$);
SELECT expect_accept('standard 3: camera preset with position, target and kind',
 $$INSERT INTO camera_presets (vehicle_3d_model_id,code,kind,position,target,fov) VALUES ('60000000-0000-0000-0000-000000000001','int-dash','interior','[0,1.1,-0.4]','[0,1.0,-1.4]',55)$$);
-- Standard 3: compare_builds returns the changed slot state for two configurations.
SELECT expect_accept('standard 3: compare_builds runs on two stored configurations',
 $$SELECT * FROM compare_builds('00000000-0000-0000-0000-000000000000'::uuid,'00000000-0000-0000-0000-000000000000'::uuid)$$);


-- ---------- 7. Stage 04 gates: the failing cases the standards name ----------
-- Sections 1-6 prove a constraint exists. This section proves the rejection the
-- standard asks for, by checking WHICH rule fired through the message, and it
-- checks the vehicle the fitment gate is talking about rather than just a count.
--
-- Standard 1, through the asset path. A publish arrives as an assets_3d row, so
-- the licence and the model's poly count are both checked from there.
INSERT INTO vehicle_3d_models (id,generation_id,name) VALUES
 ('80000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000004','Model with no poly count'),
 ('80000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000004','Model with a poly count');
UPDATE vehicle_3d_models SET poly_count=95000 WHERE id='80000000-0000-0000-0000-000000000004';
INSERT INTO assets_3d (id,vehicle_3d_model_id,kind,media_asset_id) VALUES
 ('80000000-0000-0000-0000-000000000050','80000000-0000-0000-0000-000000000003','part','10000000-0000-0000-0000-000000000002'),
 ('80000000-0000-0000-0000-000000000051','80000000-0000-0000-0000-000000000004','part','10000000-0000-0000-0000-000000000002'),
 ('80000000-0000-0000-0000-000000000052','80000000-0000-0000-0000-000000000004','part','10000000-0000-0000-0000-000000000002');

-- The licence rule on assets_3d is the baseline guard from 0001 and it fires before the
-- 0004 trigger; the needle names that rule so the test proves the licence check, not
-- just "something" rejected the row.
SELECT expect_reject_msg('standard 1: publishing an asset with no license_id',
 $$UPDATE assets_3d SET status='published', compression='meshopt' WHERE id='80000000-0000-0000-0000-000000000051'$$,
 'is missing or not approved');
SELECT expect_reject_msg('standard 1: publishing an asset whose model has no poly_count',
 $$UPDATE assets_3d SET status='published', compression='meshopt', license_id='20000000-0000-0000-0000-000000000003' WHERE id='80000000-0000-0000-0000-000000000050'$$,
 'has no poly_count');
SELECT expect_accept('standard 1: publishing an asset whose model has a poly count',
 $$UPDATE assets_3d SET status='published', compression='meshopt', license_id='20000000-0000-0000-0000-000000000003' WHERE id='80000000-0000-0000-0000-000000000052'$$);

-- Standard 2: the model on a saved build must belong to the configuration's
-- generation, and to its production year when the model pins one.
INSERT INTO generations (id,model_id,code,start_year) VALUES
 ('80000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000003','T2',2021);
INSERT INTO production_years (id,generation_id,model_id,market_id,model_year) VALUES
 ('80000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000005',2022);
INSERT INTO vehicle_3d_models (id,generation_id,name) VALUES
 ('80000000-0000-0000-0000-000000000005','80000000-0000-0000-0000-000000000001','Other generation model'),
 ('80000000-0000-0000-0000-000000000006','30000000-0000-0000-0000-000000000004','Year-pinned model');
UPDATE vehicle_3d_models SET production_year_id='80000000-0000-0000-0000-000000000002'
 WHERE id='80000000-0000-0000-0000-000000000006';

SELECT expect_reject_msg('standard 2: a saved build whose 3D model is from another generation',
 $$INSERT INTO saved_builds (user_id,vehicle_configuration_id,vehicle_3d_model_id,name)
   VALUES ('00000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-00000000000c','80000000-0000-0000-0000-000000000005','wrong generation')$$,
 'standard 2: 3D model');
SELECT expect_reject_msg('standard 2: a saved build whose 3D model is pinned to another production year',
 $$INSERT INTO saved_builds (user_id,vehicle_configuration_id,vehicle_3d_model_id,name)
   VALUES ('00000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-00000000000c','80000000-0000-0000-0000-000000000006','wrong year')$$,
 'is pinned to production year');
SELECT expect_accept('standard 2: a saved build on the matching generation',
 $$INSERT INTO saved_builds (user_id,vehicle_configuration_id,vehicle_3d_model_id,name)
   VALUES ('00000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-00000000000c','80000000-0000-0000-0000-000000000004','right generation')$$);

-- Standard 4: a product-backed option needs a verified compatibility record that
-- actually covers this vehicle, and a wheel needs four usable values, not four rows.
INSERT INTO vehicle_customization_slots (id,vehicle_3d_model_id,category_id,node_name) VALUES
 ('80000000-0000-0000-0000-000000000010','60000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000004','wheels.front');
INSERT INTO products (id,product_brand_id,category_id,sku,name,slug,source_id) VALUES
 ('80000000-0000-0000-0000-000000000021','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W1','Wheel complete','wheel-complete','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000022','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W2','Wheel no diameter','wheel-no-diameter','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000023','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W3','Wheel no width','wheel-no-width','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000024','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W4','Wheel no bolt pattern','wheel-no-bolt','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000025','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W5','Wheel no offset','wheel-no-offset','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000026','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W6','Wheel unrelated record','wheel-unrelated','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000027','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W7','Wheel no record','wheel-no-record','40000000-0000-0000-0000-0000000000aa');

INSERT INTO product_specifications (product_id,definition_id,value_number,value_text)
SELECT x.pid, sd.id, x.num, x.txt
FROM (VALUES
  ('80000000-0000-0000-0000-000000000021'::uuid,'diameter_in',19::numeric,NULL::text),
  ('80000000-0000-0000-0000-000000000021','width_in',8.5,NULL),
  ('80000000-0000-0000-0000-000000000021','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000021','offset_mm',35,NULL),
  ('80000000-0000-0000-0000-000000000022','width_in',8.5,NULL),
  ('80000000-0000-0000-0000-000000000022','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000022','offset_mm',35,NULL),
  ('80000000-0000-0000-0000-000000000023','diameter_in',19,NULL),
  ('80000000-0000-0000-0000-000000000023','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000023','offset_mm',35,NULL),
  ('80000000-0000-0000-0000-000000000024','diameter_in',19,NULL),
  ('80000000-0000-0000-0000-000000000024','width_in',8.5,NULL),
  ('80000000-0000-0000-0000-000000000024','offset_mm',35,NULL),
  ('80000000-0000-0000-0000-000000000025','diameter_in',19,NULL),
  ('80000000-0000-0000-0000-000000000025','width_in',8.5,NULL),
  ('80000000-0000-0000-0000-000000000025','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000026','diameter_in',19,NULL),
  ('80000000-0000-0000-0000-000000000026','width_in',8.5,NULL),
  ('80000000-0000-0000-0000-000000000026','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000026','offset_mm',35,NULL),
  ('80000000-0000-0000-0000-000000000027','diameter_in',19,NULL),
  ('80000000-0000-0000-0000-000000000027','width_in',8.5,NULL),
  ('80000000-0000-0000-0000-000000000027','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000027','offset_mm',35,NULL)
) AS x(pid, code, num, txt)
JOIN specification_definitions sd ON sd.scope = 'product' AND sd.code = x.code;

-- W1-W5 are verified for this generation; W6 is verified for a different one; W7 has none.
-- 0010 requires a verified row to name who verified it and when (ck_compat_verified_fields),
-- and 0028 requires a row above unverified to name its source, its page and the day it was read.
INSERT INTO compatibility_records (product_id,generation_id,source_id,source_url,source_fetched_at) VALUES
 ('80000000-0000-0000-0000-000000000021','30000000-0000-0000-0000-000000000004','40000000-0000-0000-0000-0000000000aa','https://example.test/constraint-fixture#page=21','2026-12-16'),
 ('80000000-0000-0000-0000-000000000022','30000000-0000-0000-0000-000000000004','40000000-0000-0000-0000-0000000000aa','https://example.test/constraint-fixture#page=22','2026-12-16'),
 ('80000000-0000-0000-0000-000000000023','30000000-0000-0000-0000-000000000004','40000000-0000-0000-0000-0000000000aa','https://example.test/constraint-fixture#page=23','2026-12-16'),
 ('80000000-0000-0000-0000-000000000024','30000000-0000-0000-0000-000000000004','40000000-0000-0000-0000-0000000000aa','https://example.test/constraint-fixture#page=24','2026-12-16'),
 ('80000000-0000-0000-0000-000000000025','30000000-0000-0000-0000-000000000004','40000000-0000-0000-0000-0000000000aa','https://example.test/constraint-fixture#page=25','2026-12-16'),
 ('80000000-0000-0000-0000-000000000026','80000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-0000000000aa','https://example.test/constraint-fixture#page=26','2026-12-16');
SELECT fn_approve_verified('compatibility_records', id, 90,
 '00000000-0000-0000-0000-000000000001','constraint-test fixture') FROM compatibility_records;

-- 0028: a fitment above `unverified` names its source, the page it was read from and the
-- day it was read. Both rows below are otherwise valid — one scope, a product that exists —
-- so the only rule that can refuse them is ck_compat_provenance, and the needle proves it.
SELECT expect_reject_msg('0028: a fitment above unverified with no source is refused',
 $$INSERT INTO compatibility_records (product_id,generation_id,verification_status)
   VALUES ('80000000-0000-0000-0000-000000000026','30000000-0000-0000-0000-000000000004','in_review')$$,
 'ck_compat_provenance');
SELECT expect_reject_msg('0028: a fitment above unverified with a source but no page is refused',
 $$INSERT INTO compatibility_records (product_id,generation_id,verification_status,source_id)
   VALUES ('40000000-0000-0000-0000-000000000003','80000000-0000-0000-0000-000000000001','in_review','40000000-0000-0000-0000-0000000000aa')$$,
 'ck_compat_provenance');

-- A product-backed option is a 'part' option that also names the product: the CHECK on
-- customization_options has no product option_type, and it does not forbid product_id.
INSERT INTO customization_options (id,category_id,code,name,option_type,asset_3d_id,product_id) VALUES
 ('80000000-0000-0000-0000-000000000031','60000000-0000-0000-0000-000000000004','w-1','W1','part','60000000-0000-0000-0000-000000000002','80000000-0000-0000-0000-000000000021'),
 ('80000000-0000-0000-0000-000000000032','60000000-0000-0000-0000-000000000004','w-2','W2','part','60000000-0000-0000-0000-000000000002','80000000-0000-0000-0000-000000000022'),
 ('80000000-0000-0000-0000-000000000033','60000000-0000-0000-0000-000000000004','w-3','W3','part','60000000-0000-0000-0000-000000000002','80000000-0000-0000-0000-000000000023'),
 ('80000000-0000-0000-0000-000000000034','60000000-0000-0000-0000-000000000004','w-4','W4','part','60000000-0000-0000-0000-000000000002','80000000-0000-0000-0000-000000000024'),
 ('80000000-0000-0000-0000-000000000035','60000000-0000-0000-0000-000000000004','w-5','W5','part','60000000-0000-0000-0000-000000000002','80000000-0000-0000-0000-000000000025'),
 ('80000000-0000-0000-0000-000000000036','60000000-0000-0000-0000-000000000004','w-6','W6','part','60000000-0000-0000-0000-000000000002','80000000-0000-0000-0000-000000000026'),
 ('80000000-0000-0000-0000-000000000037','60000000-0000-0000-0000-000000000004','w-7','W7','part','60000000-0000-0000-0000-000000000002','80000000-0000-0000-0000-000000000027');

SELECT expect_accept('standard 4: a wheel with four usable specs and a verified record for this generation',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000031')$$);
SELECT expect_reject_msg('standard 4: a wheel with no diameter_in is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000032')$$,
 'diameter_in');
SELECT expect_reject_msg('standard 4: a wheel with no width_in is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000033')$$,
 'width_in');
SELECT expect_reject_msg('standard 4: a wheel with no bolt_pattern is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000034')$$,
 'bolt_pattern');
SELECT expect_reject_msg('standard 4: a wheel with no offset_mm is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000035')$$,
 'offset_mm');
SELECT expect_reject_msg('standard 4: a verified record for another generation does not count',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000036')$$,
 'do not cover vehicle generation');
SELECT expect_reject_msg('standard 4: a product with no compatibility record at all is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000037')$$,
 'has no verified compatibility record at all');

-- Standard 4, range and format bounds: a value that is present but unusable is not a
-- fitment. Each product below is complete except for the one value under test, and each
-- has a verified compatibility record for this generation, so the only thing that can
-- reject it is the bound or the shape of that value.
INSERT INTO products (id,product_brand_id,category_id,sku,name,slug,source_id) VALUES
 ('80000000-0000-0000-0000-000000000041','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B1','Wheel diameter zero','wheel-diameter-zero','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000042','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B2','Wheel diameter too large','wheel-diameter-large','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000043','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B3','Wheel width zero','wheel-width-zero','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000044','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B4','Wheel width too large','wheel-width-large','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000045','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B5','Wheel malformed PCD','wheel-pcd-malformed','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000046','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B6','Wheel offset too small','wheel-offset-small','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000047','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B7','Wheel offset too large','wheel-offset-large','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000048','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B8','Wheel diameter negative','wheel-diameter-negative','40000000-0000-0000-0000-0000000000aa'),
 ('80000000-0000-0000-0000-000000000049','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B9','Wheel width negative','wheel-width-negative','40000000-0000-0000-0000-0000000000aa');

INSERT INTO product_specifications (product_id,definition_id,value_number,value_text)
SELECT x.pid, sd.id, x.num, x.txt
FROM (VALUES
  ('80000000-0000-0000-0000-000000000041'::uuid,'diameter_in',0::numeric,NULL::text),
  ('80000000-0000-0000-0000-000000000041','width_in',8.5,NULL),
  ('80000000-0000-0000-0000-000000000041','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000041','offset_mm',35,NULL),
  ('80000000-0000-0000-0000-000000000042','diameter_in',31,NULL),
  ('80000000-0000-0000-0000-000000000042','width_in',8.5,NULL),
  ('80000000-0000-0000-0000-000000000042','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000042','offset_mm',35,NULL),
  ('80000000-0000-0000-0000-000000000043','diameter_in',19,NULL),
  ('80000000-0000-0000-0000-000000000043','width_in',0,NULL),
  ('80000000-0000-0000-0000-000000000043','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000043','offset_mm',35,NULL),
  ('80000000-0000-0000-0000-000000000044','diameter_in',19,NULL),
  ('80000000-0000-0000-0000-000000000044','width_in',21,NULL),
  ('80000000-0000-0000-0000-000000000044','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000044','offset_mm',35,NULL),
  ('80000000-0000-0000-0000-000000000045','diameter_in',19,NULL),
  ('80000000-0000-0000-0000-000000000045','width_in',8.5,NULL),
  ('80000000-0000-0000-0000-000000000045','bolt_pattern',NULL,'5-120'),
  ('80000000-0000-0000-0000-000000000045','offset_mm',35,NULL),
  ('80000000-0000-0000-0000-000000000046','diameter_in',19,NULL),
  ('80000000-0000-0000-0000-000000000046','width_in',8.5,NULL),
  ('80000000-0000-0000-0000-000000000046','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000046','offset_mm',-61,NULL),
  ('80000000-0000-0000-0000-000000000047','diameter_in',19,NULL),
  ('80000000-0000-0000-0000-000000000047','width_in',8.5,NULL),
  ('80000000-0000-0000-0000-000000000047','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000047','offset_mm',81,NULL),
  ('80000000-0000-0000-0000-000000000048','diameter_in',-1,NULL),
  ('80000000-0000-0000-0000-000000000048','width_in',8.5,NULL),
  ('80000000-0000-0000-0000-000000000048','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000048','offset_mm',35,NULL),
  ('80000000-0000-0000-0000-000000000049','diameter_in',19,NULL),
  ('80000000-0000-0000-0000-000000000049','width_in',-1,NULL),
  ('80000000-0000-0000-0000-000000000049','bolt_pattern',NULL,'5x120'),
  ('80000000-0000-0000-0000-000000000049','offset_mm',35,NULL)
) AS x(pid, code, num, txt)
JOIN specification_definitions sd ON sd.scope = 'product' AND sd.code = x.code;

INSERT INTO compatibility_records (product_id,generation_id,source_id,source_url,source_fetched_at)
SELECT x.pid, '30000000-0000-0000-0000-000000000004'::uuid,
       '40000000-0000-0000-0000-0000000000aa'::uuid,
       'https://example.test/constraint-fixture#page=2', '2026-12-16'::date
FROM (VALUES ('80000000-0000-0000-0000-000000000041'::uuid),
             ('80000000-0000-0000-0000-000000000042'::uuid),
             ('80000000-0000-0000-0000-000000000043'::uuid),
             ('80000000-0000-0000-0000-000000000044'::uuid),
             ('80000000-0000-0000-0000-000000000045'::uuid),
             ('80000000-0000-0000-0000-000000000046'::uuid),
             ('80000000-0000-0000-0000-000000000047'::uuid),
             ('80000000-0000-0000-0000-000000000048'::uuid),
             ('80000000-0000-0000-0000-000000000049'::uuid)) AS x(pid);
SELECT fn_approve_verified('compatibility_records', id, 90,
 '00000000-0000-0000-0000-000000000001','constraint-test fixture')
FROM compatibility_records WHERE verification_status = 'unverified'
  AND generation_id = '30000000-0000-0000-0000-000000000004';

INSERT INTO customization_options (id,category_id,code,name,option_type,asset_3d_id,product_id)
SELECT x.oid, '60000000-0000-0000-0000-000000000004'::uuid, x.code, x.name, 'part',
       '60000000-0000-0000-0000-000000000002'::uuid, x.pid
FROM (VALUES
  ('80000000-0000-0000-0000-000000000051'::uuid,'b-1','B1','80000000-0000-0000-0000-000000000041'::uuid),
  ('80000000-0000-0000-0000-000000000052'::uuid,'b-2','B2','80000000-0000-0000-0000-000000000042'::uuid),
  ('80000000-0000-0000-0000-000000000053'::uuid,'b-3','B3','80000000-0000-0000-0000-000000000043'::uuid),
  ('80000000-0000-0000-0000-000000000054'::uuid,'b-4','B4','80000000-0000-0000-0000-000000000044'::uuid),
  ('80000000-0000-0000-0000-000000000055'::uuid,'b-5','B5','80000000-0000-0000-0000-000000000045'::uuid),
  ('80000000-0000-0000-0000-000000000056'::uuid,'b-6','B6','80000000-0000-0000-0000-000000000046'::uuid),
  ('80000000-0000-0000-0000-000000000057'::uuid,'b-7','B7','80000000-0000-0000-0000-000000000047'::uuid),
  ('80000000-0000-0000-0000-000000000058'::uuid,'b-8','B8','80000000-0000-0000-0000-000000000048'::uuid),
  ('80000000-0000-0000-0000-000000000059'::uuid,'b-9','B9','80000000-0000-0000-0000-000000000049'::uuid)) AS x(oid, code, name, pid);

SELECT expect_reject_msg('standard 4: a wheel with diameter_in of 0 is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000051')$$,
 'diameter_in');
SELECT expect_reject_msg('standard 4: a wheel with diameter_in above 30 is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000052')$$,
 'diameter_in');
SELECT expect_reject_msg('standard 4: a wheel with width_in of 0 is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000053')$$,
 'width_in');
SELECT expect_reject_msg('standard 4: a wheel with width_in above 20 is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000054')$$,
 'width_in');
SELECT expect_reject_msg('standard 4: a wheel with a malformed bolt pattern (5-120) is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000055')$$,
 'bolt_pattern');
SELECT expect_reject_msg('standard 4: a wheel with offset_mm below -60 is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000056')$$,
 'offset_mm');
SELECT expect_reject_msg('standard 4: a wheel with offset_mm above 80 is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000057')$$,
 'offset_mm');

SELECT expect_reject_msg('standard 4: a wheel with a negative diameter_in (-1) is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000058')$$,
 'diameter_in');
SELECT expect_reject_msg('standard 4: a wheel with a negative width_in (-1) is refused',
 $$INSERT INTO vehicle_slot_options (slot_id,option_id) VALUES ('80000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000059')$$,
 'width_in');

-- Standard 4, consistency in the other direction (migration 0005): once a product is
-- offered, the record that justified the fitment cannot be revoked or deleted underneath it.
-- Product 21 (W1) is offered by the accept case above, so it is the blocked one; product 22
-- was never offered, so revoking its record is allowed.
SELECT expect_reject_msg('standard 4: revoking the record behind an offered fitment is refused',
 $$UPDATE compatibility_records SET verification_status='unverified'
   WHERE product_id='80000000-0000-0000-0000-000000000021' AND generation_id='30000000-0000-0000-0000-000000000004'$$,
 'cannot be revoked or deleted while');
SELECT expect_accept('standard 4: revoking a record for a product that is not offered is allowed',
 $$UPDATE compatibility_records SET verification_status='unverified'
   WHERE product_id='80000000-0000-0000-0000-000000000022' AND generation_id='30000000-0000-0000-0000-000000000004'$$);

-- ---------- migration 0013: currencies and exchange_rates ----------
-- The five currencies and ten rates the migration seeds are the valid baseline: every
-- statement below is an insert or an update that the schema has to refuse, plus three
-- it has to allow so that a refusal cannot be a blanket refusal.
SELECT expect_accept('0013: a currency with a three-letter uppercase code is accepted',
 $$INSERT INTO currencies (code, name_en, name_ar, symbol) VALUES ('JOD','Jordanian Dinar','دينار أردني','د.أ')$$);
SELECT expect_reject_msg('0013: a lowercase currency code is refused',
 $$INSERT INTO currencies (code, name_en, name_ar, symbol) VALUES ('jod','Jordanian Dinar','دينار أردني','د.أ')$$,
 'currencies_code_check');
SELECT expect_reject_msg('0013: a currency code that is not three uppercase letters is refused',
 $$INSERT INTO currencies (code, name_en, name_ar, symbol) VALUES ('J0D','Jordanian Dinar','دينار أردني','د.أ')$$,
 'currencies_code_check');
SELECT expect_reject_msg('0013: decimal_places above 4 is refused',
 $$INSERT INTO currencies (code, name_en, name_ar, symbol, decimal_places) VALUES ('JOS','Jordanian Dinar','دينار أردني','د.أ',5)$$,
 'currencies_decimal_places_check');
SELECT expect_reject_msg('0013: a currency with no English name is refused',
 $$INSERT INTO currencies (code, name_en, name_ar, symbol) VALUES ('JOT',NULL,'دينار أردني','د.أ')$$,
 'name_en');

SELECT expect_reject_msg('0013: a rate of zero is refused',
 $$INSERT INTO exchange_rates (base_code, quote_code, rate) VALUES ('EGP','SAR',0)$$,
 'exchange_rates_rate_check');
SELECT expect_reject_msg('0013: a negative rate is refused',
 $$INSERT INTO exchange_rates (base_code, quote_code, rate) VALUES ('EGP','SAR',-1)$$,
 'exchange_rates_rate_check');
SELECT expect_reject_msg('0013: a rate quoting a currency the table does not hold is refused',
 $$INSERT INTO exchange_rates (base_code, quote_code, rate) VALUES ('EGP','GBP',0.02)$$,
 'exchange_rates_quote_code_fkey');
SELECT expect_reject_msg('0013: a rate from a currency to itself is refused',
 $$INSERT INTO exchange_rates (base_code, quote_code, rate) VALUES ('EGP','EGP',1)$$,
 'exchange_rates_pair_differs');
SELECT expect_reject_msg('0013: the same quote recorded twice at one instant is refused',
 $$INSERT INTO exchange_rates (base_code, quote_code, rate, fetched_at) VALUES ('EGP','SAR',0.07,'2026-12-14T00:02:31Z')$$,
 'exchange_rates_base_code_quote_code_fetched_at_key');
SELECT expect_accept('0013: a newer quote for a pair already quoted is accepted',
 $$INSERT INTO exchange_rates (base_code, quote_code, rate, source) VALUES ('EGP','SAR',0.0699,'constraint-test')$$);

-- The price column becomes a foreign key, so a price has to name a currency the table
-- holds. The row is given a complete price first: 0006's completeness check refuses half
-- a price on its own, and the point of this pair is the foreign key, not that check.
SELECT expect_reject_msg('0013: a configuration priced in a currency the table does not hold is refused',
 $$UPDATE vehicle_configurations
   SET price_type='list_price', price_amount=1000, price_currency='GBP'
   WHERE id='30000000-0000-0000-0000-00000000000c'$$,
 'fk_vc_currency');
SELECT expect_accept('0013: a configuration priced in a currency the table holds is accepted',
 $$UPDATE vehicle_configurations
   SET price_type='list_price', price_amount=1000, price_currency='EGP'
   WHERE id='30000000-0000-0000-0000-00000000000c'$$);
-- ---------------------------------------------------------------------------
-- 0014 - contact_messages and user_accounts (M2 WP15).
--
-- The rules under test are the ones that decide whether a message gets lost and
-- whether two people can end up sharing one account identity. Every reject case
-- names the constraint it expects, so a reject for the wrong reason fails.
-- ---------------------------------------------------------------------------

-- A message with no subject is a complete message: the form asks for a subject
-- but does not require one.
SELECT expect_accept('0014: a contact message with name, email and body is accepted',
 $$INSERT INTO contact_messages (name, email, body) VALUES ('Ahmed Ashraf','ahmed@example.test','The 2021 Toyota Corolla page shows no price.')$$);

SELECT expect_reject_msg('0014: a contact message with a blank name is refused',
 $$INSERT INTO contact_messages (name, email, body) VALUES ('   ','ahmed@example.test','body text')$$,
 'contact_messages_name_not_blank');

SELECT expect_reject_msg('0014: a contact message with an upper-case email is refused',
 $$INSERT INTO contact_messages (name, email, body) VALUES ('Ahmed','Ahmed@Example.test','body text')$$,
 'contact_messages_email_lower');

SELECT expect_reject_msg('0014: a contact message with an address that is not an email is refused',
 $$INSERT INTO contact_messages (name, email, body) VALUES ('Ahmed','ahmed.example.test','body text')$$,
 'contact_messages_email_shape');

SELECT expect_reject_msg('0014: a contact message with a whitespace-only body is refused',
 $$INSERT INTO contact_messages (name, email, body) VALUES ('Ahmed','ahmed@example.test','   ')$$,
 'contact_messages_body_not_blank');

SELECT expect_reject_msg('0014: a contact message with an unknown status is refused',
 $$INSERT INTO contact_messages (name, email, body, status) VALUES ('Ahmed','ahmed@example.test','body text','done')$$,
 'contact_messages_status_known');

SELECT expect_reject_msg('0014: a contact message marked handled with no handler is refused',
 $$INSERT INTO contact_messages (name, email, body, handled_at) VALUES ('Ahmed','ahmed@example.test','body text', now())$$,
 'contact_messages_handled_pair');

SELECT expect_reject_msg('0014: a contact message naming a handler with no time is refused',
 $$INSERT INTO contact_messages (name, email, body, handled_by) VALUES ('Ahmed','ahmed@example.test','body text','00000000-0000-0000-0000-000000000001')$$,
 'contact_messages_handled_pair');

SELECT expect_reject_msg('0014: a closed contact message with no handler is refused',
 $$INSERT INTO contact_messages (name, email, body, status) VALUES ('Ahmed','ahmed@example.test','body text','closed')$$,
 'contact_messages_closed_is_handled');

SELECT expect_reject_msg('0014: a contact message handled by an account that does not exist is refused',
 $$INSERT INTO contact_messages (name, email, body, status, handled_at, handled_by) VALUES ('Ahmed','ahmed@example.test','body text','closed', now(), '00000000-0000-0000-0000-0000000000ff')$$,
 'contact_messages_handled_by_fkey');

SELECT expect_accept('0014: a closed contact message with a time and a real handler is accepted',
 $$INSERT INTO contact_messages (name, email, body, status, handled_at, handled_by) VALUES ('Mona','mona@example.test','Please correct the torque figure.','closed', now(), '00000000-0000-0000-0000-000000000001')$$);

-- Only "closed" requires a handler: a message someone has started on but not
-- finished is a real state, and the rule must not forbid it.
SELECT expect_accept('0014: a contact message in progress with no handler is accepted',
 $$INSERT INTO contact_messages (name, email, body, status) VALUES ('Sara','sara@example.test','Is there an Arabic PDF of the catalogue?','in_progress')$$);

-- user_accounts: the identity pair.
SELECT expect_accept('0014: an account with an email address only is accepted',
 $$INSERT INTO user_accounts (email) VALUES ('account-email@example.test')$$);

SELECT expect_accept('0014: an account with a phone number only is accepted',
 $$INSERT INTO user_accounts (phone) VALUES ('+201117968700')$$);

SELECT expect_accept('0014: an account with both an email address and a phone number is accepted',
 $$INSERT INTO user_accounts (email, phone) VALUES ('account-both@example.test','+201117968701')$$);

SELECT expect_reject_msg('0014: an account with neither an email address nor a phone number is refused',
 $$INSERT INTO user_accounts (status) VALUES ('active')$$,
 'user_accounts_identity_present');

SELECT expect_reject_msg('0014: a phone number without the leading plus is refused',
 $$INSERT INTO user_accounts (phone) VALUES ('201117968702')$$,
 'user_accounts_phone_e164');

SELECT expect_reject_msg('0014: a phone number with letters in it is refused',
 $$INSERT INTO user_accounts (phone) VALUES ('+20111796o702')$$,
 'user_accounts_phone_e164');

SELECT expect_reject_msg('0014: an account with an upper-case email address is refused',
 $$INSERT INTO user_accounts (email) VALUES ('Account@Example.test')$$,
 'user_accounts_email_lower');

SELECT expect_reject_msg('0014: an account with an address that is not an email is refused',
 $$INSERT INTO user_accounts (email) VALUES ('account.example.test')$$,
 'user_accounts_email_shape');

SELECT expect_reject_msg('0014: a second account with the same email address is refused',
 $$INSERT INTO user_accounts (email) VALUES ('account-email@example.test')$$,
 'ux_user_accounts_email');

SELECT expect_reject_msg('0014: a second account with the same phone number is refused',
 $$INSERT INTO user_accounts (phone) VALUES ('+201117968700')$$,
 'ux_user_accounts_phone');

-- status reuses the account_status enum users.status uses, so a value invented
-- for this table alone cannot enter.
SELECT expect_reject_msg('0014: an account status outside account_status is refused',
 $$INSERT INTO user_accounts (email, status) VALUES ('account-status@example.test','verified')$$,
 'account_status');

-- ---------------------------------------------------------------------------
-- 0015 - companies and company_outreach (M2 WP17).
--
-- The rules under test are the ones that decide whether a company row can be read
-- as a claim, and whether a planned follow-up can be mistaken for a message that
-- went. Every reject case names the constraint it expects.
-- ---------------------------------------------------------------------------

SELECT expect_accept('0015: a company with a slug, both names, a country, an https site and a note is accepted',
 $$INSERT INTO companies (id, name_en, name_ar, country, website, notes)
   VALUES ('bmw','BMW','بي إم دبليو','Germany','https://www.bmw.com','Permission request sent 2026-12-08; no reply recorded.')$$);

SELECT expect_reject_msg('0015: a company id that is not a catalogue slug is refused',
 $$INSERT INTO companies (id, name_en, name_ar, country, website, notes)
   VALUES ('BMW Group','BMW','بي إم دبليو','Germany','https://www.bmw.com','note')$$,
 'companies_id_slug');

SELECT expect_reject_msg('0015: a company with a blank English name is refused',
 $$INSERT INTO companies (id, name_en, name_ar, country, website, notes)
   VALUES ('blank-name','   ','اسم','Germany','https://example.test','note')$$,
 'companies_name_en_not_blank');

SELECT expect_reject_msg('0015: a company with an http website is refused',
 $$INSERT INTO companies (id, name_en, name_ar, country, website, notes)
   VALUES ('plain-http','Plain','عادي','Germany','http://example.test','note')$$,
 'companies_website_https');

SELECT expect_reject_msg('0015: a right outside the five states is refused',
 $$INSERT INTO companies (id, name_en, name_ar, country, website, data_rights, notes)
   VALUES ('bad-right','Bad','سيئ','Germany','https://example.test','granted','note')$$,
 'companies_data_rights_known');

SELECT expect_reject_msg('0015: an outreach status outside the five states is refused',
 $$INSERT INTO companies (id, name_en, name_ar, country, website, outreach_status, notes)
   VALUES ('bad-outreach','Bad','سيئ','Germany','https://example.test','answered','note')$$,
 'companies_outreach_status_known');

SELECT expect_reject_msg('0015: a company with an empty note is refused',
 $$INSERT INTO companies (id, name_en, name_ar, country, website, notes)
   VALUES ('no-note','No note','بلا ملاحظة','Germany','https://example.test','   ')$$,
 'companies_notes_not_blank');

-- A second company, inserted directly: the follow-up cases below need a company with
-- no follow-up yet, and a reject case must fail on the rule it names, not on a
-- foreign key.
INSERT INTO companies (id, name_en, name_ar, country, website, notes)
VALUES ('audi','Audi','أودي','Germany','https://www.audi.com','Permission request sent 2026-12-08; no reply recorded.');

-- A touch that went: the day, the direction, the channel and the addressee.
SELECT expect_accept('0015: an outbound email touch with an addressee is accepted',
 $$INSERT INTO company_outreach (company_id, kind, direction, channel, occurred_on, contact)
   VALUES ('bmw','touch','outbound','email', CURRENT_DATE - 7, '3d-administration@bmw.de')$$);

SELECT expect_reject_msg('0015: a touch with no addressee is refused',
 $$INSERT INTO company_outreach (company_id, kind, direction, channel, occurred_on, contact)
   VALUES ('bmw','touch','outbound','email', CURRENT_DATE - 7, '   ')$$,
 'company_outreach_touch_shape');

SELECT expect_reject_msg('0015: a touch with no direction is refused',
 $$INSERT INTO company_outreach (company_id, kind, channel, occurred_on, contact)
   VALUES ('bmw','touch','email', CURRENT_DATE - 7, 'media@bmw.de')$$,
 'company_outreach_touch_shape');

SELECT expect_reject_msg('0015: a touch dated after the day it was recorded is refused',
 $$INSERT INTO company_outreach (company_id, kind, direction, channel, occurred_on, contact)
   VALUES ('bmw','touch','outbound','email', CURRENT_DATE + 1, 'media@bmw.de')$$,
 'company_outreach_touch_not_after_recording');

SELECT expect_reject_msg('0015: a touch over an unknown channel is refused',
 $$INSERT INTO company_outreach (company_id, kind, direction, channel, occurred_on, contact)
   VALUES ('bmw','touch','outbound','carrier-pigeon', CURRENT_DATE - 7, 'media@bmw.de')$$,
 'company_outreach_channel_known');

SELECT expect_reject_msg('0015: the same message to the same address on the same day is refused',
 $$INSERT INTO company_outreach (company_id, kind, direction, channel, occurred_on, contact)
   VALUES ('bmw','touch','outbound','email', CURRENT_DATE - 7, '3D-Administration@bmw.de')$$,
 'ux_company_outreach_touch');

SELECT expect_reject_msg('0015: a touch for a company that is not in the table is refused',
 $$INSERT INTO company_outreach (company_id, kind, direction, channel, occurred_on, contact)
   VALUES ('not-a-company','touch','outbound','email', CURRENT_DATE - 7, 'media@example.test')$$,
 'company_outreach_company_id_fkey');

-- A follow-up is a date and a reason, and nothing went.
SELECT expect_accept('0015: a follow-up with a due date and a reason is accepted',
 $$INSERT INTO company_outreach (company_id, kind, due_on, reason)
   VALUES ('bmw','follow_up', CURRENT_DATE + 14, 'No reply to the request of 2026-12-08.')$$);

SELECT expect_reject_msg('0015: a follow-up with no reason is refused',
 $$INSERT INTO company_outreach (company_id, kind, due_on, reason)
   VALUES ('audi','follow_up', CURRENT_DATE + 14, '  ')$$,
 'company_outreach_follow_up_shape');

SELECT expect_reject_msg('0015: a follow-up that names an addressee is refused',
 $$INSERT INTO company_outreach (company_id, kind, due_on, contact, reason)
   VALUES ('audi','follow_up', CURRENT_DATE + 14, 'info@audi-mediacenter.com','No reply.')$$,
 'company_outreach_follow_up_shape');

SELECT expect_reject_msg('0015: a follow-up dated in the past is refused',
 $$INSERT INTO company_outreach (company_id, kind, due_on, reason)
   VALUES ('audi','follow_up', CURRENT_DATE - 1, 'No reply.')$$,
 'company_outreach_follow_up_not_past');

SELECT expect_reject_msg('0015: a second follow-up for the same company is refused',
 $$INSERT INTO company_outreach (company_id, kind, due_on, reason)
   VALUES ('bmw','follow_up', CURRENT_DATE + 21, 'Still no reply.')$$,
 'ux_company_outreach_open_follow_up');

-- ---------- 0025: push subscriptions and notification preferences (WP28) ----------
SELECT expect_accept('0025: an https subscription with base64url keys is accepted',
 $$INSERT INTO push_tokens (user_id, endpoint, p256dh, auth)
   VALUES ('00000000-0000-0000-0000-000000000001', 'https://push.example.test/a', repeat('B',87), repeat('c',22))$$);

SELECT expect_reject_msg('0025: an http endpoint is refused',
 $$INSERT INTO push_tokens (user_id, endpoint, p256dh, auth)
   VALUES ('00000000-0000-0000-0000-000000000001', 'http://push.example.test/b', repeat('B',87), repeat('c',22))$$,
 'push_tokens_endpoint_https');

SELECT expect_reject_msg('0025: the same endpoint twice is refused',
 $$INSERT INTO push_tokens (user_id, endpoint, p256dh, auth)
   VALUES ('00000000-0000-0000-0000-000000000002', 'https://push.example.test/a', repeat('D',87), repeat('e',22))$$,
 'ux_push_tokens_endpoint');

SELECT expect_reject_msg('0025: a p256dh that is not base64url is refused',
 $$INSERT INTO push_tokens (user_id, endpoint, p256dh, auth)
   VALUES ('00000000-0000-0000-0000-000000000001', 'https://push.example.test/c', 'not base64url!', repeat('c',22))$$,
 'push_tokens_p256dh_shape');

SELECT expect_reject_msg('0025: an auth that is not base64url is refused',
 $$INSERT INTO push_tokens (user_id, endpoint, p256dh, auth)
   VALUES ('00000000-0000-0000-0000-000000000001', 'https://push.example.test/d', repeat('B',87), 'x')$$,
 'push_tokens_auth_shape');

SELECT expect_reject_msg('0025: a negative failure count is refused',
 $$INSERT INTO push_tokens (user_id, endpoint, p256dh, auth, failure_count)
   VALUES ('00000000-0000-0000-0000-000000000001', 'https://push.example.test/e', repeat('B',87), repeat('c',22), -1)$$,
 'push_tokens_failure_count_non_negative');

SELECT expect_reject_msg('0025: a disabled subscription with no reason is refused',
 $$INSERT INTO push_tokens (user_id, endpoint, p256dh, auth, disabled_at)
   VALUES ('00000000-0000-0000-0000-000000000001', 'https://push.example.test/f', repeat('B',87), repeat('c',22), now())$$,
 'push_tokens_disabled_shape');

SELECT expect_reject_msg('0025: a disabled subscription with no date is refused',
 $$INSERT INTO push_tokens (user_id, endpoint, p256dh, auth, disabled_reason)
   VALUES ('00000000-0000-0000-0000-000000000001', 'https://push.example.test/g', repeat('B',87), repeat('c',22), 'gone')$$,
 'push_tokens_disabled_shape');

SELECT expect_reject_msg('0025: an unknown disabled reason is refused',
 $$INSERT INTO push_tokens (user_id, endpoint, p256dh, auth, disabled_at, disabled_reason)
   VALUES ('00000000-0000-0000-0000-000000000001', 'https://push.example.test/h', repeat('B',87), repeat('c',22), now(), 'bored')$$,
 'push_tokens_disabled_reason_known');

SELECT expect_reject_msg('0025: a subscription for a user that is not in the table is refused',
 $$INSERT INTO push_tokens (user_id, endpoint, p256dh, auth)
   VALUES ('00000000-0000-0000-0000-000000000009', 'https://push.example.test/i', repeat('B',87), repeat('c',22))$$,
 'push_tokens_user_id_fkey');

SELECT expect_accept('0025: a preference row takes the defaults, with product news off',
 $$INSERT INTO notification_preferences (user_id)
   VALUES ('00000000-0000-0000-0000-000000000002')$$);

-- ---------- 0026: provenance columns on manufacturers ----------
-- A level above unverified is a claim about where the row came from, so it has to name a source.
INSERT INTO data_sources (id, name, url)
 VALUES ('40000000-0000-0000-0000-000000000001','Constraint test source','https://example.test/source');
INSERT INTO manufacturers (id, name, slug, source_id)
 VALUES ('30000000-0000-0000-0000-000000000011','SourcedMaker','sourcedmaker',
         '40000000-0000-0000-0000-000000000001');

SELECT expect_reject_msg('0026: a manufacturer above unverified with no source_id is refused',
 $$UPDATE manufacturers SET verification_status = 'in_review'
   WHERE id = '30000000-0000-0000-0000-000000000001'$$,
 'ck_manufacturers_source_required');

SELECT expect_reject_msg('0026: a manufacturer marked verified with no reviewer or date is refused',
 $$UPDATE manufacturers SET verification_status = 'verified'
   WHERE id = '30000000-0000-0000-0000-000000000011'$$,
 'ck_manufacturers_verified_fields');

-- The status trail: one row per change, appended, carrying the level it replaced and the new one.
UPDATE manufacturers SET verification_status = 'in_review'
 WHERE id = '30000000-0000-0000-0000-000000000011';
INSERT INTO test_results
SELECT '0026: a status change on a manufacturer appends one row to verification_audit',
       'one row', count(*) = 1,
       coalesce(string_agg(coalesce(old_status::text, '-') || '->' || new_status::text, ', '),
                'no row')
FROM verification_audit
WHERE table_name = 'manufacturers'
  AND record_id = '30000000-0000-0000-0000-000000000011';

-- 0041: the figures a configuration carries are ranges, and NULL still means "the record states none".
SELECT expect_accept('0041: a configuration states its seats, doors and top speed',
 $$UPDATE vehicle_configurations SET seats = 5, doors = 4, top_speed_kmh = 231
   WHERE id = '30000000-0000-0000-0000-00000000000c'$$);
SELECT expect_reject('0041: a seat count of zero is refused',
 $$UPDATE vehicle_configurations SET seats = 0
   WHERE id = '30000000-0000-0000-0000-00000000000c'$$);
SELECT expect_reject('0041: a door count above six is refused',
 $$UPDATE vehicle_configurations SET doors = 7
   WHERE id = '30000000-0000-0000-0000-00000000000c'$$);
SELECT expect_reject('0041: a top speed of 900 km/h is refused',
 $$UPDATE vehicle_configurations SET top_speed_kmh = 900
   WHERE id = '30000000-0000-0000-0000-00000000000c'$$);

SELECT name, expected, passed, reason FROM test_results ORDER BY passed, name;
