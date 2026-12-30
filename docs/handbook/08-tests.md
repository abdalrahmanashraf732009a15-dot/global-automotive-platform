# 08 — تشغيل الاختبارات

**مُتحقَّق عند `5499487`، 2026-12-08.** هذا القسم يفرّق بين ما شغّلته هنا فعلًا وما يعمل في الـCI فقط.

## 1. خريطة الاختبارات

| الطبقة                | الملفات                                                         |                                  العدد | تحتاج قاعدة بيانات؟             | أين تعمل  |
| --------------------- | --------------------------------------------------------------- | -------------------------------------: | ------------------------------- | --------- |
| اختبارات Node للويب   | `apps/web/scripts/*.test.mjs`                                   | 10 ملفات / **67** اختبارًا في 4 مجموعات | لا                              | محلي + CI |
| اختبارات قيود القاعدة | `packages/db/tests/constraint_tests.sql` عبر `test:constraints` |                              **87/87** | نعم (PostgreSQL 16)             | محلي + CI |
| تراجع الترحيلات       | `packages/db/src/test-rollback.ts`                              |                                4 مراحل | نعم                             | محلي + CI |
| البذرة                | `packages/db/src/test-seed.ts`                                  |                             **7** فحوص | نعم                             | محلي + CI |
| نسخ/استعادة           | `packages/db/src/test-backup-restore.ts`                        |                         مقارنة كل جدول | نعم + `pg_dump`/`pg_restore` 16 | محلي + CI |
| API (Jest + تغطية)    | `apps/api/test/*.spec.ts`                                       |              13 ملفًا / **112** اختبارًا | نعم + Redis لاختبار واحد        | محلي + CI |
| e2e (Playwright)      | `apps/web/e2e/*.spec.ts`                                        |       6 ملفات، مشروعا chromium وwebkit | نعم + متصفحات                   | CI        |
| إتاحة (axe)           | `apps/web/scripts/axe.mjs`                                      |       صفحات التطبيق + كل قصص Storybook | نعم + web + Storybook           | CI        |
| أداء (Lighthouse)     | `apps/web/scripts/lighthouse-ci.mjs`                            |                8 مسارات × **5** قراءات | نعم + web + Chrome              | CI        |
| بيانات (Python)       | `tools/dataset/*.py`                                            |                               7 بوابات | لا                              | محلي + CI |

حد التغطية للـAPI: **80%** على statements وbranches وfunctions وlines (`apps/api/jest.config.cjs`). لا تخفيض.

## 2. نتائج التشغيل الفعلي هنا (2026-12-08)

```
node tools/3d/verify-lods.mjs                  exit 0  → كل حدود LOD داخل السماحية
pnpm build:real-device --check                 exit 0  → 601442 bytes، sha256 36043856ce7e…
pnpm lint                                      exit 0
pnpm format:check                              exit 0  → All matched files use Prettier code style!
pnpm typecheck                                 exit 0  → api + web Done
pnpm check:licenses                            exit 0  → scanned 51 asset files; 56 paths; PASS
pnpm check:bidi                                exit 0  → 12 حالة اختبار ذاتي، 0 مخالفة، 2 ملف رسائل
pnpm check:phase                               exit 0  → phase gate: ok (GAP_PHASE=private, localhost only)
pnpm test:i18n                                 exit 0  → tests 2, pass 2
pnpm test:phase                                exit 0  → tests 12, pass 12
pnpm --filter @gap/web test:unit               exit 0  → tests 48, pass 48
pnpm test:i18n-render                          exit 0  → tests 5, pass 5
```

قاعدة البيانات (PostgreSQL **16.2**):

```
pnpm db:migrate:deploy            exit 0  → Migrations complete! (5 ترحيلات)
pnpm test:db                      exit 0  → constraint tests: 87/87 passed (expected 87)
pnpm db:rollback:test             exit 0  → 65 tables, fingerprint 2603d48506b5f75b (نفسه في الاتجاهين)
pnpm --filter @gap/db test:seed   exit 0  → 7/7 PASS (بما فيها «إعادة البذرة لا تضيف شيئًا»)
pnpm db:seed                      exit 0  → seeded vehicles: 5
pnpm --filter @gap/db test:backup-restore  exit 0  → 64 tables, 86 rows, نفس البصمات
pnpm db:types                     exit 0  → 64 tables + 1 view، ولا انحراف في الملف المولَّد
```

الـAPI:

```
pnpm --filter @gap/api test       exit 0
  Test Suites: 13 passed, 13 total
  Tests:       1 skipped, 111 passed, 112 total
  Coverage:    statements 96.69% | branches 86.71% | functions 89.80% | lines 97.55%
pnpm --filter @gap/api build      exit 0
pnpm --filter @gap/web build      exit 0  → 20 route, First Load JS shared 103 kB
```

بيانات السيارات:

```
python3 tools/dataset/validate.py --baseline   → flagged 82, matches the committed baseline
python3 tools/dataset/invariants.py            → ok (35 models, 82 rows, 1318 values, 0 without a source)
python3 tools/dataset/quality_selftest.py      → ok (7 error classes + name collision + duplicate + clean exit)
python3 tools/dataset/quality.py               → 0 أخطاء، 3 بنود مراجعة
python3 tools/dataset/rowcounts.py --check     → parsed=148 named=139 spec_blocks=91 pre_d3=99 final=82
python3 tools/dataset/test_rowcounts.py        → 3/3 negative-test cases passed
python3 tools/dataset/dedupe.py --check        → merges: 17, refused: 0, models changed: 9, rows now: 76
```

الاختبار الوحيد المتخطّى: `rate-limit-redis.spec.ts` — يحتاج Redis حقيقيًا (`TEST_REDIS_URL`). بدونه يُتخطّى، وفي تشغيل `tools/ci/local-gate.sh` بلا Redis يُفشل السكربت كما ينص تعليقه.

## 3. ما لم أشغّله هنا، ولماذا

| ما                        | السبب                                                         | من يغطيه                |
| ------------------------- | ------------------------------------------------------------- | ----------------------- |
| Playwright e2e (6 ملفات)  | لا متصفحات مثبَّتة (`playwright install chromium webkit` مطلوب) | وظيفة `admin-e2e`       |
| axe                       | يحتاج web + Storybook يعملان                                  | وظيفة `a11y-lighthouse` |
| Lighthouse (8 مسارات × 5) | يحتاج API + web + Chrome، وتشغيله يستغرق دقائق                | وظيفة `a11y-lighthouse` |
| بناء Storybook            | لم أشغّله                                                      | وظيفة `web-build`       |
| وظيفة `compose`           | تحتاج محرّك حاويات (لا يوجد هنا)                               | وظيفة `compose`         |

## 4. الأوامر المفيدة

```bash
pnpm verify                     # lint + format:check + typecheck + test + check:licenses
pnpm test                       # = اختبارات الـAPI فقط (لا توجد اختبارات "test" في بقية الحزم)
pnpm test:db                    # 87 اختبار قيد
pnpm db:rollback:test
pnpm --filter @gap/db test:seed
pnpm --filter @gap/db test:backup-restore     # يحتاج PG_DUMP/PG_RESTORE من إصدار 16
pnpm db:types                   # يولّد الأنواع ويحذف القاعدة المؤقتة
pnpm test:unit                  # لا يوجد؛ استخدم pnpm --filter @gap/web test:unit (48)
pnpm test:phase && pnpm test:i18n && pnpm test:i18n-render
pnpm check:bidi && pnpm check:phase && pnpm check:licenses
node tools/3d/verify-lods.mjs
pnpm build:real-device --check
tools/ci/local-gate.sh fast     # كل ما سبق بترتيب CI
```

**تنبيه:** `pnpm verify` يشغّل `pnpm test` أي اختبارات الـAPI، وهي تحتاج قاعدة بيانات. بلا قاعدة بيانات سيفشل عند `global-setup.ts` بـ`ECONNREFUSED`. هذا ليس عيبًا في الاختبار، بل يعني أن «verify» تحتاج بيئة كاملة.

## 5. الاختبارات حسب الملف (لمن يريد تعديل شيء)

| ملف                                                                                                                                                                                           | يغطي                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `apps/api/test/vehicles.spec.ts`                                                                                                                                                              | القائمة، الترقيم، الفلاتر، 404                        |
| `apps/api/test/auth.spec.ts`                                                                                                                                                                  | login/refresh/logout، التدوير، إعادة استخدام التوكن   |
| `apps/api/test/security.spec.ts`                                                                                                                                                              | الأسرار لا تظهر في السجلات، الترويسات، CORS           |
| `apps/api/test/media-upload.spec.ts`                                                                                                                                                          | رفع صورة + ترخيص + إلغاء                              |
| `apps/api/test/admin.spec.ts`                                                                                                                                                                 | إدارة المستخدمين والأدوار والإشراف                    |
| `apps/api/test/builds-compare.spec.ts`                                                                                                                                                        | مقارنة بناءين والصلاحيات                              |
| `apps/api/test/camera-presets.spec.ts`                                                                                                                                                        | زوايا الكاميرا                                        |
| `apps/api/test/contract.spec.ts`                                                                                                                                                              | تطابق الردود مع الـOpenAPI                            |
| `apps/api/test/phase.spec.ts`                                                                                                                                                                 | بوابة المرحلة                                         |
| `apps/api/test/rate-limit-*.spec.ts`                                                                                                                                                          | حدود المعدّل (ذاكرة + Redis)                           |
| `apps/api/test/health.spec.ts`, `unit.spec.ts`                                                                                                                                                | الصحة ودوال مساعدة                                    |
| `apps/web/e2e/admin.spec.ts`                                                                                                                                                                  | لوحة الإدارة + axe AR/EN                              |
| `apps/web/e2e/public.spec.ts`                                                                                                                                                                 | الصفحات العامة                                        |
| `apps/web/e2e/studio*.spec.ts` (4 ملفات)                                                                                                                                                      | الاستوديو، البديل الاحتياطي، بوابة الإطلاق، سياسة LOD |
| `apps/web/scripts/lod-policy.test.mjs`, `completeness.test.mjs`, `car-filter.test.mjs`, `asset-manifest.test.mjs`, `lighthouse-format.test.mjs`, `run-stats.test.mjs`, `run-measure.test.mjs` | 48 اختبار وحدة                                        |
| `apps/web/scripts/check-phase.test.mjs`                                                                                                                                                       | 12 اختبار بوابة المرحلة                               |
| `apps/web/scripts/messages-placeholders.test.mjs`, `messages-render.test.mjs`                                                                                                                 | 2 + 5 لسلامة رسائل الترجمة                            |

## 6. أرقام قديمة في تسميات الـCI (تُقرأ كأرقام حقيقية)

| التسمية في `.github/workflows/ci.yml`           | الصحيح عند `5499487`                                                                   |
| ----------------------------------------------- | -------------------------------------------------------------------------------------- |
| `Database (migrations, 76 constraint tests, …)` | **87** اختبار قيد. اسم الوظيفة يبقى كما هو، والصحيح في اسم الخطوة                      |
| `Row counts add up (142 -> 133 -> 93 -> 76)`    | **148 -> 139 -> 91 -> 99 -> 82**                                                       |
| `Lighthouse CI (mobile, median of 3)`           | خمس قراءات، وسيط الخمس (انظر القسم 09). اسم الوظيفة يبقى كما هو، والصحيح في اسم الخطوة |

هذه تسميات فقط، ولا تغيّر ما يُنفَّذ فعلًا؛ لكنها مضلِّلة لقارئ يعتمد على اسم الوظيفة. **PR #95 (غير مدموج) صحّح اسم الخطوة والتوثيق، ولم يغيّر أي اسم وظيفة.** السبب: اسم الوظيفة هو اسم فحص حالة مطلوب في حماية الفرع، وتغييره قد يترك `main` ينتظر فحصًا غير موجود ويوقف كل الـPRs التي بعده، ولا أحد في هذا العمل يملك قراءة حماية الفرع (`403` على `GET /branches/main/protection`) ولا توجد rulesets، فلا يمكن تحديث قائمة الفحوص في نفس التغيير. لذلك يبقى `76 constraint tests` و`median of 3` في اسمَي الوظيفتين، والصحيح يُقرأ من اسم الخطوة (`constraint tests (…)`، و«Lighthouse CI (mobile, five runs per URL, median of 5, every run counted…)») ومن `apps/web/lighthouse.config.json` ومن هذا القسم. ومعها صار الـCI يفحص انحراف `docs/api/openapi.json`.
