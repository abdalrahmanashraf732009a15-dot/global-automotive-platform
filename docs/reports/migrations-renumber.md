# إعادة ترقيم الترحيلات 0006 / 0007 / 0008 ببادئة تاريخ

الفرع: `chore/migrations-renumber` من `origin/feat/vision-phase-a` (‏`e569339`)، والـPR على `feat/vision-phase-a`.
الخيار المعتمد: **B** من `docs/reports/migrations-conflict.md` (تقرير #155).

هذا الـPR يعيد التسمية فقط. لا يغيّر سلوكًا، ولا يعدّل حرفًا داخل أي ترحيل، ولا يحلّ التعارض الحقيقي بين ملفات الترحيل — ذلك ما زال مفتوحًا ويحتاج قرارًا منفصلًا (القسم «ما لم يُحلّ» أدناه).

## 1. ما تغيّر

| قبل | بعد |
| --- | --- |
| `packages/db/migrations/0006_vehicle_price_and_acceleration.sql` | `packages/db/migrations/2026121101_vehicle_price_and_acceleration.sql` |
| `packages/db/migrations/0007_model_year_nullable.sql` | `packages/db/migrations/2026121102_model_year_nullable.sql` |
| `packages/db/migrations/0008_car_row_uniqueness.sql` | `packages/db/migrations/2026121103_car_row_uniqueness.sql` |

المجلد الحقيقي للترحيلات في هذا الريبو هو `packages/db/migrations` (لا `apps/api/migrations` ولا `apps/api/src/migrations`؛ لم يُستخدم أيٌّ منهما قط).

### لماذا 01 و02 و03 وليس البادئة نفسها للتلاتة

أمر المسؤول ذكر بادئة `2026121101_` للتلاتة. لو أخذت التلاتة البادئة نفسها، يصبح ترتيب `node-pg-migrate` (يرتّب أبجديًا بالاسم الكامل) هو:

```
2026121101_car_row_uniqueness.sql
2026121101_model_year_nullable.sql
2026121101_vehicle_price_and_acceleration.sql
```

أي أن 0008 يعمل قبل 0006 — عكس ترتيبه الحالي. لذلك استُخدمت الصيغة التي نصّ عليها الخيار B في تقرير #155 حرفيًا: `2026121101`، `2026121102`، `2026121103`؛ فيبقى الترتيب 0006 ← 0007 ← 0008 كما هو، وتبقى التلاتة بعد `0020` في أي دمج، لأن `2` يأتي بعد `0` في الترتيب الأبجدي.

## 2. إثبات أن المحتوى لم يتغيّر

`git diff --cached -M --summary` يظهر الثلاثة كـ `rename ... (100%)`، و`--stat` يقول `3 files changed, 0 insertions(+), 0 deletions(-)`.

وبالتجزئة، blob الفرع الأساس مقابل الملف الجديد:

| الملف | sha256 (نفس القيمة قبل وبعد) |
| --- | --- |
| 0006 / 2026121101 | `ae13b58481b290136cfe85a2bac7fb6d5633616e44905a991f2dbaeb214f574a` |
| 0007 / 2026121102 | `0b6b92741ffdb5de0233261c52466aa73b5342513a42a5d08de90c41f4073007` |
| 0008 / 2026121103 | `dbe4b07601613f681cea63269dff8f8b76c47d908616a9682dfdd63293ee23bf` |

## 3. الترتيب بعد التسمية

ترتيب المجلد أبجديًا كما يقرأه `node-pg-migrate`:

```
0001_baseline_v1.3.1.sql
0002_auth_sessions_and_roles.sql
0003_spec_block_uniqueness.sql
0004_s04_enforcement.sql
0005_s04_fitment_consistency.sql
2026121101_vehicle_price_and_acceleration.sql
2026121102_model_year_nullable.sql
2026121103_car_row_uniqueness.sql
```

أي: نفس التسلسل الحالي، ثم بعد `0020_password_reset_tokens` عند دمج `feat/password-reset`. و`node-pg-migrate` يسجّل الاسم في `pgmigrations`، فالاسم هو هوية الترحيل.

## 4. ما كان يشير إلى الأسماء القديمة وتم تحديثه

| الملف | ماذا كان | ما صار |
| --- | --- | --- |
| `scripts/verify-migration-0006.mjs` | `NEW = '0006_vehicle_price_and_acceleration.sql'`، ويطبّق كل ملفات المجلد ويفرق المخطط بعد 0005 مقابل ما بعد آخر ملف | `NEW = '2026121101_...'`، والتطبيق مقصور على `f <= NEW` |
| `scripts/verify-migration-0007.mjs` | `NEW = '0007_model_year_nullable.sql'`، وسطر سجل يقتطع أول 4 أحرف من اسم آخر ملف | `NEW = '2026121102_...'`، والسطر يطبع اسم آخر ملف مطبَّق |
| `scripts/verify-migration-0008.mjs` | `NEW = '0008_car_row_uniqueness.sql'`، ونفس سطر السجل | `NEW = '2026121103_...'`، والسطر يطبع اسم آخر ملف |
| `docs/evidence/migration-000{6,7,8}-verify.txt` | مخرجات التشغيل القديم بالأسماء القديمة | أُعيد توليدها بتشغيل فعلي للاسكربتات بعد التسمية |
| `docs/reports/VISION-REVIEW.md` (سطر 148) | يذكر `0006_vehicle_price_and_acceleration.sql` كاسم ملف | الاسم الجديد |

**إصلاح مهم في `verify-migration-0006.mjs`:** الاسكربت كان يطبّق كل ملفات المجلد ثم يقارن المخطط «بعد 0005» بـ«بعد آخر ملف». كان ذلك صحيحًا فقط لأن 0006 كان آخر ملف. بعد التسمية صار 0007 و0008 بعد 0006، فأصبح الفرق يحتوي تغييراتهما وفشل الاسكربت فعلًا (5 قيود جديدة بدل 3، و3 قيود محذوفة، و`ROLLBACK MISMATCH`). قُصر التطبيق على `f <= NEW` فرجع يمرّ. هذا إصلاح في أداة التحقق، لا في الترحيل.

### أسماء لم تُلمس عن قصد

إشارات نثرية إلى الرقم لا إلى المسار: `docs/reports/VISION-REVIEW.md` (أسطر 48، 51، 137، 139، 141، 152)، `docs/reports/VISION-review-notes.md` (72–87)، تعليقات `packages/db/scripts/import-cars-pass.mjs` (40، 80، 366)، وتعليق `apps/api/src/vehicles/vehicles.service.ts` (146). لا شيء منها يُنفَّذ أو يفتح ملفًا بالاسم، وكلها تقول «الترحيل 0006» كرقم. لو أراد المسؤول توحيد الأرقام في النثر أيضًا فهذا تعديل توثيقي منفصل.

لا يوجد أي سكربت rollback أو CI أو `verify-migrations.sh` في هذا الريبو يشير إلى الأسماء القديمة: البحث الشامل في `*.md *.ts *.tsx *.mjs *.js *.yml *.yaml *.sh` لم يجد غير ما في الجدول أعلاه.

## 5. التحقق

البيئة لا تحتوي خادم PostgreSQL: `postgresql-client-14` مثبّت فقط (`psql`, `pg_isready`)، ولا `initdb` ولا `pg_ctl` ولا خدمة على 5432. لذلك كل ما يلي جرى على **PGlite (Postgres مترجم إلى WASM)**، لا على خادم. هذا ليس خادمًا، ويُقال صريحًا.

### 5.1 اسكربتات التحقق الثلاثة — نجحت

```
node scripts/verify-migration-0006.mjs   → exit 0، ROLLBACK OK، PROJECTION OK
node scripts/verify-migration-0007.mjs   → exit 0، schema identical to the pre-0007 shape: YES
node scripts/verify-migration-0008.mjs   → exit 0، schema identical to the pre-0008 shape: YES
```

المخرجات الخام في `docs/evidence/migration-000{6,7,8}-verify.txt`.

### 5.2 `db:migrate` — نجح

الأمر الحقيقي `pnpm --filter @gap/db migrate:up` (أي `node-pg-migrate up -m migrations --migration-file-language sql --check-order false`) نُفّذ على قاعدة PGlite عبر بروتوكول Postgres السلكي (`@electric-sql/pglite-socket`). النتيجة: `Migrations complete!` وثمانية صفوف في `pgmigrations` بالترتيب الجديد:

```
0001_baseline_v1.3.1, 0002_auth_sessions_and_roles, 0003_spec_block_uniqueness,
0004_s04_enforcement, 0005_s04_fitment_consistency,
2026121101_vehicle_price_and_acceleration, 2026121102_model_year_nullable,
2026121103_car_row_uniqueness
```

### 5.3 `test:db` — أحمر قبل التسمية وبعدها، وبنفس النتيجة

`pnpm test:db` يعمل ويطبّق السلسلة، ثم:

```
3 declared test(s) produced no result row
constraint tests: 84/84 passed (expected 87)
exit 1
```

الثلاثة الناقصة هي اختبارات قاعدة «كتلة مواصفات واحدة» من 0003:

- `second config with the same spec block is rejected (0003)`
- `a different engine_configuration id with the same engine content is rejected (0003)`
- `a second configuration with no dimensions row is rejected (0003)`

السبب أن 0008 نفسه يزيل triggers الـ0003 (`trg_vehicle_configurations_spec_block` و`trg_dimensions_spec_block`) ويستبدلها بتفرّد على `trim_id`. أي أن هذه الثلاثة تسقط على الفرع الأساسي أيضًا. **أُعيد التشغيل على `origin/feat/vision-phase-a` بدون أي تسمية، والنتيجة مطابقة حرفيًا: 84/84 و«expected 87» وexit 1.** فالتسمية لم تغيّر نتيجة `test:db`؛ العطل موجود قبلها.

هذا يعني أن `test:db` **ليس أخضر** في هذا الفرع، ولم يكن أخضر قبل هذا الـPR. لم أُصلحه لأنه خارج نطاق «إعادة تسمية بلا تغيير سلوك»، ولأن إصلاحه يعني تعديل اختبار أو تعديل 0003/0008، وكلاهما قرار للمسؤول.

### 5.4 تحذير إعادة التشغيل — مُثبَت بالتجربة

أي قاعدة شغّلت الأسماء القديمة ستعتبر الأسماء الجديدة ترحيلات جديدة، لأن `pgmigrations` يسجّل الاسم. جرّبتها فعليًا: قاعدة طُبِّق عليها الفرع الأساسي (أسماء قديمة)، ثم نفس أمر `migrate:up` من الفرع المُعاد تسميته على نفس القاعدة:

```
phase 1 (old names): exit 0, 8 rows in pgmigrations
phase 2 (new names): exit 1
  error: column "price_amount" of relation "vehicle_configurations" already exists
  routine: check_for_column_name_collision
pgmigrations بعد المحاولة: الأسماء القديمة الثمانية فقط
```

إذن الفشل **صاخب** وليس صامتًا: 0006 يستخدم `ADD COLUMN` بلا `IF NOT EXISTS` فيفشل فورًا، و`node-pg-migrate` يلفّ كل ترحيل في معاملة فلا يُسجَّل شيء. لكن هذا يخصّ 0006 تحديدًا. أي قاعدة طبّقت 0007 أو 0008 فقط دون 0006 (حالة نظرية لكنها ممكنة لو شُغّلت ترحيلات مختارة يدويًا) لن تفشل عند 0006 بنفس الوضوح، لأن `ALTER COLUMN … DROP NOT NULL` و`DROP INDEX IF EXISTS` متكرّرة بأمان، بينما `ADD CONSTRAINT` غير المتكرّر هو ما سيفشل. الحكم العملي: قبل أي دمج، اقرأ `select name from pgmigrations order by id` على كل قاعدة تحتفظ بها.

فرق إضافي: `packages/db/src/migrate.ts` (المستخدم في `test:db`) يعمل بـ`checkOrder: true`، فسيشتكي على قاعدة تحمل الأسماء القديمة بدلًا من إعادة التطبيق. أما أمر الـCLI في `packages/db/package.json` ففيه `--check-order false`، وهو المسار الذي أعدّ التطبيق في التجربة أعلاه.

## 6. ما لم يُحلّ: نفس الكائن بتعريفين

هذا ما قاله تقرير #155 ولم تعالجه إعادة التسمية، ولم أحاول معالجته هنا:

1. **إسقاط `NOT NULL` مرتين على نفس الأعمدة.** `2026121102_model_year_nullable.sql` (كان 0007) و`0006_catalogue_thin_rows.sql` (على `fix/phase1-ops-evidence` و`feat/password-reset`) كلاهما يزيل `NOT NULL` عن `production_years.model_year` و`generations.start_year` و`trims.name`.
2. **نفس اسم الفهرس بتعريفين.** كلاهما يعيد بناء `uq_production_year`: هذا الفرع على `coalesce(model_year, 0)`، والآخر على الأعمدة المجرّدة. الاسم واحد، فالذي يعمل أخيرًا يفوز ويلغي نية الآخر بلا صوت.
3. **السعر بشكلين.** `2026121101_vehicle_price_and_acceleration.sql` يضيف `price_amount` / `price_currency` / `price_type` إلى `vehicle_configurations`، و`0006_catalogue_thin_rows.sql` ينشئ جدول `vehicle_prices` الذي يمدّه `0012_price_starting.sql` بـ`is_starting`. بعد الدمج الاثنان موجودان، والتطبيق يجب أن يُقال له أيّهما يقرأ.

هذه تحتاج قرارًا من المسؤول: أي الشكلين يبقى. لا شيء منها تغيّر في هذا الـPR.

## 7. القيود التي التُزمت

لا push على `main`، لا merge، لا deploy، لا tag، لا `--force`، لا سرّ في أي ملف، ولا تعديل على محتوى أي ترحيل (بايت ببايت، مُثبت في القسم 2).
