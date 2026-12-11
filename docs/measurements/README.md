# Measurements (Stage 02)

> **خلاصة عربية:** قياسات المرحلة 02 على جهاز واحد بـLighthouse محاكى: أرقام الصفحات والطريقة، مع تنبيه أنها ليست قياسات هاتف حقيقي.

All numbers here are MEASURED on one machine: a 1-CPU, 2 GB cloud sandbox, headless Chrome, 2026-12-03. They are lab runs (Lighthouse 12.8.2, mobile preset, simulated throttling). They are not real phone measurements.

Method: build and start the API and web app locally, then
`CHROME_PATH=/usr/bin/google-chrome npx lighthouse http://localhost:3000/<path> --chrome-flags="--headless=new --no-sandbox" --only-categories=performance,accessibility,best-practices,seo --output=json`

| Page                | Perf | A11y | Best practices | SEO | LCP   | CLS | TBT    |
| ------------------- | ---- | ---- | -------------- | --- | ----- | --- | ------ |
| /en                 | 99   | 100  | 100            | 100 | 1.7 s | 0   | 100 ms |
| /ar/cars            | 87   | 100  | 100            | 100 | 1.8 s | 0   | 500 ms |
| /ar/cars/<mazda id> | 96   | 100  | 100            | 100 | 2.1 s | 0   | 200 ms |

Notes: perf varies by several points between runs on this 1-CPU machine (first run of /ar/cars gave 91). Raw JSON files are in this folder. The first run showed canonical, hreflang and console-error failures; fixed with metadataBase and an icon, then re-measured.

Accessibility (axe-core 4.10, WCAG 2.1 A and AA, 6 pages in AR and EN): 0 violations after fixing one button contrast failure. Command: `pnpm --filter @gap/web test:a11y` with the app running (set CAR_ID to a car id).
