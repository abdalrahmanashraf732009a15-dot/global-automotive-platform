# 01 — بنية النظام

**مُتحقَّق عند `main` = `5499487`، 2026-12-08.** كل ما في هذا القسم مقروء من شجرة الريبو أو ناتج أمر مذكور.

## 1. الشكل العام

مستودع واحد (monorepo) بـ pnpm workspaces، وفيه خمس حزم:

| المسار            | ما هو                                                                         | التقنية (من `package.json`)                                                |
| ----------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `apps/web`        | تطبيق الويب: عربي RTL افتراضيًا + إنجليزي، صفحة استوديو 3D                     | Next.js `^15.1.0`، React `^19.0.0`، `next-intl ^4.9.2`، `three ^0.170.0`   |
| `apps/api`        | خدمة الـAPI                                                                   | NestJS (`@nestjs/core`, `@nestjs/swagger`)، `pino` للسجلات، `pg`، `argon2` |
| `packages/db`     | الترحيلات، البذرة، اختبارات القيود، أنواع TypeScript المولَّدة                  | `node-pg-migrate`، `tsx`، `kysely-codegen`                                 |
| `packages/ui`     | مكوّنات التصميم + Storybook                                                    | —                                                                          |
| `packages/config` | `tsconfig` مشترك + `color_palette.json`                                       | —                                                                          |
| `data/`           | مجموعة بيانات السيارات الرسمية (ملفات JSON + تصدير)                           | أدوات Python في `tools/dataset`                                            |
| `tools/`          | أدوات: `3d`, `ci`, `dataset`, `i18n`, `licenses`, `real-device`, `doctor.mjs` | Node وPython                                                               |

المدير: `pnpm@10.9.0`، Node `>= 22` (`package.json` → `engines`).

## 2. المكوّنات وقت التشغيل

| المكوّن              | المنفذ الافتراضي  | ملاحظة                                                                                |
| ------------------- | ----------------- | ------------------------------------------------------------------------------------- |
| `apps/web` (Next)   | 3000              | `next dev -p 3000` / `next start -p 3000`                                             |
| `apps/api` (NestJS) | 4000 (`API_PORT`) | Swagger على `/docs` و`/docs-json`                                                     |
| PostgreSQL 16       | 5432              | عبر `docker-compose.yml` أو أي خادم PostgreSQL 16                                     |
| Redis 7             | 6379              | اختياري: عند ضبط `REDIS_URL` تصبح حدود المعدّل مشتركة بين النسخ؛ بدونه الذاكرة المحلية |

## 3. مسار الطلب

```
متصفح
  ├─ صفحات SSR/SSG (apps/web, App Router, [locale])  ── fetch ──►  API (NestJS)
  │                                                                 │
  └─ /api/* (route handlers داخل Next)  ── fetch + كوكيز ──────────┤
                                                                    ▼
                                                          PostgreSQL 16
```

- صفحات الويب تقرأ عبر `apps/web/src/lib/api.ts` من `API_URL` (افتراضيًا `http://localhost:4000`) مع `revalidate: 60`.
- مسارات `/api/auth/*` و`/api/builds/*` و`/api/studio/*` و`/api/admin/*` في Next هي route handlers تمرّر إلى الـAPI وتحمل كوكيز الجلسة (`HttpOnly`): `gap_access` (path=/) و`gap_rt` (path=/api/auth).
- الـAPI نفسه يخدم CORS لأصل `WEB_ORIGIN` مع `credentials: true`.

## 4. طبقات الـAPI

`AppModule.register(cfg)` يبني الوحدات التالية (من `apps/api/src`):

| الوحدة                              | الحالة                                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------------------------- |
| `health`                            | يعمل: `GET /health` + ping لقاعدة البيانات + `build` sha                                 |
| `vehicles`                          | يعمل: قراءة فقط (قائمة + تفصيل)                                                          |
| `auth`                              | يعمل: login / refresh / logout مع تدوير refresh                                          |
| `users`                             | يعمل: `GET /users/me`                                                                    |
| `builds`                            | يعمل: قراءة فقط لمقارنة بناءين                                                           |
| `studio` (camera presets)           | يعمل: قراءة                                                                              |
| `media`                             | يعمل: رفع صورة + سجل ترخيص + إلغاء ترخيص                                                 |
| `admin`                             | يعمل جزئيًا: مستخدمون/أدوار/إبطال جلسات + إشراف على المنشورات والتعليقات فقط              |
| `marketplace`, `parts`, `community` | **وحدات فارغة** بنص تعليقها: «Intentionally has no controllers or providers in Stage 02» |

## 5. طبقة الويب (المسارات المبنية فعلًا)

`pnpm --filter @gap/web build` عند `5499487` أنتج 20 مسارًا:

```
○ /_not-found            ● /[locale]                 ƒ /[locale]/[...rest]
● /[locale]/admin        ● /[locale]/admin/moderation ● /[locale]/admin/parts
● /[locale]/admin/users  ● /[locale]/cars            ● /[locale]/cars/[id]
● /[locale]/login        ● /[locale]/studio          ● /[locale]/studio/compare
● /[locale]/studio/measure
ƒ /api/admin/[...path]   ƒ /api/auth/login           ƒ /api/auth/logout
ƒ /api/builds/[...path]  ƒ /api/studio/[...path]
○ /icon.svg              ○ /robots.txt
```

`ƒ Middleware` = 52 kB، و`First Load JS shared by all` = 103 kB.

`apps/web/src/middleware.ts` يشغّل توجيه `next-intl` (اللغتان `ar` و`en`، `ar` هي الافتراضية) ولا يغطي `api` ولا `_next` ولا الملفات ذات الامتداد.

## 6. بوابة المرحلة (Phase gate)

`apps/api/src/config/phase.ts` + `apps/web/scripts/check-phase.mjs` (يُشغَّل في `prebuild` و`prestart`):

- `GAP_PHASE=private` (الافتراضي): يرفض أي أصل (origin) غير localhost، ويشتغل الآن على `http://localhost:3000`.
- `GAP_PHASE=public`: يرفض الإقلاع حتى يتحقق: `GAP_LICENSED_ASSETS_CONFIRMED=true`، وأصول https حقيقية غير localhost.
- `NODE_ENV=production` بدون `GAP_PHASE` = رفض الإقلاع (لا تخمين).

هذه البوابة تعمل: `pnpm check:phase` هنا أعطى `phase gate: ok (GAP_PHASE=private, localhost only)`.

## 7. مكوّنات البناء والجودة

- `.github/workflows/ci.yml` وحده، وفيه **8 وظائف**: `quality`, `dataset`, `database`, `api`, `web-build`, `a11y-lighthouse`, `admin-e2e`, `compose`.
- لا يوجد أي ملف `Dockerfile` في الريبو (`find` على كل الشجرة). `docker-compose.yml` يخص قاعدة البيانات وRedis محليًا فقط، لا نشر التطبيق.
- **لا يوجد أي وظيفة نشر** (deploy) في الـCI، ولا `render.yaml` على `main` (يوجد فقط على فرع قديم `deploy/free-preview`).

## 8. أين تعيش البيانات

| البيانات                                    | المكان                                                 | هل تدخل قاعدة البيانات؟                                                |
| ------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------- |
| كتالوج العرض الحالي (5 سيارات)              | `packages/db/seed/vehicles.json`                       | نعم، عبر `pnpm db:seed`                                                |
| مجموعة البيانات الرسمية (35 موديل / 82 صفًا) | `data/vehicles/**/*.json` + `data/export/*`            | **لا** على `main` — المُستورِد موجود على PR #86 ولم يُدمج (القسم 05)      |
| الأصول ثلاثية الأبعاد                       | `apps/web/public/models/*.glb` + `asset_manifest.json` | لا                                                                     |
| سجلات الترخيص                               | `docs/licenses/*.json`                                 | جزئيًا: `asset_licenses` جدول، لكن جدول الملفات هو مصدر الحقيقة للبوابة |
| الصور والخطوط                               | `apps/web/public/**`                                   | لا                                                                     |

## 9. ما لا يوجد في البنية (مهم للمطوّر الجديد)

- لا طبقة تخزين كائنات: التخزين المحلي `LocalDiskDriver` فقط (`MEDIA_DIR`, افتراضي `./.media`).
- لا خدمة بريد أو إشعارات مستخدمة: جدول `notifications` موجود، ولا كود يكتب فيه.
- لا طابور مهام أو جدولة داخل التطبيق.
- لا تجميع سجلات مركزي ولا تتبّع (القسم 11).
