# WERKS screenshots (#36)

> **خلاصة عربية:** عشر لقطات لموقع WERKS من بناء إنتاجي، مع بيان ما استُبدل بـstub في الـAPI وما تثبته هذه اللقطات.

Ten captures of the web app on this branch, taken after main was merged in, after the
studio credits were corrected and after the duplicate placeholder label was removed. They
replace the eight `werks-*.png` files that showed the pre-merge design.

Captured from a production build (`pnpm --filter @gap/web build` then `next start`) of the
commit that adds them, with Chromium through Playwright. Nothing here is a mock-up.

## What is stubbed, exactly

- **The API.** No PostgreSQL exists on the machine these were taken on, so a local stub
  stood in for the API and served `/vehicles` and `/vehicles/:id` from the committed
  `data/export/dataset.json` (29 models). It has no database, no auth and no admin routes.
  Four fields the dataset export does not carry are filled by the stub and must not be read
  as data: model year (printed as 2025), body style (empty), content level (1), and
  verification status (taken from the model's `needs_second_source` flag). Width and height
  are empty for the same reason.
- **The mobile viewport.** 390x844 with `deviceScaleFactor: 2`, emulated by Playwright. Not
  a real phone, and no real-device numbers are implied.
- **The two studio captures.** The 3D model is still loading: the viewer canvas is empty
  because this machine has no GPU or working WebGL. The page, the controls and the
  placeholder label are real; the 3D render is not shown.

## Files

| File | Page | Viewport |
| --- | --- | --- |
| `ar-desktop.png` | home, Arabic | 1440x900, full page |
| `en-desktop.png` | home, English | 1440x900, full page |
| `ar-cars-desktop.png` | /ar/cars | 1440x900, full page |
| `en-cars-desktop.png` | /en/cars | 1440x900, full page |
| `ar-mobile.png` | home, Arabic | 390x844 @2, full page |
| `en-mobile.png` | home, English | 390x844 @2, full page |
| `ar-mobile-menu-open.png` | home, menu open | 390x844 @2 |
| `en-mobile-menu-open.png` | home, menu open | 390x844 @2 |
| `ar-studio-mobile.png` | /ar/studio | 390x844 @2 |
| `ar-studio-desktop.png` | /ar/studio | 1440x900 |

## What these show that is not a screenshot problem

In the Arabic catalogue the count line and the content-level badge render the raw message
keys `cars.count` and `cars.level` instead of a number. The cause is in
`apps/web/messages/ar.json`, where the ICU placeholder names are wrapped in bidi isolation
characters: U+2066 (LRI) and U+2069 (PDI) sit inside the braces around `count` and `level`,
so the argument name no longer matches and next-intl falls back to the key path. English is unaffected. That text came in with
main (commit e494584, the bidi pass) and is not something these captures introduced.
