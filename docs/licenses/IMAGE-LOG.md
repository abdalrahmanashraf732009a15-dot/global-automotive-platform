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

## Added 2026-12-07 with the owner's reference design

The owner sent the laptop layout of the home page on 2026-12-07 and asked for it as drawn. Three pictures were cut from his own 1600x900 mockups: the protection-film card photo, the left half of the 03 modifications band, and the left half of the 04 garage band. The garage crop had the mockup's own red "open the studio" button inside it; it is painted out with a dark corner vignette so the page's real link is the only button on the picture. All three are crops of a screen-resolution mockup and are soft on 2x and 3x screens. The brand marks visible in them (MANSORY, AC Schnitzer, Brabus, Akrapovič, Brembo, KW, BBS) have not been reviewed.

## 2026-12-07 — catalogue cards and brand marks

Cut from the owner's own catalogue mockup (1600x900) he sent in chat:
`mustang.jpg`, `mx5.jpg`, `civic.jpg` (the three card photographs) and
`logo-ford.png`, `logo-mazda.png`, `logo-honda.png` (the three brand marks).
Every other car in the catalogue has no photograph and its card carries no
picture area, because the owner asked for no empty car slots. Owner statement
received 2026-12-07; not legally verified.

## 2026-12-07 - CR-V and GR86 card pictures (batch 1 of the sourced pictures)

The two catalogue cars that had no picture now have one, from Wikimedia Commons
photographs rather than from the owner's mockup. Both were re-lit onto the same
dark studio backdrop as his three cards, graded, given a red rim light, cropped
to the same framing (car at 82% of the card width, near wheel contact at 88.5%
of the card height) and resized. No part of either car is cut.

| file                                | size    | bytes  | licence      | credit line                                                                               |
| ----------------------------------- | ------- | ------ | ------------ | ----------------------------------------------------------------------------------------- |
| public/images/catalog/crv-card.jpg  | 360x164 | 15,077 | CC BY-SA 3.0 | Honda CR-V: Mr.choppers, Wikimedia Commons, CC BY-SA 3.0 (derivative: re-lit and cropped) |
| public/images/catalog/crv-2x.jpg    | 720x327 | 42,527 | CC BY-SA 3.0 | same                                                                                      |
| public/images/catalog/gr86-card.jpg | 360x164 | 16,640 | CC0 1.0      | Toyota GR86: TTTNIS, Wikimedia Commons, CC0 1.0 (no attribution required)                 |
| public/images/catalog/gr86-2x.jpg   | 720x327 | 45,881 | CC0 1.0      | same                                                                                      |

The catalogue serves the 2x cut for both cars, because the card draws the picture
at about 360 CSS pixels wide and the 2x file is the one that stays sharp on a
high-density screen. `public/images/cars/manifest.json` maps the vehicle id to
the file, which is how the card finds it without the page knowing the car.

Share-alike: the CR-V card is a derivative of a CC BY-SA 3.0 photograph, so the
rendered card carries that licence. The credit line above has to appear wherever
the card is published. The GR86 card is CC0 and carries no such condition.
Both are recorded in `docs/licenses/images.json` under `img-catalog-crv` and
`img-catalog-gr86`. Neither has been legally reviewed.

## Catalogue car photographs, 2026-12-08 (Wikimedia Commons)

Every row below was read off its own Commons file page on 2026-12-08, not taken from a summary. All five are model-level photographs, not trim-exact, so each card that shows one carries the represents-the-model note. CC BY-SA requires the credit line wherever the picture is shown.

| asset                                  | author       | licence         | licence URL                                        | photographed | checked    | files                                                                                                                         |
| -------------------------------------- | ------------ | --------------- | -------------------------------------------------- | ------------ | ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| img-cars-toyota-hilux-double-cab       | Haysnawri10  | CC BY-SA 4.0    | https://creativecommons.org/licenses/by-sa/4.0/    | 2026-10-17   | 2026-12-08 | apps/web/public/images/cars/toyota-hilux-double-cab.jpg, apps/web/public/images/cars/toyota-hilux-double-cab.webp             |
| img-cars-toyota-hilux-single-cab       | Chanokchon   | CC BY-SA 4.0    | https://creativecommons.org/licenses/by-sa/4.0/    | 2025-11-16   | 2026-12-08 | apps/web/public/images/cars/toyota-hilux-single-cab.jpg, apps/web/public/images/cars/toyota-hilux-single-cab.webp             |
| img-cars-mercedes-benz-c-class         | Chanokchon   | CC BY-SA 4.0    | https://creativecommons.org/licenses/by-sa/4.0/    | 2026-02-05   | 2026-12-08 | apps/web/public/images/cars/mercedes-benz-c-class.jpg, apps/web/public/images/cars/mercedes-benz-c-class.webp                 |
| img-cars-mercedes-benz-gle             | M 93         | CC BY-SA 3.0 DE | https://creativecommons.org/licenses/by-sa/3.0/de/ | 2024-04-14   | 2026-12-08 | apps/web/public/images/cars/mercedes-benz-gle.jpg, apps/web/public/images/cars/mercedes-benz-gle.webp                         |
| img-cars-toyota-land-cruiser-70-pickup | Ethan Llamas | CC BY-SA 4.0    | https://creativecommons.org/licenses/by-sa/4.0/    | 2025-03-23   | 2026-12-08 | apps/web/public/images/cars/toyota-land-cruiser-70-pickup.jpg, apps/web/public/images/cars/toyota-land-cruiser-70-pickup.webp |

## 2026-12-08: CC BY-SA images and the generated Patrol illustration removed from the published preview

Owner's order: no CC BY-SA image and no AI-generated car illustration stays in the
published version. Six CC BY-SA photographs (fourteen files, jpg plus webp) and the
two generated Nissan Patrol files were moved out of `apps/web/public` into
`internal/review/removed-images/`, which the build does not publish. The code that
referenced them now returns nothing, so those models fall back to the site's own
no-picture state, and the stage credit on the modifications page is gone with the
photograph. The originals are kept for review; see the README in that directory.

The four CC BY-SA records below were the ones known when the audit ran; the count at
removal time was six, because the two catalogue CR-V files (CC BY-SA 3.0) and the
Mercedes GLE photograph (CC BY-SA 3.0 DE) are separate records.
