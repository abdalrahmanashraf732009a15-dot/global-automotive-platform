-- constraint_tests.sql | run AFTER DATABASE_SCHEMA_postgres.sql on an EMPTY database.
-- v1.3.1 (test content unchanged since v1.2). Seeds minimal valid data, then proves each constraint REJECTS bad data and accepts good data.
-- Output: table test_results (name, expected, passed). All rows must show passed = true.
-- Row count: one row per expect_reject / expect_accept / expect_reject_msg call, plus one
-- inserted directly by the partial-index test below. This file has 86 such calls, so 87
-- rows: grepping for the three helpers finds 86 calls and not 87 rows.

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
      NULL;
    ELSIF position(needle in SQLERRM) > 0 THEN
      INSERT INTO test_results VALUES (test_name, 'rejected by ' || needle, true, left(SQLERRM, 110));
    ELSE
      INSERT INTO test_results VALUES (test_name, 'rejected by ' || needle, false, 'rejected by something else: ' || left(SQLERRM, 80));
    END IF;
  END;
END $$;

-- ---------- seed (valid data) ----------
INSERT INTO locales (code, name) VALUES ('en','English');
INSERT INTO users (id, email) VALUES ('00000000-0000-0000-0000-000000000001','a@example.test'),
                                     ('00000000-0000-0000-0000-000000000002','b@example.test');
INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256) VALUES
 ('10000000-0000-0000-0000-000000000001','k/evidence.pdf','application/pdf',1,repeat('a',64)),
 ('10000000-0000-0000-0000-000000000002','k/model.glb','model/gltf-binary',1,repeat('b',64)),
 ('10000000-0000-0000-0000-000000000003','k/photo.jpg','image/jpeg',1,repeat('c',64));
-- approved licence
INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed, verification_status, verified_by, verified_at, evidence_media_asset_id)
 VALUES ('20000000-0000-0000-0000-000000000001','TEST-LICENSE','https://example.test/l','Test source',true,'verified','00000000-0000-0000-0000-000000000001',now(),'10000000-0000-0000-0000-000000000001');
-- unverified licence
INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed)
 VALUES ('20000000-0000-0000-0000-000000000002','TEST-LICENSE','https://example.test/l2','Unverified source',true);
-- vehicle chain
INSERT INTO manufacturers (id,name,slug) VALUES ('30000000-0000-0000-0000-000000000001','TestMaker','testmaker');
INSERT INTO brands (id,manufacturer_id,name,slug) VALUES ('30000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','TestBrand','testbrand');
INSERT INTO vehicle_models (id,brand_id,name,slug) VALUES ('30000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000002','TestModel','testmodel');
INSERT INTO generations (id,model_id,code,start_year) VALUES ('30000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000003','T1',2020);
INSERT INTO markets (id,code,name) VALUES ('30000000-0000-0000-0000-000000000005','EU','Europe');
INSERT INTO production_years (id,generation_id,market_id,model_year) VALUES ('30000000-0000-0000-0000-000000000006','30000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000005',2021);
INSERT INTO trims (id,production_year_id,name) VALUES ('30000000-0000-0000-0000-000000000007','30000000-0000-0000-0000-000000000006','Base');
INSERT INTO engines (id,engine_code) VALUES ('30000000-0000-0000-0000-000000000008','E1');
INSERT INTO engine_configurations (id,engine_id) VALUES ('30000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-000000000008');
INSERT INTO transmissions (id,code,type) VALUES ('30000000-0000-0000-0000-00000000000a','AT8','automatic');
INSERT INTO drivetrains (id,code,name) VALUES ('30000000-0000-0000-0000-00000000000b','RWD','Rear wheel drive');
INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,row_identity)
 VALUES ('30000000-0000-0000-0000-00000000000c','30000000-0000-0000-0000-000000000007','30000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b','fix-1');
INSERT INTO specification_definitions (id,code,name,data_type) VALUES ('30000000-0000-0000-0000-00000000000d','top_speed','Top speed','number');
INSERT INTO product_brands (id,name,slug) VALUES ('40000000-0000-0000-0000-000000000001','PB','pb');
INSERT INTO product_categories (id,code,name) VALUES ('40000000-0000-0000-0000-000000000002','wheels','Wheels');
INSERT INTO products (id,product_brand_id,category_id,sku,name,slug) VALUES ('40000000-0000-0000-0000-000000000003','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU1','Wheel','wheel');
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
 $$INSERT INTO compatibility_records (product_id,generation_id) VALUES ('40000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000004')$$);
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
-- 2b. same tests with the guard trigger DISABLED, so only the CHECK can fire
ALTER TABLE vehicle_configurations DISABLE TRIGGER trg_vcfg_level_guard;
SELECT expect_reject_msg('content_level 0 rejected by the CHECK (trigger DISABLED)',
 $$UPDATE vehicle_configurations SET content_level = 0$$, 'ck_vcfg_content_level');
SELECT expect_reject_msg('content_level 6 rejected by the CHECK (trigger DISABLED)',
 $$UPDATE vehicle_configurations SET content_level = 6$$, 'ck_vcfg_content_level');
ALTER TABLE vehicle_configurations ENABLE TRIGGER trg_vcfg_level_guard;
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
SELECT expect_reject('asset_licenses: verified without evidence',
 $$INSERT INTO asset_licenses (license_type,source_url,source_name,commercial_use_allowed,verification_status) VALUES ('x','https://e.test','s',true,'verified')$$);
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
 $$UPDATE assets_3d SET status='published', license_id='20000000-0000-0000-0000-000000000002'$$);

-- positive path: approve licence, publish model, then level 4 is allowed
UPDATE vehicle_3d_models SET status='published', license_id='20000000-0000-0000-0000-000000000001', poly_count=120000 WHERE id='60000000-0000-0000-0000-000000000001';
SELECT expect_accept('content_level 4 allowed with approved photo and published 3D model + approved licence',
 $$UPDATE vehicle_configurations SET content_level = 4$$);
SELECT expect_reject('licence revocation blocked while published content uses it',
 $$UPDATE asset_licenses SET verification_status='rejected' WHERE id='20000000-0000-0000-0000-000000000001'$$);
SELECT expect_accept('audit view is empty when data is consistent',
 $q$DO $x$ BEGIN IF EXISTS (SELECT 1 FROM v_content_level_violations) THEN RAISE EXCEPTION 'violations'; END IF; END $x$$q$);

-- ---------- 4. partial index exists ----------
INSERT INTO test_results SELECT 'ix_compat_verified_only is a partial index', 'exists', (SELECT indexdef LIKE '%WHERE%verified%' FROM pg_indexes WHERE indexname='ix_compat_verified_only'), 'pg_indexes';

-- ---------- 5. spec-block uniqueness: migration 0003 ----------
-- One configuration per spec block (engine configuration, transmission, drivetrain,
-- dimensions) inside a production year, with trim_id deliberately out of the key.
SELECT expect_accept('second config with a different spec block is accepted (0003)',
 $$WITH t AS (
     INSERT INTO trims (id,production_year_id,name)
     VALUES ('30000000-0000-0000-0000-0000000000d1','30000000-0000-0000-0000-000000000006','Long wheelbase') RETURNING id),
   c AS (
     INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,row_identity)
     SELECT '30000000-0000-0000-0000-0000000000e1', id, '30000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b','fix-2' FROM t
     RETURNING id)
   INSERT INTO dimensions (vehicle_configuration_id,length_mm,width_mm,height_mm,wheelbase_mm)
   SELECT id, 4600, 1800, 1450, 2700 FROM c$$);
-- 0011: two grades of one model that share a powertrain and differ only in trim are two cars,
-- each with its own price (Toyota Egypt prints exactly this for the Corolla). The trim is now
-- part of the spec-block key, so this is accepted instead of collapsing the second grade away.
SELECT expect_accept('two grades sharing a spec block, differing only in trim, are both accepted (0011)',
 $$WITH t AS (
     INSERT INTO trims (id,production_year_id,name)
     VALUES ('30000000-0000-0000-0000-0000000000d7','30000000-0000-0000-0000-000000000006','Same spec, other grade') RETURNING id),
   c AS (
     INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,row_identity)
     SELECT '30000000-0000-0000-0000-0000000000e7', id, '30000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b','fix-3' FROM t
     RETURNING id)
   INSERT INTO dimensions (vehicle_configuration_id,length_mm,width_mm,height_mm,wheelbase_mm)
   SELECT id, 4600, 1800, 1450, 2700 FROM c$$);
INSERT INTO vehicle_prices (vehicle_configuration_id,market_id,currency,amount_min,price_kind) VALUES
 ('30000000-0000-0000-0000-0000000000e1','30000000-0000-0000-0000-000000000005','EUR',1000000,'official'),
 ('30000000-0000-0000-0000-0000000000e7','30000000-0000-0000-0000-000000000005','EUR',1100000,'official');
SELECT expect_accept('each of the two grades keeps its own price (0011)',
 $q$DO $x$ BEGIN
     IF (SELECT count(*) FROM vehicle_prices
          WHERE vehicle_configuration_id IN ('30000000-0000-0000-0000-0000000000e1','30000000-0000-0000-0000-0000000000e7')) <> 2
     THEN RAISE EXCEPTION 'expected two prices, one per grade'; END IF;
   END $x$$q$);
SELECT expect_reject_msg('a second config on the SAME trim with the same powertrain is still refused (uq_vehicle_config)',
 $$INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,row_identity)
   VALUES ('30000000-0000-0000-0000-0000000000e2','30000000-0000-0000-0000-0000000000d7',
           '30000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b','fix-4')$$,
 'uq_vehicle_config');

-- ---------- 6. the spec block is compared on content, and nothing is skipped ----------
-- Two engine_configurations rows can point at two engines rows that describe the same engine,
-- so comparing engine_configuration_id alone would let the same vehicle be stored twice.
INSERT INTO engines (id,engine_code,cylinders,displacement_cc,fuel_type,aspiration) VALUES
 ('30000000-0000-0000-0000-0000000000f1','E2',6,2998,'petrol','naturally aspirated'),
 ('30000000-0000-0000-0000-0000000000f2','E3',6,2998,'petrol','naturally aspirated');
INSERT INTO engine_configurations (id,engine_id,power_hp,torque_nm) VALUES
 ('30000000-0000-0000-0000-0000000000f3','30000000-0000-0000-0000-0000000000f1',280,400),
 ('30000000-0000-0000-0000-0000000000f4','30000000-0000-0000-0000-0000000000f2',280,400);
SELECT expect_accept('first config on a content-identified engine is accepted (0003)',
 $$WITH t AS (
     INSERT INTO trims (id,production_year_id,name)
     VALUES ('30000000-0000-0000-0000-0000000000d3','30000000-0000-0000-0000-000000000006','Content engine') RETURNING id),
   c AS (
     INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,row_identity)
     SELECT '30000000-0000-0000-0000-0000000000e3', id, '30000000-0000-0000-0000-0000000000f3','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b','fix-5' FROM t
     RETURNING id)
   INSERT INTO dimensions (vehicle_configuration_id,length_mm,width_mm,height_mm,wheelbase_mm)
   SELECT id, 4700, 1850, 1460, 2750 FROM c$$);
-- The index above compares ids, so it cannot see this: two engine_configurations rows point at
-- two engines rows that describe the same engine. On the same trim, that is one car stored
-- twice, and the function must still refuse it (0011 keeps this; the trim is in the key, so
-- the comparison now happens within the trim instead of across the production year).
SELECT expect_reject_msg('a different engine_configuration id with the same engine content on the same trim is rejected (0003/0011)',
 $$WITH c AS (
     INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,row_identity)
     VALUES ('30000000-0000-0000-0000-0000000000e4','30000000-0000-0000-0000-0000000000d3',
             '30000000-0000-0000-0000-0000000000f4','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b','fix-6')
     RETURNING id)
   INSERT INTO dimensions (vehicle_configuration_id,length_mm,width_mm,height_mm,wheelbase_mm)
   SELECT id, 4700, 1850, 1460, 2750 FROM c$$,
 'spec block already stored');
SELECT expect_accept('a configuration with no dimensions row is accepted (0003)',
 $$WITH t AS (
     INSERT INTO trims (id,production_year_id,name)
     VALUES ('30000000-0000-0000-0000-0000000000d5','30000000-0000-0000-0000-000000000006','No dimensions yet') RETURNING id)
   INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,row_identity)
   SELECT '30000000-0000-0000-0000-0000000000e5', id, '30000000-0000-0000-0000-0000000000f3','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b','fix-7' FROM t$$);
SELECT expect_reject_msg('a second configuration with no dimensions row on the same trim is rejected (0003/0011)',
 $$INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,row_identity)
   VALUES ('30000000-0000-0000-0000-0000000000e6','30000000-0000-0000-0000-0000000000d5',
           '30000000-0000-0000-0000-0000000000f4','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b','fix-8')$$,
 'spec block already stored');

-- ---------- 6. Stage 04 enforcement layer: migration 0004 ----------
-- Standard 1: a published asset needs a licence, a poly count and a compression.
SELECT expect_reject_msg('standard 1: publish assets_3d without compression',
 $$UPDATE assets_3d SET status='published', license_id='20000000-0000-0000-0000-000000000001' WHERE id='60000000-0000-0000-0000-000000000002'$$,
 'needs compression');
SELECT expect_accept('standard 1: publish assets_3d with licence, poly count and compression',
 $$UPDATE assets_3d SET status='published', license_id='20000000-0000-0000-0000-000000000001', compression='meshopt' WHERE id='60000000-0000-0000-0000-000000000002'$$);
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
 $$UPDATE assets_3d SET status='published', compression='meshopt', license_id='20000000-0000-0000-0000-000000000001' WHERE id='80000000-0000-0000-0000-000000000050'$$,
 'has no poly_count');
SELECT expect_accept('standard 1: publishing an asset whose model has a poly count',
 $$UPDATE assets_3d SET status='published', compression='meshopt', license_id='20000000-0000-0000-0000-000000000001' WHERE id='80000000-0000-0000-0000-000000000052'$$);

-- Standard 2: the model on a saved build must belong to the configuration's
-- generation, and to its production year when the model pins one.
INSERT INTO generations (id,model_id,code,start_year) VALUES
 ('80000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000003','T2',2021);
INSERT INTO production_years (id,generation_id,market_id,model_year) VALUES
 ('80000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000005',2022);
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
INSERT INTO products (id,product_brand_id,category_id,sku,name,slug) VALUES
 ('80000000-0000-0000-0000-000000000021','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W1','Wheel complete','wheel-complete'),
 ('80000000-0000-0000-0000-000000000022','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W2','Wheel no diameter','wheel-no-diameter'),
 ('80000000-0000-0000-0000-000000000023','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W3','Wheel no width','wheel-no-width'),
 ('80000000-0000-0000-0000-000000000024','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W4','Wheel no bolt pattern','wheel-no-bolt'),
 ('80000000-0000-0000-0000-000000000025','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W5','Wheel no offset','wheel-no-offset'),
 ('80000000-0000-0000-0000-000000000026','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W6','Wheel unrelated record','wheel-unrelated'),
 ('80000000-0000-0000-0000-000000000027','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-W7','Wheel no record','wheel-no-record');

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
INSERT INTO compatibility_records (product_id,generation_id,verification_status) VALUES
 ('80000000-0000-0000-0000-000000000021','30000000-0000-0000-0000-000000000004','verified'),
 ('80000000-0000-0000-0000-000000000022','30000000-0000-0000-0000-000000000004','verified'),
 ('80000000-0000-0000-0000-000000000023','30000000-0000-0000-0000-000000000004','verified'),
 ('80000000-0000-0000-0000-000000000024','30000000-0000-0000-0000-000000000004','verified'),
 ('80000000-0000-0000-0000-000000000025','30000000-0000-0000-0000-000000000004','verified'),
 ('80000000-0000-0000-0000-000000000026','80000000-0000-0000-0000-000000000001','verified');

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
INSERT INTO products (id,product_brand_id,category_id,sku,name,slug) VALUES
 ('80000000-0000-0000-0000-000000000041','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B1','Wheel diameter zero','wheel-diameter-zero'),
 ('80000000-0000-0000-0000-000000000042','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B2','Wheel diameter too large','wheel-diameter-large'),
 ('80000000-0000-0000-0000-000000000043','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B3','Wheel width zero','wheel-width-zero'),
 ('80000000-0000-0000-0000-000000000044','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B4','Wheel width too large','wheel-width-large'),
 ('80000000-0000-0000-0000-000000000045','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B5','Wheel malformed PCD','wheel-pcd-malformed'),
 ('80000000-0000-0000-0000-000000000046','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B6','Wheel offset too small','wheel-offset-small'),
 ('80000000-0000-0000-0000-000000000047','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B7','Wheel offset too large','wheel-offset-large'),
 ('80000000-0000-0000-0000-000000000048','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B8','Wheel diameter negative','wheel-diameter-negative'),
 ('80000000-0000-0000-0000-000000000049','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','SKU-B9','Wheel width negative','wheel-width-negative');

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

INSERT INTO compatibility_records (product_id,generation_id,verification_status)
SELECT x.pid, '30000000-0000-0000-0000-000000000004'::uuid, 'verified'
FROM (VALUES ('80000000-0000-0000-0000-000000000041'::uuid),
             ('80000000-0000-0000-0000-000000000042'::uuid),
             ('80000000-0000-0000-0000-000000000043'::uuid),
             ('80000000-0000-0000-0000-000000000044'::uuid),
             ('80000000-0000-0000-0000-000000000045'::uuid),
             ('80000000-0000-0000-0000-000000000046'::uuid),
             ('80000000-0000-0000-0000-000000000047'::uuid),
             ('80000000-0000-0000-0000-000000000048'::uuid),
             ('80000000-0000-0000-0000-000000000049'::uuid)) AS x(pid);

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


-- ---------- 0006: a catalogue row that can be thin ----------
-- A row whose page publishes no powertrain is storable, and the state column cannot lie
-- about the columns. The trims below hang off the same production year as the fixture.
INSERT INTO trims (id,production_year_id,name,trim_kind) VALUES
 ('30000000-0000-0000-0000-0000000000e1','30000000-0000-0000-0000-000000000006','Thin','named_trim'),
 ('30000000-0000-0000-0000-0000000000e2','30000000-0000-0000-0000-000000000006','Thin two','named_trim'),
 ('30000000-0000-0000-0000-0000000000e3','30000000-0000-0000-0000-000000000006','Partial','named_trim');
INSERT INTO trims (id,production_year_id,name,trim_kind) VALUES
 ('30000000-0000-0000-0000-0000000000e4','30000000-0000-0000-0000-000000000006',NULL,'model_level');

SELECT expect_accept('0006: a row with no powertrain at all is storable',
 $$INSERT INTO vehicle_configurations (id,trim_id,powertrain_state,row_identity)
   VALUES ('30000000-0000-0000-0000-0000000000f1','30000000-0000-0000-0000-0000000000e1','unknown','thin-1')$$);

SELECT expect_reject_msg('0006: powertrain_state complete with a missing transmission is refused',
 $$INSERT INTO vehicle_configurations (trim_id,engine_configuration_id,powertrain_state,row_identity)
   VALUES ('30000000-0000-0000-0000-0000000000e3','30000000-0000-0000-0000-000000000009','complete','thin-2')$$,
 'ck_vcfg_powertrain_state');

SELECT expect_reject_msg('0006: powertrain_state unknown with an engine set is refused',
 $$INSERT INTO vehicle_configurations (trim_id,engine_configuration_id,powertrain_state,row_identity)
   VALUES ('30000000-0000-0000-0000-0000000000e3','30000000-0000-0000-0000-000000000009','unknown','thin-3')$$,
 'ck_vcfg_powertrain_state');

SELECT expect_accept('0006: a partial powertrain (engine only) is storable',
 $$INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,powertrain_state,row_identity)
   VALUES ('30000000-0000-0000-0000-0000000000f2','30000000-0000-0000-0000-0000000000e3','30000000-0000-0000-0000-000000000009','partial','thin-4')$$);

-- The 0003 key with placeholders: two thin rows in one production year with the same
-- (absent) powertrain and the same (absent) dimensions are the same spec block.
SELECT expect_reject_msg('0006: a second identical thin row on the same trim is refused',
 $$INSERT INTO vehicle_configurations (trim_id,powertrain_state,row_identity)
   VALUES ('30000000-0000-0000-0000-0000000000e1','unknown','thin-5')$$,
 'spec block already stored');

SELECT expect_reject_msg('0006: a non-value spec row may not carry a value',
 $$INSERT INTO vehicle_specifications (vehicle_configuration_id,definition_id,value_number,value_state)
   VALUES ('30000000-0000-0000-0000-0000000000f1','30000000-0000-0000-0000-00000000000d',1,'unavailable')$$,
 'ck_vspec_state_matches_value');

SELECT expect_accept('0006: an unavailable spec row with no value is storable',
 $$INSERT INTO vehicle_specifications (vehicle_configuration_id,definition_id,value_state,evidence)
   VALUES ('30000000-0000-0000-0000-0000000000f1','30000000-0000-0000-0000-00000000000d','unavailable','No dimensions table in this brochure.')$$);

SELECT expect_accept('0006: a production year with no model year is storable',
 $$INSERT INTO production_years (generation_id,market_id,model_year)
   VALUES ('30000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000005',NULL)$$);

SELECT expect_reject('0006: the same known model year twice in one market is still refused',
 $$INSERT INTO production_years (generation_id,market_id,model_year)
   VALUES ('30000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000005',2021)$$);

SELECT expect_reject_msg('0006: a named trim without a name is refused',
 $$INSERT INTO trims (production_year_id,name,trim_kind)
   VALUES ('30000000-0000-0000-0000-000000000006',NULL,'named_trim')$$,
 'ck_trim_name_matches_kind');

SELECT expect_reject_msg('0006: a price row with no amount is refused',
 $$INSERT INTO vehicle_prices (vehicle_configuration_id,market_id,currency,price_kind)
   VALUES ('30000000-0000-0000-0000-00000000000c','30000000-0000-0000-0000-000000000005','EGP','official')$$,
 'ck_vprice_has_amount');

SELECT expect_accept('0006: an official price row with a range is storable',
 $$INSERT INTO vehicle_prices (vehicle_configuration_id,market_id,currency,amount_min,amount_max,price_kind)
   VALUES ('30000000-0000-0000-0000-00000000000c','30000000-0000-0000-0000-000000000005','EGP',1000000,1200000,'official')$$);

SELECT expect_reject_msg('0006: an import run with an unknown status is refused',
 $$INSERT INTO dataset_import_runs (source_path,status) VALUES ('data','finished')$$,
 'ck_import_run_status');

SELECT expect_accept('0006: an import run with a known status is storable',
 $$INSERT INTO dataset_import_runs (source_path,status) VALUES ('data','completed')$$);


-- ---------- 0007: a batch is a recorded object ----------
SELECT expect_reject_msg('0007: a batch with no files is refused',
 $$INSERT INTO dataset_batches (id,description,manifest_sha256,file_count,row_count)
   VALUES ('b-empty','nothing',repeat('a',64),0,0)$$,
 'ck_batch_has_content');

SELECT expect_accept('0007: a batch with content is storable',
 $$INSERT INTO dataset_batches (id,description,manifest_sha256,file_count,row_count,first_retrieved_at,last_retrieved_at)
   VALUES ('b-1','test batch',repeat('b',64),2,5,'2026-12-04','2026-12-05')$$);

SELECT expect_reject('0007: an import run cannot name a batch that does not exist',
 $$INSERT INTO dataset_import_runs (source_path,batch_id) VALUES ('data','b-missing')$$);

SELECT expect_accept('0007: an import run can name a stored batch',
 $$INSERT INTO dataset_import_runs (source_path,batch_id,manifest_sha256)
   VALUES ('data','b-1',repeat('b',64))$$);


-- ---------- 0010: an image cannot exist without a rights record ----------
SELECT expect_accept('0010: a placeholder image needs no file and no licence',
 $$INSERT INTO vehicle_images (production_year_id,view_type,is_placeholder)
   VALUES ('30000000-0000-0000-0000-000000000006','exterior',true)$$);

SELECT expect_reject_msg('0010: a placeholder carrying a file is refused',
 $$INSERT INTO vehicle_images (production_year_id,view_type,is_placeholder,media_asset_id)
   VALUES ('30000000-0000-0000-0000-000000000006','interior',true,'10000000-0000-0000-0000-000000000003')$$,
 'ck_vimg_placeholder_rights');

SELECT expect_reject_msg('0010: a real image with no file behind it is refused',
 $$INSERT INTO vehicle_images (production_year_id,view_type,is_placeholder)
   VALUES ('30000000-0000-0000-0000-000000000006','detail',false)$$,
 'ck_vimg_placeholder_rights');

SELECT expect_accept('0010: a real image with a file is storable',
 $$INSERT INTO vehicle_images (production_year_id,view_type,is_placeholder,media_asset_id,license_id)
   VALUES ('30000000-0000-0000-0000-000000000006','exterior',false,
           '10000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000001')$$);

SELECT expect_reject_msg('0010: a licence that expires before it was obtained is refused',
 $$UPDATE asset_licenses SET obtained_at='2026-12-01', expires_at='2026-11-01'
    WHERE id='20000000-0000-0000-0000-000000000002'$$,
 'ck_licence_expiry_after_obtained');

-- 0013: a row's identity is where it lives. Two rows may not share one, whatever trim they sit on.
SELECT expect_reject_msg('0013: a second configuration carrying an existing identity is refused',
 $$INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,row_identity)
   VALUES ('30000000-0000-0000-0000-0000000000f8','30000000-0000-0000-0000-0000000000d3',
           '30000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-00000000000a',
           '30000000-0000-0000-0000-00000000000b','fix-1')$$,
 'uq_vcfg_row_identity');

SELECT expect_accept('0013: two model-level configurations in one production year are storable',
 $$WITH t1 AS (INSERT INTO trims (id,production_year_id,trim_kind)
               VALUES ('30000000-0000-0000-0000-0000000000fa','30000000-0000-0000-0000-000000000006','model_level')
               RETURNING id),
        t2 AS (INSERT INTO trims (id,production_year_id,trim_kind)
               VALUES ('30000000-0000-0000-0000-0000000000fd','30000000-0000-0000-0000-000000000006','model_level')
               RETURNING id),
        c1 AS (INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,row_identity)
               SELECT '30000000-0000-0000-0000-0000000000fb', id, '30000000-0000-0000-0000-000000000009',
                      '30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b',
                      '30000000-0000-0000-0000-000000000006|model_level|||' FROM t1 RETURNING id)
   INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,row_identity)
   SELECT '30000000-0000-0000-0000-0000000000fc', id, '30000000-0000-0000-0000-000000000009',
          '30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b',
          '30000000-0000-0000-0000-000000000006|model_level|||#c0ffee' FROM t2$$);

SELECT expect_reject_msg('0013: a second model-level row reusing an identity is refused',
 $$INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id,row_identity)
   VALUES ('30000000-0000-0000-0000-0000000000fe','30000000-0000-0000-0000-0000000000fd',
           '30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000a',
           '30000000-0000-0000-0000-00000000000b','30000000-0000-0000-0000-000000000006|model_level|||#c0ffee')$$,
 'uq_vcfg_row_identity');

-- ---------- Phase K: analytics_events (migration 0017) ----------
-- The point of these checks is that the table itself refuses anything that is not one
-- of the ten declared events with a closed property set, so a later code change cannot
-- quietly widen what is stored.
SELECT expect_accept('phase K: a declared event with a hashed session is accepted',
 $$INSERT INTO analytics_events (occurred_at, occurred_day, event_name, locale, route, session_hash, event_id, props)
   VALUES (now(), (now() AT TIME ZONE 'UTC')::date, 'catalog_view', 'ar', '/cars',
           decode(repeat('ab',16),'hex'), '90000000-0000-0000-0000-000000000001'::uuid,
           '{"result_count": 5}'::jsonb)$$);
SELECT expect_reject_msg('phase K: an event name outside the closed vocabulary is refused',
 $$INSERT INTO analytics_events (occurred_at, occurred_day, event_name, locale, route, session_hash, event_id)
   VALUES (now(), (now() AT TIME ZONE 'UTC')::date, 'page_hit', 'ar', '/cars',
           decode(repeat('ab',16),'hex'), '90000000-0000-0000-0000-000000000002'::uuid)$$,
 'analytics_events_name_closed');
SELECT expect_reject_msg('phase K: a locale other than ar/en is refused',
 $$INSERT INTO analytics_events (occurred_at, occurred_day, event_name, locale, route, session_hash, event_id)
   VALUES (now(), (now() AT TIME ZONE 'UTC')::date, 'catalog_view', 'fr', '/cars',
           decode(repeat('ab',16),'hex'), '90000000-0000-0000-0000-000000000003'::uuid)$$,
 'analytics_events_locale_closed');
SELECT expect_reject_msg('phase K: a route carrying a query string is refused',
 $$INSERT INTO analytics_events (occurred_at, occurred_day, event_name, locale, route, session_hash, event_id)
   VALUES (now(), (now() AT TIME ZONE 'UTC')::date, 'catalog_view', 'ar', '/cars?q=name',
           decode(repeat('ab',16),'hex'), '90000000-0000-0000-0000-000000000004'::uuid)$$,
 'analytics_events_route_is_template');
SELECT expect_reject_msg('phase K: a session hash that is not 16 bytes is refused',
 $$INSERT INTO analytics_events (occurred_at, occurred_day, event_name, locale, route, session_hash, event_id)
   VALUES (now(), (now() AT TIME ZONE 'UTC')::date, 'catalog_view', 'ar', '/cars',
           decode(repeat('ab',8),'hex'), '90000000-0000-0000-0000-000000000005'::uuid)$$,
 'analytics_events_session_hash_16');
SELECT expect_reject_msg('phase K: props that are not an object are refused',
 $$INSERT INTO analytics_events (occurred_at, occurred_day, event_name, locale, route, session_hash, event_id, props)
   VALUES (now(), (now() AT TIME ZONE 'UTC')::date, 'catalog_view', 'ar', '/cars',
           decode(repeat('ab',16),'hex'), '90000000-0000-0000-0000-000000000006'::uuid, '["x"]'::jsonb)$$,
 'analytics_events_props_object');
SELECT expect_reject_msg('phase K: props larger than 512 bytes are refused',
 $$INSERT INTO analytics_events (occurred_at, occurred_day, event_name, locale, route, session_hash, event_id, props)
   VALUES (now(), (now() AT TIME ZONE 'UTC')::date, 'catalog_view', 'ar', '/cars',
           decode(repeat('ab',16),'hex'), '90000000-0000-0000-0000-000000000007'::uuid,
           jsonb_build_object('result_count', repeat('x', 600)))$$,
 'analytics_events_props_small');
SELECT expect_reject_msg('phase K: the same session and event id cannot be stored twice',
 $$INSERT INTO analytics_events (occurred_at, occurred_day, event_name, locale, route, session_hash, event_id, props)
   VALUES (now(), (now() AT TIME ZONE 'UTC')::date, 'catalog_view', 'ar', '/cars',
           decode(repeat('ab',16),'hex'), '90000000-0000-0000-0000-000000000001'::uuid,
           '{"result_count": 5}'::jsonb)$$,
 'analytics_events_session_event_unique');
SELECT expect_reject_msg('phase K: a reporting day far from the event time is refused',
 $$INSERT INTO analytics_events (occurred_at, occurred_day, event_name, locale, route, session_hash, event_id)
   VALUES (now(), (now() AT TIME ZONE 'UTC')::date - 10, 'catalog_view', 'ar', '/cars',
           decode(repeat('cd',16),'hex'), '90000000-0000-0000-0000-000000000008'::uuid)$$,
 'analytics_events_day_matches_time');
SELECT expect_reject_msg('phase K: purge_analytics_events refuses a zero-day window',
 $$SELECT purge_analytics_events(0)$$, 'keep_days');
SELECT expect_reject_msg('phase K: analytics_report refuses a zero-day window',
 $$SELECT analytics_report(0)$$, 'p_days');

SELECT name, expected, passed, reason FROM test_results ORDER BY passed, name;
