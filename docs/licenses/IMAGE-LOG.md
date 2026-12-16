# Home page image log

Status as of 2026-12-06, branch feat/ui-06-visual-identity. The machine-readable record is `docs/licenses/images.json`; the licence gate (`pnpm check:licenses`) reads it.

Rights basis: the images are the project owner's own original production. The ownership confirmation came directly from the owner in chat on 2026-12-06: at 21:43 Cairo he answered "اه" to the question whether the hero image was his, and earlier the same day he stated that he made the mockup the card pictures are cut from. That statement has been received. It is his statement, not a proven licence: nothing here is independently verified, there is no legal review and no external document, and licence and commercial use stay UNKNOWN. Presence in the repo is not proof of rights.

The hero is the owner's own pair of frames, supplied in chat on 2026-12-06: a desktop frame at 1916x821 and a tall mobile frame at 1429x1100. Each is converted to AVIF, WebP and JPEG; the desktop frame is not resized, the mobile frame is downscaled. The Arabic locale serves a horizontal mirror of each frame, as the owner asked. Generated hero candidates from earlier the same day were rejected by the owner, are not approved and are not in the repo; they have their own record in `docs/licenses/images.json`.

| File                                         | Type | Size (px) | Bytes   | Used by                            | Rights status                                  |
| -------------------------------------------- | ---- | --------- | ------- | ---------------------------------- | ---------------------------------------------- |
| public/images/hero/hero-ltr-desktop.avif     | AVIF | 1916x821  | 74,882  | EN desktop `<picture>` source      | OWNER STATEMENT RECEIVED, NOT LEGALLY VERIFIED |
| public/images/hero/hero-ltr-desktop.webp     | WebP | 1916x821  | 127,826 | EN desktop `<picture>` source      | same                                           |
| public/images/hero/hero-ltr-desktop.jpg      | JPEG | 1916x821  | 233,623 | EN `<img>` fallback                | same                                           |
| public/images/hero/hero-rtl-desktop.avif     | AVIF | 1916x821  | 73,317  | AR desktop source (mirrored)       | same                                           |
| public/images/hero/hero-rtl-desktop.webp     | WebP | 1916x821  | 125,512 | AR desktop source (mirrored)       | same                                           |
| public/images/hero/hero-rtl-desktop.jpg      | JPEG | 1916x821  | 233,555 | AR `<img>` fallback (mirrored)     | same                                           |
| public/images/hero/hero-ltr-mobile-780.avif  | AVIF | 780x600   | 29,874  | EN mobile source, 390 wide         | same                                           |
| public/images/hero/hero-ltr-mobile-780.webp  | WebP | 780x600   | 49,330  | EN mobile source, 390 wide         | same                                           |
| public/images/hero/hero-ltr-mobile-780.jpg   | JPEG | 780x600   | 83,478  | EN mobile fallback                 | same                                           |
| public/images/hero/hero-ltr-mobile-1000.avif | AVIF | 1000x770  | 44,319  | EN mobile source, 780 to 1100 wide | same                                           |
| public/images/hero/hero-ltr-mobile-1000.webp | WebP | 1000x770  | 75,178  | EN mobile source, 780 to 1100 wide | same                                           |
| public/images/hero/hero-ltr-mobile-1000.jpg  | JPEG | 1000x770  | 129,644 | EN mobile fallback                 | same                                           |
| public/images/hero/hero-rtl-mobile-780.avif  | AVIF | 780x600   | 29,061  | AR mobile source (mirrored)        | same                                           |
| public/images/hero/hero-rtl-mobile-780.webp  | WebP | 780x600   | 49,046  | AR mobile source (mirrored)        | same                                           |
| public/images/hero/hero-rtl-mobile-780.jpg   | JPEG | 780x600   | 83,444  | AR mobile fallback (mirrored)      | same                                           |
| public/images/hero/hero-rtl-mobile-1000.avif | AVIF | 1000x770  | 43,872  | AR mobile source (mirrored)        | same                                           |
| public/images/hero/hero-rtl-mobile-1000.webp | WebP | 1000x770  | 74,418  | AR mobile source (mirrored)        | same                                           |
| public/images/hero/hero-rtl-mobile-1000.jpg  | JPEG | 1000x770  | 129,672 | AR mobile fallback (mirrored)      | same                                           |
| public/images/sections/exterior.jpg          | JPEG | 506x196   | 17,272  | section card 1                     | same                                           |
| public/images/sections/performance.jpg       | JPEG | 506x196   | 24,243  | section card 2                     | same                                           |
| public/images/sections/exhaust.jpg           | JPEG | 506x196   | 15,121  | section card 3                     | same                                           |
| public/images/sections/tyres.jpg             | JPEG | 506x196   | 15,666  | section card 4                     | same                                           |
| public/images/sections/wash.jpg              | JPEG | 506x196   | 17,282  | section card 5                     | same                                           |

Deleted on 2026-12-06: `public/images/hero/hero-desktop.jpg` (1600x674, 263,562 bytes), `hero-desktop.webp` (151,838), `hero-desktop.avif` (80,809), `hero-mobile.webp` (700x674, 71,998) and `hero-mobile.avif` (37,736). These were the hero files encoded from the owner's earlier 1600x674 photograph. They were deleted because nothing referenced them any more: the page, the CSS, the docs, the tests and the scripts all point at the `hero-<dir>-desktop` and `hero-<dir>-mobile-*` files listed above. The owner's earlier photograph is no longer in the repo; his current pair is the source of the eighteen files in the table.

Open items: brand marks visible in the images have not been reviewed (UNKNOWN). The card pictures are 2x upscales of a 253x98 crop and are soft on 2x and 3x screens. Generated hero candidates (A to H) were rejected by the owner on 2026-12-06, are not approved and are not in the repo; see the separate rejected entry in `docs/licenses/images.json`.

## 2026-12-14 — order 018: no picture is displayed

Every picture on the site is `not_displayed` until its record allows it: a licence of CC0,
CC-BY, Pexels License or Unsplash License, approved, with a verifier, a date and a reason that
names the licence (migration 0019, `apps/web/src/data/image-display.json`, and
`pnpm check:image-licences`).

- The 54 files in `apps/web/public/cars/` have **no recorded source**: they arrived on
  2026-12-10 in 11 commits by `VISION` / `VISION build`, with no URL, author or licence in the
  commit, the record or the files' metadata. They are withheld with the reason "source unknown,
  pending owner confirmation"; see `docs/reports/54-car-images-investigation.md`.
- The home hero, the section cards, the studio stage and the wheel pictures are owner-authored
  or generated in-project and carry a statement, not a licence, so they are withheld too.
- The 20 design-reference crops were deleted from `apps/web/public/images/vehicles/design-reference/`
  (no consumer in the application); their record stays in `docs/licenses/images.json`.
- The superseded hero renders, the section cards, the rejected generated candidates and the
  design-reference record are `archived` in the database.
- `docs/reports/image-inventory.json` is the machine-readable inventory: every media asset, its
  licence, its display status, and the orphans in both directions.


## Order 058 WP59 — the AI renders removed (2026-12-16)

The owner decided on 2026-12-16 that pictures are real photographs from a named source or there is
no picture. The five AI renders of the catalogue cars and their 840 and 1680 derivatives were
deleted from `apps/web/public/images/vehicles/ai/`, together with the manifest that recorded their
prompts. The record `img-vehicle-ai-renders` stays in `docs/licenses/images.json` with `files: []`,
the date and the reason, so the decision is auditable; migration `0029` quarantines the matching
database row and the display guard now refuses an AI storage key outright.

The first real photograph is recorded the same day: `img-real-ford-mustang`, a 2024 Ford Mustang
(S650) photographed by OWS Photography on Wikimedia Commons under CC BY 4.0
(https://creativecommons.org/licenses/by/4.0). Files:
`apps/web/public/images/vehicles/real/ford-mustang-efecbdea.jpg` and its `840/` derivative. It is
recorded `not_displayed`: the licence is on record, the marque and the picture are the owner's
decision, and the CC-BY credit is rendered wherever it is shown.
