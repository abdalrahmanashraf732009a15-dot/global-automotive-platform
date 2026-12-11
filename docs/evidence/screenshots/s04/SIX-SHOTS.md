# Six shots from head e94343f

> **خلاصة عربية:** ست لقطات لصفحات عربية (الرئيسية والاستوديو والمقارنة) على مقاسي شاشة، من head محدد، بأبعاد البكسل الفعلية.

Six viewport captures of the Arabic pages, one file per shot, no resizing anywhere in the pipeline.
Taken from the tree of head `e94343f`, the head these files landed in, served at `http://localhost:3000`
with the local API, headless Chromium, device pixel ratio 1, `fullPage: false` so each file is exactly
one viewport.

| File                            | Page                 | Viewport | DPR | Pixel dimensions |
| ------------------------------- | -------------------- | -------- | --- | ---------------- |
| `s04-ar-1440x900.png`               | `/ar`                | 1440x900 | 1   | 1440x900         |
| `s04-ar-390x844.png`                | `/ar`                | 390x844  | 1   | 390x844          |
| `s04-ar-studio-1440x900.png`        | `/ar/studio`         | 1440x900 | 1   | 1440x900         |
| `s04-ar-studio-390x844.png`         | `/ar/studio`         | 390x844  | 1   | 390x844          |
| `s04-ar-studio-compare-1440x900.png`| `/ar/studio/compare` | 1440x900 | 1   | 1440x900         |
| `s04-ar-studio-compare-390x844.png` | `/ar/studio/compare` | 390x844  | 1   | 390x844          |

Every pixel dimension in the last column was read back from the written file, not assumed from the
viewport. At DPR 1 the two agree by construction, and they were checked anyway.

The compare heading in these shots is `مقارنة بين نسختين`, the string this head introduces. The 390
compare shot also shows the clipped mobile menu summary in the header: `details.mmenu` is 68 px wide and
القائمة does not fit, so the summary is clipped mid-word. That is a defect of main's header and not of
this page, and it is recorded in the defect register as UI-05.
