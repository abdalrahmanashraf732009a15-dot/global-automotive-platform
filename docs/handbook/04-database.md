# 04 — هيكل قاعدة البيانات

**مُتحقَّق عند `5499487`، والتشغيل على PostgreSQL 16.2 في 2026-12-08.**

## 1. الأرقام الحقيقية (من قاعدة بيانات مبنية بالترحيلات فقط)

| المقياس                      |                               القيمة | كيف قيست                    |
| ---------------------------- | -----------------------------------: | --------------------------- |
| جداول (`public`, BASE TABLE) |  **64** (+ جدول `pgmigrations` = 65) | `information_schema.tables` |
| Views                        | **1** (`v_content_level_violations`) | `information_schema.views`  |
| Enums                        |                                **8** | `pg_type`                   |
| دوال                         |                               **16** | `pg_proc`                   |
| Triggers (غير داخلية)        |                               **14** | `pg_trigger`                |
| ترحيلات                      |                                **5** | `packages/db/migrations`    |
| اختبارات قيود                |                      **87/87 ناجحة** | `pnpm test:db`              |

> ملاحظة تصحيح: تسمية وظيفة الـCI تقول «76 constraint tests» و`README.md` يقول «51 constraint test … 51/51». الرقم الحقيقي عند هذا الـSHA **87**، و`packages/db/src/test-constraints.ts` يفرض `EXPECTED = 87` صراحةً ويفشل لو اختلف.

## 2. الترحيلات (بالترتيب، ولا تُعدَّل بعد التطبيق)

| الملف                              |     الحجم | ماذا يضيف                                                                                      |
| ---------------------------------- | --------: | ---------------------------------------------------------------------------------------------- |
| `0001_baseline_v1.3.1.sql`         | 1554 سطرًا | المخطط الأساسي v1.3.1: 62 جدولًا + الدوال والـenums                                             |
| `0002_auth_sessions_and_roles.sql` |   29 سطرًا | `auth_sessions` (تدوير refresh وإبطال العائلة)                                                 |
| `0003_spec_block_uniqueness.sql`   |  197 سطرًا | قواعد «كتلة المواصفات لا تتكرر»: دوال `*_identity_key` + `assert_spec_block_unique` + triggers |
| `0004_s04_enforcement.sql`         |  378 سطرًا | `camera_presets`, `vehicle_slot_options` + حُرّاس الترخيص ومستوى المحتوى والتوافق                |
| `0005_s04_fitment_consistency.sql` |   49 سطرًا | `assert_compat_record_stays_offered`, `assert_build_model_matches_configuration`               |

التشغيل: `pnpm db:migrate:deploy` → `Migrations complete!`.
كل ترحيل له Up وDown؛ اختبار `pnpm db:rollback:test` هنا أعطى:

```
1. migrate up:   65 tables, fingerprint 2603d48506b5f75b
2. migrate down: 0 tables left (expect 0)
3. migrate up:   65 tables, fingerprint 2603d48506b5f75b
4. reference data restored: content_levels=5 (expect 5), roles=3 (expect 3)
ROLLBACK TEST PASSED: up, down, up gives an identical schema
```

## 3. مجموعات الجداول الـ64

| المجموعة                     | العدد | الجداول                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------- | ----: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| الكتالوج                     |    22 | `manufacturers`, `brands`, `vehicle_models`, `generations`, `production_years`, `trims`, `vehicle_configurations`, `engines`, `engine_configurations`, `transmissions`, `drivetrains`, `dimensions`, `markets`, `materials`, `specification_definitions`, `vehicle_specifications`, `data_sources`, `content_levels`, `vehicle_customization_slots`, `customization_categories`, `customization_options`, `vehicle_slot_options` |
| الترجمة                      |     2 | `locales`, `translations`                                                                                                                                                                                                                                                                                                                                                                                                        |
| الهوية والمستخدمون           |     9 | `users`, `user_profiles`, `roles`, `user_roles`, `oauth_accounts`, `auth_sessions`, `user_vehicles`, `audit_logs`, `notifications`                                                                                                                                                                                                                                                                                               |
| الوسائط والترخيص             |     5 | `media_assets`, `asset_licenses`, `assets_3d`, `vehicle_images`, `vehicle_3d_models`                                                                                                                                                                                                                                                                                                                                             |
| البناءات والاستوديو          |     4 | `build_configurations`, `build_selections`, `saved_builds`, `camera_presets`                                                                                                                                                                                                                                                                                                                                                     |
| المجتمع                      |     8 | `community_posts`, `comments`, `likes`, `favorites`, `follows`, `articles`, `competitions`, `competition_entries`                                                                                                                                                                                                                                                                                                                |
| التجارة (غير مستخدمة بالكود) |    14 | `sellers`, `products`, `product_brands`, `product_categories`, `product_images`, `product_reviews`, `product_specifications`, `compatibility_records`, `listings`, `carts`, `cart_items`, `orders`, `order_items`, `payments`                                                                                                                                                                                                    |

**مهم:** مجموعتا «المجتمع» و«التجارة» موجودتان في المخطط، و`apps/api/src` لا يقرأ ولا يكتب معظمها. `marketplace.module.ts` و`parts.module.ts` و`community.module.ts` وحدات فارغة. الوحيد الذي يكتب في `community_posts` و`comments` هو الإشراف الإداري (`admin-moderation.service.ts`). التفصيل في القسم 12.

## 4. القواعد المهمة المفروضة داخل القاعدة (لا في الكود فقط)

| القاعدة                 | الآلية                                                                                                                                                            | الأثر                                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| مستوى المحتوى الفعّال    | `EFFECTIVE_LEVEL_SQL` في الـAPI + trigger `trg_vcfg_level_guard` + view `v_content_level_violations`                                                              | لا صورة مرخّصة معتمدة ⇒ المستوى 1 على الأكثر؛ صورة بلا موديل معتمد ⇒ 2؛ الاثنان ⇒ حتى 5 |
| اعتماد الترخيص          | `license_is_approved()` + triggers: `trg_media_license_guard`, `trg_vimg_license_guard`, `trg_pimg_license_guard`, `trg_assets_*`, `trg_license_revocation_guard` | إلغاء ترخيص يُخفي الأصل فورًا بدل أن يبقى معروضًا                                         |
| تكرار كتلة المواصفات    | `*_identity_key`, `assert_spec_block_unique`, `trg_vehicle_configurations_spec_block`, `trg_dimensions_spec_block`                                                | صفّان بمواصفات متطابقة يُرفضان                                                           |
| توافق التركيب (fitment) | `assert_slot_option_fitment`, `assert_compat_record_stays_offered`, `assert_build_model_matches_configuration`                                                    | لا خيار يُعرض لسيارة لا يناسبها، ولا مقارنة بين بناءين من موديلين مختلفين               |
| مقارنة بناءين           | دالة `compare_builds`                                                                                                                                             | تُستخدم من `GET /builds/:id/compare/:otherId`                                           |

## 5. البذرة (Seed)

`packages/db/seed/vehicles.json` + `pnpm db:seed` → `seeded vehicles: 5`. و`pnpm --filter @gap/db test:seed` يتحقق من 7 أمور، كلها PASS هنا، ومنها: لا صفوف وسائط أو صور أو 3D، و`v_content_level_violations` فارغ، وكل مصدر `https`، ولا trim بأكثر من إعداد افتراضي، وإعادة البذرة لا تضيف شيئًا، والإعداد المحذوف لا يعود.

**البذرة ليست مجموعة البيانات الرسمية.** الخمس سيارات مكتوبة يدويًا في ملف صغير؛ الـ35 موديلًا في `data/vehicles` لا تدخل القاعدة (القسم 05).

## 6. النسخ الاحتياطي والاستعادة

`pnpm --filter @gap/db test:backup-restore` (يحتاج `pg_dump`/`pg_restore` من نفس الإصدار 16):

```
dump written: 228327 bytes
tables: 64, rows in source: 86
schema fingerprint identical after restore
every table: same row count and same content hash after restore
backup and restore test passed
```

الإجراء اليدوي موصوف في `docs/ops/backup-and-restore.md`، والتراجع عن ترحيل سيّئ في `docs/ops/database-migration-and-rollback.md`.

## 7. أنواع TypeScript المولَّدة

`pnpm db:types` يشغّل `kysely-codegen` على قاعدة مُرحَّلة مؤقتة ويكتب `packages/db/src/generated/db-types.ts`، ثم يحذف القاعدة المؤقتة:

```
Introspected 66 tables and generated ./src/generated/db-types.ts in 44ms
live schema: 64 tables (pgmigrations excluded) + 1 views
throwaway database dropped
```

وظيفة `database` في الـCI تفشل لو تغيّر الملف (`git diff --exit-code`). شُغّل هنا: **لا انحراف**.

## 8. ما لا يوجد في القاعدة

- لا جدول أسعار (`price`) ولا تاريخ أسعار، ولا مخزون إلا `listings.stock_qty`.
- لا جدول شحنات أو مرتجعات أو مدفوعات للمورّدين (payments موجود لكن بلا كود).
- لا جدول لمجموعة البيانات الرسمية (`data/vehicles`) ولا لسجلات المصادر لكل قيمة — مصدر الحقيقة لها ملفات JSON، لا القاعدة.
- لا جدول مستخدمين مرتبط بالبذرة للتجارة، ولا جدول جلسات ويب منفصل (كوكيز الـAPI فقط).
