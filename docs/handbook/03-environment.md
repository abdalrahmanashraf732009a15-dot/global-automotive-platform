# 03 — إعدادات البيئة

**المصدر:** `apps/api/src/config/env.ts` (قراءة وقت الإقلاع مع تحقق صارم)، و`apps/web/scripts/check-phase.mjs`، و`apps/web/next.config.ts`، و`.env.example`.
**مُتحقَّق عند `5499487`.**

## 1. متغيّرات الـAPI

| المتغيّر                         | الافتراضي في الكود                                                  | التحقق                                                      | ماذا يفعل                                                          |
| ------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------ |
| `JWT_ACCESS_SECRET`             | **لا يوجد افتراضي**                                                 | إلزامي، ≥ 32 حرفًا، ولا يبدأ بـ`change-me` وإلا يرفض الإقلاع | توقيع access token                                                 |
| `DATABASE_URL`                  | `postgresql://gap:localdev_throwaway_7b3e91@localhost:5432/gap_dev` | في `NODE_ENV=production` **إلزامي** وإلا رفض إقلاع          | اتصال PostgreSQL                                                   |
| `API_PORT`                      | `4000`                                                              | —                                                           | منفذ الـAPI                                                        |
| `WEB_ORIGIN`                    | `http://localhost:3000`                                             | قائمة مفصولة بفواصل                                         | أصل CORS + بوابة المرحلة                                           |
| `COOKIE_SECURE`                 | `true` (أي قيمة غير `false` تعني true)                              | —                                                           | علم `Secure` على كوكي refresh                                      |
| `RATE_LIMIT_PER_MINUTE`         | `60`                                                                | —                                                           | الحد الافتراضي لكل عميل                                            |
| `AUTH_RATE_LIMIT_PER_MINUTE`    | `10`                                                                | عدد صحيح ≥ 1                                                | حد أقسى على `/auth/*`                                              |
| `REDIS_URL`                     | غير مضبوط = مخزن في الذاكرة                                         | —                                                           | عند ضبطه تصبح العدادات مشتركة بين النسخ                            |
| `RATE_LIMIT_ON_STORE_ERROR`     | غير مضبوط = سياسة حسب المسار (open للعام، closed لـ`/auth/*`)       | `open` أو `closed` فقط                                      | سلوك الحد عند فشل Redis                                            |
| `TRUST_PROXY_HOPS`              | `0`                                                                 | عدد صحيح 0–5                                                | عدد الوسطاء الموثوقين؛ مع `NODE_ENV=production` و0 يُسجَّل تحذير صريح |
| `MEDIA_DIR`                     | `./.media`                                                          | —                                                           | جذر تخزين الصور على القرص                                          |
| `MEDIA_MAX_BYTES`               | `10485760` (10 MB، موسوم **PROPOSED** غير معتمد من المالك)          | عدد صحيح ≥ 1024                                             | أقصى حجم رفع                                                       |
| `BUILD_SHA`                     | `dev`                                                               | —                                                           | يظهر في `/health`                                                  |
| `LOG_LEVEL`                     | `info`                                                              | —                                                           | مستوى pino                                                         |
| `GAP_PHASE`                     | `private`                                                           | `private` أو `public` فقط                                   | بوابة المرحلة                                                      |
| `GAP_LICENSED_ASSETS_CONFIRMED` | غير مضبوط                                                           | `true` مطلوب للمرحلة العامة                                 | تأكيد المالك أن الأصول المرخّصة حلت محل placeholders                |

ثوابت غير قابلة للضبط من البيئة (مكتوبة في الكود): access token **15 دقيقة**، refresh **30 يومًا**، وكوكي refresh بمسار `/auth` فقط.

## 2. متغيّرات تطبيق الويب

| المتغيّر                                       | تُقرأ في                                     | ملاحظة                                                                    |
| --------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------- |
| `API_URL`                                     | `apps/web/src/lib/api.ts`, `server-auth.ts` | عنوان الـAPI من جهة الخادم (افتراضي `http://localhost:4000`)              |
| `COOKIE_SECURE`                               | `server-auth.ts`                            | يغلب على سلوك الإنتاج ليعمل تسجيل الدخول على http محليًا                   |
| `GAP_PHASE`                                   | `check-phase.mjs` (prebuild/prestart)       | نفس قاعدة الـAPI                                                          |
| `WEB_ORIGIN` و`NEXT_PUBLIC_SITE_URL`          | `check-phase.mjs`                           | يُجمعان معًا للتحقق من الأصول                                               |
| `GAP_BUILD_SHA` / `NEXT_PUBLIC_GAP_BUILD_SHA` | `next.config.ts`                            | إن غاب الأول يُقرأ من `git rev-parse HEAD`؛ يُرسل كترويسة `x-gap-build-sha` |
| `GAP_DATA_DIR`                                | `completeness.ts`                           | مسار مجلد `data` عند بناء الويب (افتراضيًا يُبحث عنه صعودًا)                 |

## 3. متغيّرات الأدوات والاختبارات (وليست للإنتاج)

`TEST_DATABASE_URL`/`TEST_DATABASE_NAME`, `TEST_REDIS_URL`, `SEED_TEST_PASSWORD`, `SEED_ADMIN_EMAIL`, `CHROME_PATH`, `AXE_JSON_OUT`, `WEB_BASE`, `STORYBOOK`, `PG_DUMP`, `PG_RESTORE`, `PR_HEAD_SHA`, `GITHUB_STEP_SUMMARY`, `RUNS`, `ROUTES`, `MODELS`, `LODS`, `PROFILE`, `OUT`, `BASE`, `PERF_SECONDS`, `STUDIO_MODEL_ID`, `RUNNER_NAME`.

## 4. فجوات حقيقية في ملف `.env.example`

`.env.example` يحتوي **سبعة** متغيّرات فقط: `DATABASE_URL`, `REDIS_URL`, `API_PORT`, `WEB_ORIGIN`, `NEXT_PUBLIC_API_URL`, `JWT_ACCESS_SECRET`, `COOKIE_SECURE`.

1. **`NEXT_PUBLIC_API_URL` غير مقروء في أي كود.** البحث في `apps/` و`tools/` لا يجد له أي استخدام؛ الويب يقرأ `API_URL` من جهة الخادم. فهو متغيّر ميت، و`API_URL` الحقيقي غير مذكور في الملف.
2. **ناقصة من الملف** وكلها مقروءة في الكود: `AUTH_RATE_LIMIT_PER_MINUTE`, `RATE_LIMIT_PER_MINUTE`, `RATE_LIMIT_ON_STORE_ERROR`, `TRUST_PROXY_HOPS`, `MEDIA_DIR`, `MEDIA_MAX_BYTES`, `LOG_LEVEL`, `BUILD_SHA`, `GAP_PHASE`, `GAP_LICENSED_ASSETS_CONFIRMED`, `API_URL`, `GAP_DATA_DIR`.

هذا لا يمنع التشغيل (الافتراضات في الكود تعمل محليًا)، لكنه يمنع مطوّرًا جديدًا من معرفة الخيارات الموجودة. **أُصلح في PR #95 (غير مدموج)**: الملف صار يضم كل اسم يقرأه الكود، وحُذف `NEXT_PUBLIC_API_URL` منه. القسم 13 (R15) يحفظ السجل.

## 5. الأسرار

- `.env` مستثنى في `.gitignore`، ولا يوجد أي سر في الشجرة (`docs/evidence/s03-security-scans.md` يسجّل فحص تاريخ كامل نظيف، وأُعيد بعد تحويل الريبو إلى عام في 2026-12-04).
- السجلات تُخفي: `authorization`, `cookie`, `set-cookie`, جسم الطلب، `token`/`signature`/`sig` في الـquery، وأي `password`/`refreshToken`/`accessToken` (قائمة `REDACT_PATHS` في `apps/api/src/common/logger.ts`).
- لا تضع أي سر في متغيّر يبدأ بـ`NEXT_PUBLIC_`؛ كل ما بهذه البادئة يُحقن في حزمة المتصفح.

## 6. سلوك البوابة عند الإقلاع (مُتحقَّق)

`pnpm check:phase` عند `5499487` → `phase gate: ok (GAP_PHASE=private, localhost only)`.
و`/health` بعد التشغيل المحلي → `{"status":"ok","database":"up","build":"dev","uptimeSeconds":2}` (أي أن `BUILD_SHA` غير مضبوط محليًا فيظهر `dev`).
