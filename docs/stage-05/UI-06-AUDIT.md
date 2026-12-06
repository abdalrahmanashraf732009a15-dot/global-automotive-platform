# UI-06 home page audit

Branch feat/ui-06-visual-identity, PR #68 (open, not merged). Status words: PASS, FAIL, NOT RUN, BLOCKED, NEEDS HUMAN REVIEW. Measurements marked LOCAL ran against `next dev` in Chromium on one sandbox machine, not a production build. Design approval: the owner stated on 2026-12-06 that the design shown in the demo video is the approved one; this audit hardens it and does not restyle it.

## Summary

| Area                                                                   | Result                                                           |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------- |
| CI blockers (unused import, build, e2e/WebKit, format)                 | PASS, fixed. Run 47693270869 on d4d9270: 8 of 8 jobs success     |
| Licence gate                                                           | PASS, with an honest UNKNOWN entry (see Image rights)            |
| Hero alt text and false comment                                        | PASS, fixed                                                      |
| Card image alt (duplicate announcement)                                | PASS, fixed                                                      |
| Hero load priority                                                     | PASS, `fetchpriority="high"`, one hero request, no preload added |
| Horizontal overflow, 13 viewports x 2 densities x 2 locales (52 loads) | PASS, 0 overflow                                                 |
| Console errors, failed requests, HTTP 4xx/5xx (same 52 loads)          | PASS, 0                                                          |
| axe WCAG 2.0/2.1/2.2 A and AA, AR and EN, 1440 and 390                 | PASS, 0 violations; colour-contrast INCOMPLETE over images       |
| Contrast of text over images                                           | NEEDS HUMAN REVIEW (see Accessibility)                           |
| Keyboard: skip link, mobile menu open/close/Escape, tab order          | PASS                                                             |
| Real screen reader, text scaling, reduced motion                       | NOT RUN                                                          |
| LCP, CLS, INP on a production build, throttled network or CPU          | NOT RUN here (CI Lighthouse job passes; scores not read)         |
| Firefox, WebKit page rendering                                         | NOT RUN locally (WebKit e2e runs in CI)                          |
| Image rights                                                           | NEEDS HUMAN REVIEW                                               |
| Hero and card sharpness on 2x and 3x screens                           | FAIL by measurement, source limits (see Responsive)              |
| `pnpm build`, API-backed pages (`/cars`, `/admin`) locally             | BLOCKED, needs the API, Postgres and Redis; CI covers it         |

## CI

- Cause 1, `'CarArt' is defined but never used` (page.tsx:3): failed `pnpm lint` and the web build, which also failed axe/Lighthouse and the Admin e2e. Fixed in f077ba1.
- Cause 2, `prettier --check` on apps/web/src/app/globals.css: fixed in 8df348d (formatting only, inside the appended block).
- Cause 3, `pnpm check:licenses`: ten new images were not in a licence table. Fixed in d4d9270 with docs/licenses/images.json.
- CI stops at the first failing step, so check:bidi, check:phase and the i18n and phase tests had not run on the failing commits. Run locally on d4d9270: all pass.
- The e2e job (Chromium and WebKit) passed on three successive runs: 47690332625, 47691611847, 47693270869.

## Image rights

Docs: docs/licenses/images.json (read by the gate) and docs/assets/IMAGE-LOG.md (per-file table). Basis is the owner's own statement on 2026-12-06 that he made the hero image and the mockup the card pictures are cut from. It is not independently verified. Licence UNKNOWN, commercial use UNKNOWN, brand marks in the images NOT CHECKED. Status for all ten files: OWNER STATEMENT, NEEDS VERIFICATION before any public or commercial launch.

## Performance (LOCAL, dev server, unthrottled)

LCP element is the hero image in 52 of 52 loads. Local LCP 468 to 1060 ms (not a production number). Before this audit the hero had no fetchpriority; now `fetchPriority="high"` on the `<img>` inside `<picture>`. No preload: a preload would have to repeat the picture's media and type choice and could fetch two files. Request log at 1440 and 390 shows one hero file each (hero-desktop.avif, hero-mobile.avif). Below-fold card images keep `loading="lazy"`. CLS, INP, throttled runs: NOT MEASURED.

## Responsive and image delivery

Hero source is 1600x674; the mobile crop is 700x674 and is served up to 900px. Stretch factor is rendered CSS width times density divided by file width (above 1.0 means the file is enlarged).

| Viewport          | Hero file | Hero 1x | Hero 2x | Hero 3x |
| ----------------- | --------- | ------- | ------- | ------- |
| 320               | mobile    | n/a     | 0.91    | 1.37    |
| 390               | mobile    | n/a     | 1.11    | 1.67    |
| 430               | mobile    | n/a     | 1.23    | 1.84    |
| 768               | mobile    | 1.10    | 2.19    | n/a     |
| 1024              | desktop   | 0.64    | 1.28    | n/a     |
| 1440              | desktop   | 0.90    | 1.80    | n/a     |
| 1920              | desktop   | 1.20    | 2.40    | n/a     |
| 844x390 landscape | mobile    | n/a     | 2.41    | 3.62    |

Cards (506x196 files) are reduced at every desktop width (0.34 to 0.91), so sharp at 1x and 2x on desktop. They are enlarged at 768 2x (1.38), on landscape phones (1.53 at 2x, 2.29 at 3x) and, estimated, on the full-width first card on phones. They come from a 253x98 crop. A sharper result needs larger originals from the owner; nothing was recompressed or replaced. There is no hero-mobile.jpg: a browser with neither AVIF nor WebP gets the desktop JPEG on mobile.

## Accessibility

- Landmarks: header, nav (named), main#content, footer. Two navs share the name but only one is visible at any width.
- One H1, headings in order. Language and direction correct for AR and EN. Title is "YOUR CAR". The reviewer-confirmed eyebrow, skip link, tab title and nav landmark name are unchanged.
- Skip link: first Tab stop, visible outline; Enter then Tab lands on the first link in main (AR and EN).
- Mobile menu (native details/summary): Enter and Space open, Tab enters the panel, Escape closes and returns focus to the summary.
- Cards: the visible label names each link; the picture has empty alt so it is not announced twice. Hero alt describes the picture.
- Contrast over images, measured by sampling the background under hidden text boxes (a rough method; boxes include some empty area). Card labels: mean ratio 11.9 to 18.5, brightest 5 percent of pixels 4.4 to 17.6. Hero lede: mean 4.2 to 5.3, brightest 5 percent 1.8 to 5.2. The lede on the 390 AR page (mean 4.2, bright spots 1.8) and the EN 390 lede bright spots (4.0) fall under 4.5 in places. NEEDS HUMAN REVIEW. A darker scrim would fix it but changes the approved look, so it is not applied.

## RTL and LTR

Both directions pass the overflow and axe checks. Document dir comes from the locale (ar rtl, en ltr). The only physical `left` in globals.css is `left: 50%` for a centred glow (line 399); everything else uses logical properties. `.top .inner { direction: ltr }` (globals.css, header block) is deliberate: it keeps the wordmark physically left and the tools physically right in both directions, as in the owner's mockup, and the text blocks are turned back to RTL with `[dir='rtl'] .top .links, .top-tools`. Tab order follows reading order in each direction after the brand. Cards: label at the reading end, red button at the other.

## CSS variables

78 defined, 56 used. Used but undefined: `--mono` (globals.css:999) has a monospace fallback, left as is. `--yc-red-hover` was undefined and fell back to the base red; now `--yc-red-hi`, the defined hover fill. Defined but unused: 22 `--gap-*` tokens (older palette) and `--yc-grey-2`; not removed. `.sec-idx` is `display: none` on the home cards by design in the reference build; not restored.

## Decisions for the owner

1. Verify authorship and brand marks of the ten images before any public or commercial use.
2. Larger originals of the hero and cards if 2x and 3x sharpness matters.
3. Hero lede contrast over the photo at 390 (darker scrim, a visual change) or accept.
4. The five cards link to the shared catalogue page, a temporary destination until category pages exist.
