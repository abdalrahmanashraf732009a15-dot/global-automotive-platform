# اختبارات القيود تعكس قاعدة 0008: صف العربية، مش كتلة المواصفات

الفرع: `chore/db-constraints-fix` من `origin/feat/vision-phase-a` (‏`e5693392`)، والـPR على `feat/vision-phase-a`.

هذا الـPR يعدّل ملف اختبارات واحد (`packages/db/tests/constraint_tests.sql`) ويضيف هذا التقرير. لا ترحيل اتغيّر، ولا حرف واحد في `packages/db/migrations`، ولا تغيير في كود التطبيق.

## 1. القرار: 0008 شال قيود الـ0003 **بقصد**

قرار المالك، 12 ديسمبر 2026: الإزالة مقصودة، والاختبارات هي اللي تتصلّح، مش الـtriggers هي اللي ترجع.

الأدلة اللي كانت موجودة في الريبو قبل القرار، وكلها بتقول نفس الكلام:

| المصدر                                                             | الدليل                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/db/migrations/0008_car_row_uniqueness.sql` (تعليق الرأس) | «0003 refused two configurations that carried the same spec block… That rule is wrong for how cars are actually sold… the spec-block trigger goes away.» وسبب مسمّى: EXEED VX Luxury كانت بتشارك كتلة مواصفات Comfort ومكانتش تتخزّن أصلًا. |
| كوميت `067942a7` (اللي جاب 0008)                                   | «0008: the spec-block uniqueness of 0003 refused a trim that shares its engine, gearbox, drivetrain and dimensions with the trim below it; uniqueness is now on the car row (`vehicle_configurations.trim_id`). Verified on PGlite…»     |
| `docs/evidence/migration-0008-verify.txt`                          | تشغيل فعلي: فئتان تتشاركان كتلة مواصفات **تُقبلان**، نفس صف العربية مرتين **يُرفض**، والـDown Migration يرجّع الشكل زي ما كان.                                                                                                              |
| `docs/reports/VISION-REVIEW.md` سطر 139                            | الترحيل 0008: التفرّد على صف العربية لا على كتلة المواصفات، بنفس نتيجة التحقق.                                                                                                                                                            |
| PR #142 (`chore/migrations-verify`)                                | «0008 **deliberately** removed the 0003 spec-block rule that three of its tests still assert… the report states the two options and leaves the choice out of this PR.»                                                                   |

فالخلاصة: الاختبارات فضلت على قاعدة 0003 بعد ما 0008 ألغاها، و`expect_reject_msg` مابيسجّلش صف لما الجملة تنجح — عشان كده `test:db` كان بيطلع 84 صف بدل 87، وكل الـ84 ناجحين، وexit 1.

## 2. إيه اللي اتشال في 0008 بالظبط

| الشيء                                                                                                                                                     | المصير                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `trg_vehicle_configurations_spec_block` على `vehicle_configurations`                                                                                      | **DROP**                                                                                |
| `trg_dimensions_spec_block` على `dimensions`                                                                                                              | **DROP**                                                                                |
| قاعدة 0003 نفسها (`assert_spec_block_unique` + `engine_identity_key` / `transmission_identity_key` / `drivetrain_identity_key` + `pg_advisory_xact_lock`) | الدوال **فضلت معرّفة** ومش مربوطة بأي trigger، عن قصد، عشان الـDown Migration يكون مطابق |
| `uq_vehicle_config_per_trim` على `vehicle_configurations (trim_id)`                                                                                       | **جديد**، ده اللي بيحرس التفرّد دلوقتي                                                   |
| `ix_vehicle_configurations_spec_block`                                                                                                                    | فضل موجود (index عادي، مش قيد)                                                          |

ملاحظة دقة: 0008 بيشيل **triggerين**، مش تلاتة. الرقم 3 اللي اتقال في التقرير الأول هو عدد الاختبارات اللي بقت من غير صف، مش عدد الـtriggers.

## 3. الاختبارات الستة: قبل وبعد

القسم 5 و6 في `constraint_tests.sql` كانوا بيختبروا قاعدة 0003. بعد التعديل بيسجّلوا نفس عدد الصفوف (6)، فالمجموع فضل 86 استدعاء + 1 صف مباشر = **87**.

| قبل (0003)                                                                                     | بعد (0008)                                                                | ليه                                                                                              |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `second config with a different spec block is accepted (0003)` — accept                        | `a second trim with a different spec block is accepted (0008)` — accept   | نفس الفحص، الاسم بقى بيقول القاعدة اللي شغالة                                                    |
| `second config with the same spec block is rejected (0003)` — reject                           | `two trims may share one spec block (0008)` — **accept**                  | ده بالظبط اللي 0008 سمح بيه؛ نفس الـfixture ونفس الأبعاد على trim تاني                           |
| `first config on a content-identified engine is accepted (0003)` — accept                      | `first config on a content-identified engine is accepted (0008)` — accept | نفس الفحص، الاسم اتصلّح                                                                           |
| `a different engine_configuration id with the same engine content is rejected (0003)` — reject | `the same engine content on another trim is accepted (0008)` — **accept** | محتوى المحرك بقى مش بيفرق؛ اللي بيفرق الـtrim                                                    |
| `a configuration with no dimensions row is accepted (0003)` — accept                           | `a configuration with no dimensions row is accepted (0008)` — accept      | نفس الفحص، الاسم اتصلّح                                                                           |
| `a second configuration with no dimensions row is rejected (0003)` — reject                    | `the same car row twice is refused (0008)` — **reject**                   | الاختبار القديم كان بيفحص جزء من قاعدة ملغية؛ الجديد بيفحص القاعدة اللي مكانها: صف العربية مرتين |

التفاصيل اللي محتاجة توضيح في الاختبار الجديد: بيدخل configuration تاني على نفس الـtrim (`…0007`) بمحرك مختلف (`…f3`) عشان **مش** `uq_vehicle_config` (‏`trim_id, engine_configuration_id, transmission_id, drivetrain_id`، جاي من 0001) هو اللي يرفض، لكن `uq_vehicle_config_per_trim` (اللي 0008 ضافه). الاختبار بيستخدم `expect_reject_msg` بالـneedle `uq_vehicle_config_per_trim`، فأي رفض تاني كان هيبان فاشل.

الصفوف الستة بعد التعديل:

```
PASS | a configuration with no dimensions row is accepted (0008)      | accepted   | ok
PASS | a second trim with a different spec block is accepted (0008)   | accepted   | ok
PASS | first config on a content-identified engine is accepted (0008)  | accepted   | ok
PASS | the same car row twice is refused (0008)                       | rejected by uq_vehicle_config_per_trim | duplicate key value violates unique constraint "uq_vehicle_config_per_trim"
PASS | the same engine content on another trim is accepted (0008)      | accepted   | ok
PASS | two trims may share one spec block (0008)                       | accepted   | ok
```

## 4. لوج `test:db`

قبل التعديل، على `feat/vision-phase-a` بلا أي تغيير:

```
migrations applied: 0001_baseline_v1.3.1, 0002_auth_sessions_and_roles, 0003_spec_block_uniqueness, 0004_s04_enforcement, 0005_s04_fitment_consistency, 0006_vehicle_price_and_acceleration, 0007_model_year_nullable, 0008_car_row_uniqueness
MISSING (no row recorded, the statement was accepted): second config with the same spec block is rejected (0003)
MISSING (no row recorded, the statement was accepted): a different engine_configuration id with the same engine content is rejected (0003)
MISSING (no row recorded, the statement was accepted): a second configuration with no dimensions row is rejected (0003)
3 declared test(s) produced no result row
constraint tests: 84/84 passed (expected 87)
exit=1
```

بعد التعديل:

```
migrations applied: 0001_baseline_v1.3.1, 0002_auth_sessions_and_roles, 0003_spec_block_uniqueness, 0004_s04_enforcement, 0005_s04_fitment_consistency, 0006_vehicle_price_and_acceleration, 0007_model_year_nullable, 0008_car_row_uniqueness
constraint tests: 87/87 passed (expected 87)
exit=0
```

البيئة: ماكينة التطوير هنا مفيهاش سيرفر Postgres مثبّت (أدوات العميل بس)، فالتشغيل تم على سيرفر Postgres 19.0 محلي (binaries من `@embedded-postgres/linux-x64`) بنفس كود `packages/db/src/test-constraints.ts` وبنفس `DATABASE_URL` shape. الـCI بيشغّل نفس الأمر على `postgres:16` وده التأكيد النهائي.

## 5. إزاي تعيد التشغيل

```
pnpm --filter @gap/db test:constraints      # أو من الجذر: pnpm test:db
```

محتاج `DATABASE_URL` لسيرفر Postgres فيه صلاحية `CREATE DATABASE`، لأن السويت بيعمل scratch database لكل تشغيل.

## 6. اللي ما اتغيّرش

- ولا ملف ترحيل، ولا `EXPECTED = 87` في `test-constraints.ts`، ولا تعليق العدد في رأس ملف الاختبارات (86 استدعاء + صف = 87، لسه صح).
- الـseed والـfixtures القديمة زي ما هي؛ الاختبارات الستة بتستخدم نفس الـids ونفس البيانات.
- `uq_vehicle_config` من 0001 ما اتلمسش، و`ix_vehicle_configurations_spec_block` ما اتلمسش.

## 7. ملاحظات مفتوحة (مش جزء من الـPR)

1. اسم الـjob في الـCI كان لسه بيقول «76 constraint tests» (‏`.github/workflows/ci.yml`، job `database`). اتصلّح في الكوميت التاني على نفس الفرع إلى 87. تحذير: لو فيه required status check مربوط بالاسم القديم في إعدادات الفرع، لازم يتحدّث معاه، وإلا الـPR الجاي هيستنى check مش موجود.
2. `test:db` على `feat/vision-phase-a` كان أحمر قبل هذا الـPR، وأي فرع متفرّع منها كان هيورث نفس الأحمر. الفرع ده بيصلّحه لأي فرع بياخد الملف منه.
3. الاختبارات لسه بتغطي `uq_vehicle_config` (0001) بشكل غير مباشر فقط؛ مفيش اختبار صريح ليه. خارج نطاق المهمة.
