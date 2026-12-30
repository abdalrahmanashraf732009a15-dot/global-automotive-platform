# 07 — واجهات API الأساسية

**مُتحقَّق عند `5499487`.** المصدر: `apps/api/src/**/*.controller.ts` + `docs/api/openapi.json`.
**أُعيد توليد `openapi.json` من الكود هنا** (`pnpm --filter @gap/api openapi`) فخرج **بلا أي فرق** عن الملف الملتزَم: 18 مسارًا، 18 عملية.

## 1. الأساسيات

| البند         | القيمة                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------- |
| العنوان       | `http://localhost:4000` (`API_PORT`)                                                          |
| Swagger UI    | `/docs`                                                                                       |
| OpenAPI JSON  | `/docs-json`، والنسخة الملتزمة `docs/api/openapi.json`                                        |
| المصادقة      | `Authorization: Bearer <access>` (15 دقيقة) + كوكي refresh `gap_rt` على `/auth` فقط (30 يومًا) |
| التحقق        | `ValidationPipe` مع `whitelist` و`forbidNonWhitelisted` و`transform`: أي حقل غير معروف = 400  |
| ترويسة التتبّع | `x-request-id` تُقبل إن كانت 8–64 حرفًا `[A-Za-z0-9_-]`، وإلا تُولَّد ULID وتُعاد في الرد           |
| الحدود        | 60 طلبًا/دقيقة افتراضيًا، و`/auth/*` **10**/دقيقة؛ المفتاح: المستخدم إن صحّ التوكن وإلا IP       |
| CORS          | أصل `WEB_ORIGIN` فقط، مع `credentials`، ومسموح: GET/POST/OPTIONS                              |

## 2. شكل الخطأ الموحّد (كل المسارات)

```json
{
  "statusCode": 404,
  "code": "VEHICLE_NOT_FOUND",
  "message": "Vehicle not found",
  "requestId": "01J…",
  "timestamp": "2026-12-08T06:00:00.000Z",
  "details": "اختياري"
}
```

الأكواد الافتراضية: `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `VALIDATION_FAILED`, `INTERNAL_ERROR`. أخطاء 5xx لا تُظهر التفاصيل، وتُسجَّل بالـstack في السجلات فقط.

## 3. المسارات الـ18

| #   | الطريقة والمسار                                                      | المصادقة                     | الوصف                                                                                                                                                         | أخطاء               |
| --- | -------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1   | `GET /health`                                                        | عام                          | `{status, database, build, uptimeSeconds}` بعد `SELECT 1`                                                                                                     | 503 `DATABASE_DOWN` |
| 2   | `GET /vehicles`                                                      | عام                          | قائمة مرقّمة: `make` (slug صغير `[a-z0-9-]`)، `year` (1900–2100)، `minLevel` (1–5)، `take` (1–100، افتراضي 20)، `skip` (≥0). يعيد `{items, total, take, skip}` | 400                 |
| 3   | `GET /vehicles/:id`                                                  | عام                          | تفصيل: محرك، ناقل، دفع، أبعاد، مصادر، وسائط، ومستوى المحتوى **الفعّال**                                                                                        | 400، 404            |
| 4   | `POST /auth/login`                                                   | عام                          | `{email, password}` → `{access, expiresIn}` + كوكي `gap_rt` (HttpOnly, SameSite=Lax, path=/auth)                                                              | 400، 401، 429       |
| 5   | `POST /auth/refresh`                                                 | كوكي `gap_rt`                | يدوّر التوكن ويبطل القديم؛ إعادة استخدام توكن مدوَّر تُبطل عائلة الجلسة كلها                                                                                      | 401                 |
| 6   | `POST /auth/logout`                                                  | كوكي `gap_rt`                | 204 ويُمسح الكوكي                                                                                                                                              | —                   |
| 7   | `GET /users/me`                                                      | Bearer                       | `{id, email, roles, localeCode}`                                                                                                                              | 401، 404            |
| 8   | `GET /builds/:id/compare/:otherId`                                   | Bearer                       | مقارنة بناءين محفوظين؛ الخدمة تتحقق من صلاحية قراءة **كل** بناء                                                                                               | 400، 401، 403، 404  |
| 9   | `GET /studio/models/:modelId/camera-presets?kind=exterior\|interior` | عام                          | زوايا الكاميرا المسمّاة لموديل                                                                                                                                 | 400، 404            |
| 10  | `POST /media`                                                        | Bearer + `admin`/`moderator` | multipart: `file` (صورة) + `evidence` (ملف الترخيص) + بيانات الترخيص؛ يعيد `{mediaAssetId, licenseId}`                                                        | 400، 401، 403، 413  |
| 11  | `GET /media/:id/licence`                                             | Bearer + `admin`/`moderator` | سجل الترخيص المرتبط بالأصل                                                                                                                                    | 404                 |
| 12  | `PATCH /media/:id/licence/revoke`                                    | Bearer + `admin`/`moderator` | إلغاء الترخيص؛ الصورة تختفي من العرض                                                                                                                          | 404                 |
| 13  | `GET /admin/users`                                                   | Bearer + `admin`             | قائمة المستخدمين                                                                                                                                              | 401، 403            |
| 14  | `GET /admin/users/:id`                                               | Bearer + `admin`             | تفصيل مستخدم                                                                                                                                                  | 404                 |
| 15  | `PATCH /admin/users/:id/roles`                                       | Bearer + `admin`             | تعديل أدوار                                                                                                                                                   | 400، 404            |
| 16  | `POST /admin/users/:id/sessions/revoke`                              | Bearer + `admin`             | إبطال جلسات المستخدم                                                                                                                                          | 404                 |
| 17  | `GET /admin/moderation/items`                                        | Bearer + `admin`/`moderator` | قائمة إشراف (منشورات وتعليقات **فقط**)                                                                                                                        | 403                 |
| 18  | `PATCH /admin/moderation/items/:type/:id`                            | Bearer + `admin`/`moderator` | إجراء إشراف؛ `type` ∈ `post\|comment`                                                                                                                         | 400، 404            |

## 4. قواعد مهمة في السلوك (لا تظهر في الـOpenAPI)

- **مستوى المحتوى الفعّال:** الـAPI لا يثق بالمستوى المخزَّن. يحسب `LEAST(stored, …)` من وجود صورة معتمدة وموديل ثلاثي الأبعاد معتمد (`license_is_approved()`). فلو أُلغي ترخيص صورة، ينزل المستوى المعروض فورًا.
- **تسجيل الدخول لا يكشف وجود البريد:** عند بريد غير موجود يُنفَّذ تحقق Argon2 على تجزئة وهمية بنفس التكلفة.
- **حدود الرفع:** الصورة تُفحص ببصمة magic bytes (jpeg/png/webp/avif فقط)، وتُفكّ بسقف 40 ميجابكسل (**PROPOSED**)، وتُنزع منها كل البيانات الوصفية، ويُعاد ترميزها. الحد الأقصى للحجم 10 MB (**PROPOSED**، غير معتمد من المالك).
- **التخزين:** قرص محلي (`LocalDiskDriver`, `MEDIA_DIR`). لا S3.

## 5. توليد الـOpenAPI والانحراف

```bash
pnpm --filter @gap/api openapi     # يكتب docs/api/openapi.json من الكود
```

**لا توجد وظيفة CI تفحص انحراف `openapi.json`.** شغّلته هنا يدويًا: لا فرق. لكن أي تعديل على controller لن يُفشل الـCI حتى يتذكّر أحد إعادة التوليد. (القسم 13، R18.)

## 6. ما ليس موجودًا في الـAPI

- لا مسار كتابة للبناءات (`POST /builds` غير موجود) — الجداول موجودة، ومسار الكتابة غير مكتوب.
- لا بحث عن السيارات بمعايير غير `make/year/minLevel`، ولا ترتيب مخصّص.
- لا مسارات للسوق أو المنتجات أو السلة أو الطلبات (`marketplace` وحدة فارغة).
- لا مسارات للمجتمع (منشورات/تعليقات/إعجاب) — القراءة والكتابة الوحيدة عبر الإشراف الإداري.
- لا `HEAD`/`OPTIONS` مخصّصة، ولا تصدير GraphQL، ولا WebSocket.
