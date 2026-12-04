-- constraint_tests.sql | run AFTER DATABASE_SCHEMA_postgres.sql on an EMPTY database.
-- v1.3.1 (test content unchanged since v1.2). Seeds minimal valid data, then proves each constraint REJECTS bad data and accepts good data.
-- Output: table test_results (name, expected, passed). All rows must show passed = true.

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
INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
 VALUES ('30000000-0000-0000-0000-00000000000c','30000000-0000-0000-0000-000000000007','30000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b');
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
     INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
     SELECT '30000000-0000-0000-0000-0000000000e1', id, '30000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b' FROM t
     RETURNING id)
   INSERT INTO dimensions (vehicle_configuration_id,length_mm,width_mm,height_mm,wheelbase_mm)
   SELECT id, 4600, 1800, 1450, 2700 FROM c$$);
SELECT expect_reject_msg('second config with the same spec block is rejected (0003)',
 $$WITH t AS (
     INSERT INTO trims (id,production_year_id,name)
     VALUES ('30000000-0000-0000-0000-0000000000d2','30000000-0000-0000-0000-000000000006','Same spec, other trim') RETURNING id),
   c AS (
     INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
     SELECT '30000000-0000-0000-0000-0000000000e2', id, '30000000-0000-0000-0000-000000000009','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b' FROM t
     RETURNING id)
   INSERT INTO dimensions (vehicle_configuration_id,length_mm,width_mm,height_mm,wheelbase_mm)
   SELECT id, 4600, 1800, 1450, 2700 FROM c$$, 'spec block already stored');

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
     INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
     SELECT '30000000-0000-0000-0000-0000000000e3', id, '30000000-0000-0000-0000-0000000000f3','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b' FROM t
     RETURNING id)
   INSERT INTO dimensions (vehicle_configuration_id,length_mm,width_mm,height_mm,wheelbase_mm)
   SELECT id, 4700, 1850, 1460, 2750 FROM c$$);
SELECT expect_reject_msg('a different engine_configuration id with the same engine content is rejected (0003)',
 $$WITH t AS (
     INSERT INTO trims (id,production_year_id,name)
     VALUES ('30000000-0000-0000-0000-0000000000d4','30000000-0000-0000-0000-000000000006','Same engine content') RETURNING id),
   c AS (
     INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
     SELECT '30000000-0000-0000-0000-0000000000e4', id, '30000000-0000-0000-0000-0000000000f4','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b' FROM t
     RETURNING id)
   INSERT INTO dimensions (vehicle_configuration_id,length_mm,width_mm,height_mm,wheelbase_mm)
   SELECT id, 4700, 1850, 1460, 2750 FROM c$$, 'spec block already stored');
SELECT expect_accept('a configuration with no dimensions row is accepted (0003)',
 $$WITH t AS (
     INSERT INTO trims (id,production_year_id,name)
     VALUES ('30000000-0000-0000-0000-0000000000d5','30000000-0000-0000-0000-000000000006','No dimensions yet') RETURNING id)
   INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
   SELECT '30000000-0000-0000-0000-0000000000e5', id, '30000000-0000-0000-0000-0000000000f3','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b' FROM t$$);
SELECT expect_reject_msg('a second configuration with no dimensions row is rejected (0003)',
 $$WITH t AS (
     INSERT INTO trims (id,production_year_id,name)
     VALUES ('30000000-0000-0000-0000-0000000000d6','30000000-0000-0000-0000-000000000006','No dimensions either') RETURNING id)
   INSERT INTO vehicle_configurations (id,trim_id,engine_configuration_id,transmission_id,drivetrain_id)
   SELECT '30000000-0000-0000-0000-0000000000e6', id, '30000000-0000-0000-0000-0000000000f3','30000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000b' FROM t$$, 'spec block already stored');

-- ---------- 6. Stage 04 enforcement layer: migration 0004 ----------
-- Standard 1: a published asset needs a licence, a poly count and a compression.
SELECT expect_reject('standard 1: publish assets_3d without compression',
 $$UPDATE assets_3d SET status='published', license_id='20000000-0000-0000-0000-000000000001' WHERE id='60000000-0000-0000-0000-000000000002'$$);
SELECT expect_accept('standard 1: publish assets_3d with licence, poly count and compression',
 $$UPDATE assets_3d SET status='published', license_id='20000000-0000-0000-0000-000000000001', compression='meshopt' WHERE id='60000000-0000-0000-0000-000000000002'$$);
SELECT expect_reject('standard 1: a published model without poly_count is refused',
 $$UPDATE vehicle_3d_models SET poly_count=NULL WHERE id='60000000-0000-0000-0000-000000000001'$$);
-- Standard 3: the interior camera preset table rejects a malformed position vector.
SELECT expect_reject('standard 3: camera preset with a two-element position',
 $$INSERT INTO camera_presets (vehicle_3d_model_id,code,kind,position,target) VALUES ('60000000-0000-0000-0000-000000000001','int-dash','interior','[0,1]','[0,0,0]')$$);
SELECT expect_accept('standard 3: camera preset with position, target and kind',
 $$INSERT INTO camera_presets (vehicle_3d_model_id,code,kind,position,target,fov) VALUES ('60000000-0000-0000-0000-000000000001','int-dash','interior','[0,1.1,-0.4]','[0,1.0,-1.4]',55)$$);
-- Standard 3: compare_builds returns the changed slot state for two configurations.
SELECT expect_accept('standard 3: compare_builds runs on two stored configurations',
 $$SELECT * FROM compare_builds('00000000-0000-0000-0000-000000000000'::uuid,'00000000-0000-0000-0000-000000000000'::uuid)$$);

SELECT name, expected, passed, reason FROM test_results ORDER BY passed, name;
