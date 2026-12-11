# Instructions

> **خلاصة عربية:** مخرَج فشل Playwright لاختبار studio-fallback عند تعطيل WebGL: نص الخطأ، ولقطة شجرة الصفحة، ومصدر الاختبار.

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: studio-fallback.spec.ts >> WebGL disabled >> shows the poster fallback instead of the 3D canvas (AR + EN)
- Location: e2e/studio-fallback.spec.ts:25:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByTestId('studio-webgl-fallback')
Expected: visible
Timeout: 30000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByTestId('studio-webgl-fallback') with timeout 30000ms
  - waiting for getByTestId('studio-webgl-fallback')

```

```yaml
- banner:
  - strong: المنصة العالمية للسيارات
  - navigation "Main":
    - link "الرئيسية":
      - /url: /ar
    - link "السيارات":
      - /url: /ar/cars
    - link "الاستوديو":
      - /url: /ar/studio
    - link "English":
      - /url: /en
- main:
  - heading "الاستوديو (تجربة ثلاثية الأبعاد)" [level=1]
  - paragraph: اختبار تقني بنماذج عامة بترخيص ⁦CC-BY.⁩ ليست سيارات الكتالوج الحقيقية.
  - paragraph:
    - strong: نموذج مؤقت
    - text: الأصول الحالية عامة ومرخّصة للاختبار فقط، وليست سيارة من الكاتالوج، وغير معتمدة للاستخدام في الإنتاج.
  - region "ابدأ التخصيص ثلاثي الأبعاد":
    - img "موديل الكوبيه التجريبي في منظر استوديو"
    - status: المعاينة ثلاثية الأبعاد غير متاحة على هذا الجهاز أو المتصفح. هذه صورة ثابتة بدلاً منها.
  - heading "حقوق النماذج ثلاثية الأبعاد" [level=2]
  - list:
    - listitem: This work is based on "Generic Coupe "Azura"" (https://sketchfab.com/3d-models/generic-coupe-azura-2e1a3699de7e4f688d328dc005ef1aac) by mk2design (https://sketchfab.com/mk2design) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)
    - listitem: This work is based on "Generic passenger car pack" (https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5) by Comrade1280 (https://sketchfab.com/comrade1280) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)
    - listitem: Aero disc wheel, generated procedurally by tools/3d/build-wheels.mjs (self-made, no external assets).
    - listitem: Five spoke wheel, generated procedurally by tools/3d/build-wheels.mjs (self-made, no external assets).
    - listitem: Photo Studio 01 HDRI by Poly Haven (https://polyhaven.com/a/photo_studio_01), CC0 (https://polyhaven.com/license). 1k and 2k .hdr files downloaded 2026-12-03.
    - listitem: Kloofendal 48d Partly Cloudy PureSky HDRI by Poly Haven (https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), CC0 (https://polyhaven.com/license). 1k and 2k .hdr files downloaded 2026-12-03.
    - listitem: Cairo font by Mohamed Gaber (Kief Type Foundry), SIL Open Font License 1.1.
    - listitem: Inter font by Rasmus Andersson, SIL Open Font License 1.1.
    - listitem: Space Grotesk font by Florian Karsten, SIL Open Font License 1.1.
    - listitem: test-sport-001, generated procedurally by tools/3d/build-test-vehicles.mjs (self-made, no external assets).
    - listitem: test-suv-001, generated procedurally by tools/3d/build-test-vehicles.mjs (self-made, no external assets).
- contentinfo: السيارات المعروضة بيانات أولية من وثائق الشركات. لا صور قبل ترخيصها.
- alert
```

# Test source

```ts
  1  | import { expect, test } from '@playwright/test';
  2  | 
  3  | /**
  4  |  * Stage 03 (J6): WebGL unavailable -> localized static poster fallback.
  5  |  */
  6  | // Disabling WebGL by browser flag only works in Chromium (--disable-webgl, --disable-3d-apis).
  7  | // WebKit rejects those flags at launch, so the same condition is created in the page instead:
  8  | // every getContext call for a webgl context returns null, which is what a device without WebGL
  9  | // gives the app.
  10 | test.beforeEach(async ({ page }) => {
  11 |   await page.addInitScript(() => {
  12 |     const original = HTMLCanvasElement.prototype.getContext;
  13 |     HTMLCanvasElement.prototype.getContext = function (
  14 |       this: HTMLCanvasElement,
  15 |       type: string,
  16 |       ...rest: unknown[]
  17 |     ) {
  18 |       if (typeof type === 'string' && type.toLowerCase().includes('webgl')) return null;
  19 |       return (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
  20 |     } as typeof HTMLCanvasElement.prototype.getContext;
  21 |   });
  22 | });
  23 | 
  24 | test.describe('WebGL disabled', () => {
  25 |   test('shows the poster fallback instead of the 3D canvas (AR + EN)', async ({ page }) => {
  26 |     for (const locale of ['ar', 'en']) {
  27 |       await page.goto(`/${locale}/studio`);
  28 |       const fallback = page.getByTestId('studio-webgl-fallback');
> 29 |       await expect(fallback).toBeVisible({ timeout: 30_000 });
     |                              ^ Error: expect(locator).toBeVisible() failed
  30 |       const img = fallback.locator('img');
  31 |       await expect(img).toBeVisible();
  32 |       const src = await img.getAttribute('src');
  33 |       expect(src).toMatch(/\/models\/poster-(coupe|suv)\.webp$/);
  34 |       // no WebGL -> the canvas mount must not exist
  35 |       await expect(page.locator('canvas')).toHaveCount(0);
  36 |     }
  37 |   });
  38 | });
  39 | 
```