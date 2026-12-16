# 02 — تشغيل المشروع محليًا

**كل أمر هنا شُغّل فعليًا عند `5499487` في 2026-12-08، والنتائج المكتوبة هي مخرجاته الحقيقية** (ما عدا ما هو موسوم بـ«لم أشغّله»).

## 1. المتطلبات

| المتطلب    | النسخة   | ملاحظة                                                  |
| ---------- | -------- | ------------------------------------------------------- |
| Node       | `>= 22`  | شُغّل هنا على `v22.23.5`                                  |
| pnpm       | `10.9.0` | `corepack enable` يثبّت النسخة المثبَّتة في `package.json` |
| PostgreSQL | **16**   | إما `docker compose up -d` أو أي خادم PostgreSQL 16     |
| Redis      | 7        | اختياري: بدونه اختبار واحد يُتخطّى (redis rate-limit)     |
| Docker     | اختياري  | يُستخدم لقاعدة البيانات فقط، وليس لنشر التطبيق           |

`pnpm doctor` يفحص الجهاز ويقول ما ينقص (Node, pnpm, docker, `.env`, قاعدة البيانات…).

## 2. الخطوات

```bash
git clone https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform
cd global-automotive-platform
corepack enable
cp .env.example .env
# ضع سرًا حقيقيًا في .env (32 حرفًا على الأقل، ولا يبدأ بـ change-me):
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
pnpm install --frozen-lockfile
docker compose up -d              # أو وجّه DATABASE_URL إلى PostgreSQL 16 عندك
set -a; . ./.env; set +a
pnpm db:migrate:deploy
pnpm db:seed
CREATE_USER_PASSWORD='اختر-12-حرفًا-على-الأقل' pnpm --filter @gap/api create-user -- you@example.com admin
```

ثم في نافذتين (كلتاهما بعد تحميل `.env`):

```bash
pnpm --filter @gap/api dev     # http://localhost:4000  و  /docs
pnpm --filter @gap/web dev     # http://localhost:3000/ar  و  /en
```

## 3. المخرجات المتوقعة (نتائج حقيقية من هذا التشغيل)

| الفحص       | الأمر                            | النتيجة الفعلية                                                   |
| ----------- | -------------------------------- | ----------------------------------------------------------------- |
| تثبيت       | `pnpm install --frozen-lockfile` | `Done in 13s`                                                     |
| ترحيلات     | `pnpm db:migrate:deploy`         | `Migrations complete!` (5 ترحيلات)                                |
| بذرة        | `pnpm db:seed`                   | `seeded vehicles: 5`                                              |
| صحة الـAPI  | `curl localhost:4000/health`     | `{"status":"ok","database":"up","build":"dev","uptimeSeconds":2}` |
| Swagger     | `http://localhost:4000/docs`     | 18 مسارًا (وليس 16 كما تقول `docs/ops/local-setup.md`)             |
| بناء الـAPI | `pnpm --filter @gap/api build`   | exit 0                                                            |
| بناء الويب  | `pnpm --filter @gap/web build`   | exit 0، 20 مسارًا، `First Load JS shared` = 103 kB                 |

## 4. تشغيل PostgreSQL 16 بدون Docker

على جهاز فيه `postgresql-client` فقط (كما كان هنا)، شُغّل خادم PostgreSQL **16.2** من حزمة Python جاهزة، ثم:

```bash
# النسخة المستخدمة هنا: PostgreSQL 16.2 على منفذ 5433
psql "postgresql://gap:gap_ci_only@127.0.0.1:5433/gap_dev" -c 'select version();'
export DATABASE_URL="postgresql://gap:gap_ci_only@127.0.0.1:5433/gap_dev"
pnpm db:migrate:deploy && pnpm test:db
```

هذه طريقة جهازي، وليست جزءًا من الريبو. أي PostgreSQL 16 عادي يعمل بنفس الأوامر.

## 5. التشغيل الكامل لبوابات CI محليًا

`tools/ci/local-gate.sh` يشغّل نفس أوامر الـCI بترتيبها:

```bash
tools/ci/local-gate.sh fast      # جودة + بيانات + قاعدة بيانات (حوالي دقيقة)
tools/ci/local-gate.sh api web   # مراحل مختارة
tools/ci/local-gate.sh           # الكل: quality dataset database api web a11y e2e
```

**قيد معروف في هذا السكربت:** قيم `PG_BIN` و`DATABASE_URL` الافتراضية داخله تشير إلى مسار حزمة PostgreSQL جاهزة على الجهاز الذي كُتب عليه (`.../pgserver/pginstall/bin` و منفذ `54329`). على جهاز آخر يجب تمريرها:

```bash
PG_BIN=/usr/lib/postgresql/16/bin DATABASE_URL=postgresql://gap:...@localhost:5432/gap_dev tools/ci/local-gate.sh fast
```

وهو نفسه يذكر ما لا يستطيع تغطيته: حاوية `redis:7` (فيُفشل اختبار `rate-limit-redis.spec.ts`)، ووظيفة `compose` (تحتاج محرّك حاويات)، وأرقام Lighthouse المحلية ليست أرقام CI.

## 6. أخطاء شائعة وحلولها

| العَرَض                                                                       | السبب                                           | الحل                                                             |
| --------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------- |
| `ECONNREFUSED 127.0.0.1:5432`                                               | لا يوجد PostgreSQL يعمل                         | `docker compose up -d` أو وجّه `DATABASE_URL`                     |
| `JWT_ACCESS_SECRET must be set to a random value of at least 32 characters` | `.env` غير محمّل أو السر قصير/يبدأ بـ`change-me` | `set -a; . ./.env; set +a` في نفس الصدفة                         |
| `phase gate: GAP_PHASE=private refuses a production origin`                 | `WEB_ORIGIN` ليس localhost في المرحلة الخاصة    | اجعل الأصل localhost، أو انتقل للمرحلة العامة بشروطها (القسم 14) |
| الـAPI يعمل وصفحة السيارات فارغة                                            | الـAPI متوقف أو `API_URL` خطأ                   | `curl localhost:4000/health` ثم صحّح `API_URL`                    |
| المنفذ مشغول                                                                | عملية أخرى على 3000/4000                        | أوقفها أو غيّر `API_PORT`                                         |

## 7. ما لم أشغّله هنا ولماذا

- **Playwright e2e**: لا متصفحات مثبَّتة (`playwright install --with-deps chromium webkit` مطلوب). مغطّى في وظيفة `admin-e2e` بالـCI.
- **axe** و**Lighthouse**: يحتاجان تشغيل API + web معًا وخادم Storybook؛ مغطّيان في وظيفة `a11y-lighthouse`.
- **بناء Storybook**: لم يُشغَّل هنا؛ مغطّى في `web-build`.

## 8. تشغيل الواجهة أمام مستخدم إداري

لإنشاء مستخدم إداري بذرة اختبارية (كما يفعل الـCI في وظيفة e2e):

```bash
SEED_TEST_PASSWORD=... node apps/api/scripts/seed-test-users.mjs
```

ولإنشاء مستخدم يدويًا:

```bash
CREATE_USER_PASSWORD='...' pnpm --filter @gap/api create-user -- you@example.com admin
```
