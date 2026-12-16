# 10 — سياسة الأصول والصور

**مُتحقَّق عند `5499487`، 2026-12-08.** المصادر: `tools/licenses/check-licenses.mjs`، `docs/licenses/*`، `tools/3d/verify-lods.mjs`، `apps/web/scripts/gen-asset-manifest.mjs`، `apps/web/src/lib/asset-approval.ts`.

## 1. القاعدة

لا يدخل الريبو أي أصل (موديل 3D، صورة، خط، HDRI، فيديو) بلا سجل ترخيص. البوابة `pnpm check:licenses` تفشل لو وُجد ملف أصل غير مذكور في جدول.

| البند             | القيمة                                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| ما يُفحص           | `apps/web/public` و`packages/ui`                                                                    |
| الامتدادات        | `.glb .gltf .bin .hdr .exr .png .jpg .jpeg .webp .svg .gif .avif .woff .woff2 .ttf .otf .mp4 .webm` |
| جداول الترخيص     | `docs/licenses/3d-models.json`, `fonts.json`, `images.json`                                         |
| نتيجة التشغيل هنا | `scanned 51 asset files; 56 paths in the licence table` → **PASS**                                  |

(التقرير القديم في `docs/management/TECHNICAL_RISKS.md` يقول 28 ملفًا و33 مسارًا — الرقم تغيّر بعد إضافة أصول الهيرو والخطوط.)

## 2. ما يوجد الآن

| النوع                | الملفات                                                                                                                 | سجل الحقوق                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| موديلات 3D           | `apps/web/public/models/`: coupe, suv, test_sport_001, test_suv_001 (كل منها high/medium/low) + wheel-aero, wheel-spoke | `3d-models.json`               |
| صور الهيرو           | `apps/web/public/images/hero/*` (AVIF/WebP/JPEG، LTR + RTL، ديسكتوب + موبايل)                                           | `images.json` + `IMAGE-LOG.md` |
| خطوط                 | Cairo, Inter, Noto Kufi Arabic, IBM Plex Mono, Space Grotesk (OFL) + Barlow Condensed عبر `@fontsource`                 | `fonts.json` + ملفات OFL       |
| بيئة HDRI            | `kloofendal_48d_partly_cloudy_1k/2k`, `photo_studio_01_1k/2k`                                                           | `3d-models.json`               |
| صور ملصقات الاستوديو | `poster-coupe.webp`, `poster-suv.webp`                                                                                  | `images.json`                  |

## 3. حالة الاعتماد (الحقيقة، لا الطموح)

`docs/licenses/3d-models.json` فيه 9 سجلات تحمل `approvalStatus`:

| القيمة                                        | العدد |
| --------------------------------------------- | ----: |
| `CC0, cleared`                                |     2 |
| `self-made`                                   |     2 |
| `licence recorded`                            |     1 |
| `spike only, NOT approved for production use` | **4** |

و`apps/web/src/lib/asset-approval.ts` لا يعتبر الأصل معتمدًا إلا لو كان `approvalStatus` مطابقًا حرفيًا لتعبير «approved for production». **لا سجل واحد يحمل هذه العبارة الآن**، أي أن شارة «غير معتمد» تظهر على كل أصل في الاستوديو، وهذا هو الوصف الصحيح للوضع.

**اجتياز بوابة الترخيص ≠ إذن للنشر التجاري.** البوابة تثبت أن لكل ملف سجلًا، لا أن لأي ملف حق استخدام تجاري.

## 4. حقوق صور الهيرو (نقطة حرجة للمرحلة العامة)

`docs/licenses/IMAGE-LOG.md` يسجّل: الصور من إنتاج المالك، وقد صرّح بذلك في المحادثة (2026-12-06، 21:43 القاهرة: «اه» ردًّا على سؤال إن كانت صورة الهيرو له، وقبلها أنه هو من صنع الموكاب الذي قُصّت منه صور الكروت).

والسجل نفسه يقول بصراحة: **«It is his statement, not a proven licence… licence and commercial use stay UNKNOWN. Presence in the repo is not proof of rights.»** أي أن الصور صالحة للعرض الخاص الآن، وتحتاج توثيق حقوق قبل النشر التجاري.

## 5. ميزانيات الـ3D (بوابة `verify-lods.mjs`)

تعمل بلا اعتماديات، ويفشل الـCI لو تجاوز موديل ميزانيته بعد هامش السماحية، أو فقد `meshopt`، أو زادت القوام. نتيجتها هنا:

```
PASS suv.high.glb:   7951 tris (budget 7951, limit 8747), 0.54 MB (limit 0.62 MB), meshopt=true, textures=5
PASS suv.medium.glb: 2922 tris (budget 2922, limit 3215), 0.35 MB (limit 0.41 MB), meshopt=true, textures=5
PASS suv.low.glb:    2086 tris (budget 2086, limit 2295), 0.17 MB (limit 0.20 MB), meshopt=true, textures=5
All LOD budgets within tolerance.
```

## 6. بيان الأصول (asset manifest)

`node apps/web/scripts/gen-asset-manifest.mjs` يولّد `apps/web/public/models/asset_manifest.json`، والـCI يعيد توليده ويقارن بـ`git diff --exit-code`. أي موديل يُضاف بلا تحديث البيان = فشل.

## 7. صفحة قياس الجهاز الحقيقي

`apps/web/public/real-device/app.js` نسخة مبنية من `tools/real-device/app.js`، و`pnpm build:real-device --check` يتحقق من التطابق. هنا: مطابق، 601442 بايت، sha256 `36043856ce7e5a29ff0c98e220186d3e9d06fa53f5c021b4922a4d8ca83559bf`.

## 8. ما هو ناقص

1. **لا ملف `LICENSE` في جذر الريبو** — شروط استخدام الكود نفسه غير مكتوبة.
2. **لا أصل واحد معتمد للنشر** بحسب `asset-approval.ts` (كل السجلات إمّا spike-only أو بلا العبارة المطلوبة).
3. **حقوق صور الهيرو غير موثّقة قانونيًا** (بيان مالك فقط).
4. **لا فحص لحقوق الاستخدام التجاري آليًا** — `commercialUseAllowed` موجود في نموذج رفع الوسائط، لكن أصول الواجهة تُفحص بالوجود في الجدول لا بالقيمة.
5. **الصور المرفوعة عبر `POST /media` تُخزَّن على قرص محلي** (`MEDIA_DIR`) وليست في مسار نشر، فأي نشر متعدد النسخ سيفقدها (القسم 14).
