# Branch diff: `main` vs `feat/vision-phase-a`

Generated 2026-12-11 20:20:03 UTC by `scripts/branch-diff.ts` (read-only git inspection, no fetch, no merge, no push).

Regenerate with `node scripts/branch-diff.ts`. Every number and every block below is the verbatim output of the
git command named above it, run against the local clone at the SHA in the table.

## 1. Identity and distance

| Item                                                    | Value                                                                 |
| ------------------------------------------------------- | --------------------------------------------------------------------- |
| Base branch                                             | `main`                                                                |
| Base SHA                                                | `5499487e4403c21bf9158b64c21af28c93c2719a`                            |
| Base SHA (short)                                        | `5499487`                                                             |
| Head branch                                             | `feat/vision-phase-a`                                                 |
| Head SHA                                                | `e56933929f421efb0223c3a059d59837190a3f3e`                            |
| Head SHA (short)                                        | `e569339`                                                             |
| Merge base                                              | `5499487e4403c21bf9158b64c21af28c93c2719a`                            |
| Commits in `feat/vision-phase-a` not in `main` (ahead)  | 126                                                                   |
| Commits in `main` not in `feat/vision-phase-a` (behind) | 0                                                                     |
| Base is an ancestor of head (fast-forward possible)     | yes                                                                   |
| Files changed                                           | 207                                                                   |
| Lines added / removed                                   | 53320 / 2551                                                          |
| Binary files changed                                    | 102                                                                   |
| Top-level paths touched                                 | .github, .prettierignore, apps, docs, package.json, packages, scripts |

Reading of the two counts: `ahead` is what a merge would bring into `main`; `behind` is what `main`
already has that the branch does not. `behind = 0` means the branch contains every commit on `main`, so a merge
of head into base is a fast-forward and cannot conflict.

## 2. `git log --oneline --left-right`

Left column (`<`) is commits reachable only from the base, right column (`>`) only from the head.

```text
> e569339 feat(api,web): withhold project-generated pictures from real models, isolate unit runs for Arabic
> 067942a feat(db,api,web,import): one configuration per car row; the catalogue's illustrative pictures licensed and labelled
> a7be4c2 chore(format): keep the frozen data snapshot out of prettier so its sha256 stays the one the report cites
> 63c3f7e docs: final numbers from the 12:45Z snapshot and migration 0007
> fd5c231 feat(db,import): migration 0007 makes a missing year and a missing trim name lawful; importer reads the canonical filter fields
> 7b53191 chore(review): the applied-tree test uses the full patch, so deleted images do not linger
> ab2a6bc docs: VISION review report, sections A-G in Arabic
> 3b6c719 feat(api,web): catalogue page reads GET /vehicles, summary carries the primary licensed image
> b71286d docs: one copy of the frozen data, and its hash where the report needs it
> b9f574f build: keep the text patch readable, carry the images in the bundle
> bc4c900 docs: the bundle method proven on the real base, and what the catalogue switch still needs
> 57f0749 build: the review bundle script, and a patch that applies to a clean base
> 2bcb5b1 docs: the frozen data numbers, counted from the file
> 329c57e data: the catalogue snapshot is the file frozen at 12:20Z
> c6be6fd data, web: the shipped catalogue is the 109 the data work actually has, and the Arabic search field stops hanging off the page
> 42dbf94 docs: working notes for the review bundle, the live site and the data counts
> f339ee1 api, db: the price and the sprint time reach the card from the database
> 267e765 db: a column for the price and the sprint time the card prints
> 9f10019 api: the catalogue summary carries the figures its card prints
> 96153fa web: the bar carries only ready sections, and the studio leaves the index
> b8737c9 studio: keep the parked drawers inside the page box
> 94e2419 fix(studio,home,footer): one-row toolbar, measured hero counts, footer follows content
> 3a847d2 feat(studio): no site header on the studio screen
> 7bfddd2 fix(web): community frame styles and the sign-in card's client strings
> 3c50d36 design pages 10-12: community frame, sign-in screen, dealer-side plan
> 93c999e fix(web): the dealers type filter keeps its own label key
> 8a1aaed fix(web): hand the dealers strings to the browser
> 72bf48e feat(web): dealers directory renders the 339 collected rows in the reference frame
> fded976 feat(web): workshops directory renders the 158 collected rows in the frame
> 98f8eb7 feat(studio): the stage's fullscreen control, as the reference draws it
> 54d13d7 fix(i18n): isolate the Latin placeholders in the Arabic workshop strings
> c905d5d feat(web): workshops directory frame with real controls, taxonomy rail and honest empty results
> 5891a04 fix(web): trim the catalogue renders to the car itself so the hero shows it large and whole; balance the odd spec row
> a656cd7 fix(web): car detail hero fits the whole render inside the frame; tabs fit a phone row; drop the generated lead
> fd3be30 feat(web): car detail page matches reference - hero ratio, compact similar rows, text tabs, overview grid, no dead rows
> bb6ccd4 car detail: the reference's page 05, read from the catalogue the grid links
> 7ecd700 gates: the nav may link the community page it now has, and every inline icon carries a class and a size
> c69c849 markets: the reference's filter row and region tabs; studio: the stage is the page, both panels open over it
> 845320d markets: Natural Earth world map with pins for documented markets only, panel fills its height, tighter section rhythm
> bcaece2 markets: catalogue data source, reference copy, market with priced records opens first
> 85bc02e compare: swipeable board at phone width, no dangling comma when the year is missing
> a50a2fc compare: breadcrumb, catalogue data source, dimensions section, priced default picks
> 9143e15 compare: reference structure, three columns, data-driven rows, disabled column actions
> 00eb56f cars: stack the search row and wrap the tabs at phone width
> a725c41 footer: keep the gutter at narrow widths so no link sits on the viewport edge
> a335115 cars: rail fits its column, two-column body checkboxes, badge strip without a rating, footer disclosure reworded
> 9154bd0 cars: real prices on page one, windowed pager, rail no longer rides the cards
> 890bb7d hero: feather the light pool, scale the car 92% on the right edge, pull the floor streak back
> b0eebfa feat(home): the softer hero render, and the catalogue rail's remaining groups
> 2096127 feat(cars): the frame's catalogue page, first pass
> 71ecdd9 feat(identity): the frame's VISION mark and lockup, and the lit hero render
> 73d7895 fix(home): the bar is the frame's, flush and 62px
> aced409 fix(home): one-row card chips, Toyota and Nissan optical weight, floating nav bar
> 63a050a fix(home): bound the featured picker's retry, tighten the headline to the frame
> 11fb2ff feat(brands): Toyota and Nissan marks from their own vectors
> 5f1884f chore: drop the scratch screenshot script from the tree
> 706530e feat(home): dark-floor hero render, card chips carry the price, frame's copy
> 5ade947 feat(home): the owner's hero render full-bleed, headline on the frame's measure
> 95924ca data(home): catalogue 54 rows, 20 priced in EGP, Kia EV5 added
> 8c7a966 data(home): catalogue 53 rows, 13 marques, 19 priced in EGP
> eb406de data(home): catalogue 49 rows, 15 priced in EGP, six more photos
> 9c06d57 data(home): catalogue 43 rows with the Egyptian prices, five MG photos
> 6786327 assets(home): the owner's 5:2 hero frame, at its native size
> bdf6ad8 fix(home): a catalogue row whose picture has not arrived falls back to the missing-photo panel
> 88d7fe2 feat(home): the owner's hero render, a varied four, real prices, and tokens scoped to the home band
> 6f1b8ab feat(home): build ref-01 against the frame, with the brand row computed and nulls rendered as a dash
> efac847 docs: the ref-01 home spec, written down before the build starts
> 99e76fa catalogue: the five Toyota photographs replaced with the clean files
> ce10398 catalogue: the 25-car pass and its nine photographs
> 08d66fa brand: the accent is the reference's #266AE9 everywhere, and the studio car is set
> f2abfa2 studio: measured values are white, captions are green, the bar matches the reference
> e1f696a catalogue: the 12-car pass and its four new photographs, in place for the home band
> 5ad0b8b studio: the screen rebuilt against design page 07
> 4a719ec studio: the stage is the generated Aero-GT hero, and the launch control is gone
> 31a0925 studio: a custom render for the stage, and the phone reads car-first
> a9c6bcb studio: the stage gets a room, and the controls the reference draws
> 4ef2dc5 studio: the reference's app shell, with example data tagged
> e778e3d home: the phone pass, and marked example figures on the cards
> 7ed87de home: the reference's hero edge, height and card, and nothing below the band
> d27c515 home: the reference bar, hero, search and featured cards, English first
> d4b6ae3 garage: no add-a-vehicle control without an account system
> 30953e6 home: the phone hero keeps the car as its own block
> d225b13 studio: frame the car, and fold the licence list away
> 52352d3 car page: the photograph comes first on a phone
> 8bc4351 home: the phone hero fits on one screen
> 261b757 studio: fit the camera to the box the loaded meshes actually have
> f55a37d studio: the stage spans the page and the camera fits the box the camera sees
> ee971c2 docs(licenses): list the twenty design-reference crops and the five illustrative renders
> 9a84542 fix(web): the studio's stage is the main element again
> a47ad99 feat(studio): the telemetry line is behind ?debug=1
> 901b7ac feat(studio): the HDRI is 1k everywhere, and the catalogue controls reach 44px
> 3ae13ea feat(studio): presets follow the model that loaded, and a failure says which failure it was
> 9437a51 feat(web): workshops and dealers say they have nothing yet, markets name their scope
> 603894d feat(web): the catalogue's filters sit behind a switch on a phone
> 38cf863 chore: prettier pass over the two message files
> e6964f9 fix(web): home counts its sources, and the phone stops stacking five empty tiles
> e395ec3 fix(web): photographs keyed by the car, one header and footer, no deferred links
> 7790ec8 feat(web): the home featured cards show the car's render too
> ab6b449 feat(web): the studio screen is dark from the header down
> 632df8f feat(web): account settings on the design's rail and card frame
> 81f441d feat(web): the studio's view buttons sit in a bar over the stage
> abdebd5 docs(design): the image pipeline delivers a 1400x788 JPEG and keeps the best candidate
> 40edc43 docs(design): the studio platform is drawn; the top bar and dark header are what is left
> 301b3cd feat(web): the studio's stage sits on a drawn platform
> 0ec1d4f fix(web): the compare table keeps its columns on a phone
> 0290384 fix(web): light text on the studio's dark panels
> ff94345 docs(design): audit statuses for the compare board, the gallery, the studio and the sign-in screen
> 3475629 feat(web): the sign-in screen as the design's split panel and card
> 495b2eb feat(web): the compare board as the design's card row plus spec table
> 51d9fc4 feat(web): the five catalogue cars show their illustrative render
> 1aad972 feat(web): the studio as the design's dark three-panel screen
> 9696110 feat(web): dealers on the design's frame, and the audit statuses for the four section pages
> 45b1384 feat(web): garage and workshops on the design's frame, and a guard against undeclared tokens
> 99cffb1 feat(web): build the markets page to the design's frame on the real market records
> 47fcb5d docs(design): the page-by-page audit against the 12 reference pages
> 35a08e0 fix(web): show the marques the catalogue holds, and stop claiming part brands with no record
> 679c153 fix(web): size every icon and restore the bands the design-match rewrite dropped
> a742417 chore(web): store the five generated car images with their manifest and pipeline note
> 6f870f7 feat(web): the five section routes the design has, with honest empty states
> 6a7fe8b fix(web): real cars only in the catalogue, a finished missing-photo panel, and the footer mark
> 0140e9d docs(design): map the 12 reference pages to routes and extract the page-1 car images
> 06abe17 feat(web): match the owner's reference design on home, catalogue, car page and compare
> 5ec7906 feat(i18n): put every Arabic UI string in Modern Standard Arabic
> 2ba7a9c fix(studio): paint the preset controls from identity tokens
> 30bd8aa chore(design): contrast gate, wider axe/layout coverage, Phase A record
> 776fcf4 feat(web): VISION identity, one design system, footer and UI states (Phase A)
```

## 3. `git diff --stat`

```text
 .github/workflows/ci.yml                           |    24 +
 .prettierignore                                    |     5 +
 apps/api/src/vehicles/list-vehicles.dto.ts         |    34 +-
 apps/api/src/vehicles/vehicle.types.ts             |    55 +-
 apps/api/src/vehicles/vehicles.service.ts          |   146 +-
 apps/web/messages/ar.json                          |   972 +-
 apps/web/messages/en.json                          |   939 +-
 apps/web/package.json                              |     5 +-
 .../car-audi-a3-sedan-35-tfsi-2025-de-4b61d47a.jpg |   Bin 0 -> 216254 bytes
 .../cars/car-audi-a5-sedan-2026-de-cc793134.jpg    |   Bin 0 -> 218117 bytes
 .../cars/car-audi-a6-sedan-2026-de-860a703c.jpg    |   Bin 0 -> 192028 bytes
 .../cars/car-audi-q3-35-tfsi-2025-de-96de182f.jpg  |   Bin 0 -> 285757 bytes
 .../public/cars/car-audi-q5-2026-de-9a843416.jpg   |   Bin 0 -> 262338 bytes
 .../public/cars/car-audi-q7-2026-de-3f82d630.jpg   |   Bin 0 -> 293829 bytes
 .../public/cars/car-audi-q8-2026-de-f39d959f.jpg   |   Bin 0 -> 273822 bytes
 .../car-bmw-3-series-320i-2025-eg-3064abae.jpg     |   Bin 0 -> 233988 bytes
 .../car-bmw-3-series-330i-2025-eg-03acb43e.jpg     |   Bin 0 -> 192781 bytes
 .../car-chery-tiggo-4-urban-2027-au-e1601dcd.jpg   |   Bin 0 -> 243892 bytes
 .../car-chery-tiggo-7-pro-max-2025-eg-f58fa368.jpg |   Bin 0 -> 257683 bytes
 ...iggo-7-pro-special-edition-2025-au-f58fa368.jpg |   Bin 0 -> 257683 bytes
 ...ery-tiggo-8-pro-max-luxury-2025-eg-173d4132.jpg |   Bin 0 -> 226251 bytes
 ...ggo-8-pro-max-ultimate-awd-2024-au-cf6d1263.jpg |   Bin 0 -> 278669 bytes
 .../cars/car-exeed-vx-comfort-eg-0badf097.jpg      |   Bin 0 -> 250281 bytes
 .../cars/car-exeed-vx-luxury-eg-0badf097.jpg       |   Bin 0 -> 250281 bytes
 ...undai-tucson-1-6-t-gdi-awd-2025-au-34ed500d.jpg |   Bin 0 -> 265053 bytes
 .../car-kia-carnival-diesel-2027-au-026e71df.jpg   |   Bin 0 -> 270596 bytes
 .../public/cars/car-kia-ev5-air-eg-49f0320c.jpg    |   Bin 0 -> 195459 bytes
 .../cars/car-kia-k4-1-6-turbo-2026-au-2600a125.jpg |   Bin 0 -> 246516 bytes
 .../car-kia-seltos-hev-fwd-2027-au-30291483.jpg    |   Bin 0 -> 217611 bytes
 ...ar-kia-sportage-diesel-awd-2027-au-04088f54.jpg |   Bin 0 -> 232491 bytes
 .../cars/car-lexus-es-250-awd-2025-ca-da961e54.jpg |   Bin 0 -> 295097 bytes
 ...ercedes-benz-c-class-c-180-2026-eg-2caa7bd6.jpg |   Bin 0 -> 249252 bytes
 ...ercedes-benz-e-class-e-200-2027-eg-b7474cac.jpg |   Bin 0 -> 253506 bytes
 .../car-mercedes-benz-gla-200-2026-eg-3b3ac3b1.jpg |   Bin 0 -> 262890 bytes
 ...rcedes-benz-glc-200-4matic-2027-eg-c7bdc724.jpg |   Bin 0 -> 299359 bytes
 .../public/cars/car-mg-cyberster-eg-7d6f069b.jpg   |   Bin 0 -> 231940 bytes
 .../public/cars/car-mg-g50-plus-eg-2256c032.jpg    |   Bin 0 -> 231015 bytes
 apps/web/public/cars/car-mg-gt-eg-e880a189.jpg     |   Bin 0 -> 247664 bytes
 apps/web/public/cars/car-mg-hs-eg-f995a51c.jpg     |   Bin 0 -> 198226 bytes
 .../cars/car-mg-mg7-luxury-2025-eg-013e993c.jpg    |   Bin 0 -> 271248 bytes
 apps/web/public/cars/car-mg-one-eg-62193a63.jpg    |   Bin 0 -> 268742 bytes
 .../public/cars/car-mg-rx5-plus-eg-2f239009.jpg    |   Bin 0 -> 282534 bytes
 apps/web/public/cars/car-mg-rx9-eg-c87ef4af.jpg    |   Bin 0 -> 280820 bytes
 .../car-mitsubishi-xpander-hl-2026-sa-f14adb74.jpg |   Bin 0 -> 296854 bytes
 .../cars/car-nissan-qashqai-2025-au-82472a49.jpg   |   Bin 0 -> 218445 bytes
 .../cars/car-nissan-sunny-mid-2025-eg-aec2517f.jpg |   Bin 0 -> 255707 bytes
 ...car-nissan-x-trail-2-5-fwd-2025-au-1e6df132.jpg |   Bin 0 -> 264118 bytes
 .../cars/car-renault-austral-eg-14c157f8.jpg       |   Bin 0 -> 252054 bytes
 .../public/cars/car-renault-boreal-eg-ad912cda.jpg |   Bin 0 -> 243404 bytes
 .../public/cars/car-renault-duster-eg-1db66150.jpg |   Bin 0 -> 279576 bytes
 .../cars/car-renault-kardian-eg-58507937.jpg       |   Bin 0 -> 225756 bytes
 .../cars/car-renault-megane-1-6-eg-5c20e6d5.jpg    |   Bin 0 -> 234724 bytes
 .../cars/car-renault-taliant-eg-7899a9dd.jpg       |   Bin 0 -> 201092 bytes
 .../car-toyota-4runner-sr5-2025-ca-89c3aac8.jpg    |   Bin 0 -> 256412 bytes
 .../cars/car-toyota-camry-se-2025-ca-223ab6f7.jpg  |   Bin 0 -> 240483 bytes
 ...car-toyota-corolla-1-5-xli-2025-sa-9800c3d2.jpg |   Bin 0 -> 240454 bytes
 .../car-toyota-corolla-2-0-2025-ca-7d538124.jpg    |   Bin 0 -> 192967 bytes
 ...ar-toyota-corolla-cross-le-2025-ca-307117d6.jpg |   Bin 0 -> 170445 bytes
 .../car-toyota-crown-limited-2025-ca-656f4f59.jpg  |   Bin 0 -> 233097 bytes
 .../car-toyota-rav4-le-awd-2025-ca-7e2a5fac.jpg    |   Bin 0 -> 220167 bytes
 ...car-toyota-sequoia-limited-2025-ca-aa411062.jpg |   Bin 0 -> 250668 bytes
 .../cars/car-toyota-sienna-le-2025-ca-3c11e0af.jpg |   Bin 0 -> 250598 bytes
 apps/web/public/images/hero/hero-ltr-desktop.avif  |   Bin 74882 -> 0 bytes
 apps/web/public/images/hero/hero-ltr-desktop.jpg   |   Bin 233623 -> 117915 bytes
 apps/web/public/images/hero/hero-ltr-desktop.webp  |   Bin 127826 -> 69990 bytes
 .../public/images/hero/hero-ltr-mobile-1000.avif   |   Bin 44319 -> 0 bytes
 .../public/images/hero/hero-ltr-mobile-1000.jpg    |   Bin 129644 -> 39917 bytes
 .../public/images/hero/hero-ltr-mobile-1000.webp   |   Bin 75178 -> 26668 bytes
 .../public/images/hero/hero-ltr-mobile-780.avif    |   Bin 29874 -> 0 bytes
 .../web/public/images/hero/hero-ltr-mobile-780.jpg |   Bin 83478 -> 26912 bytes
 .../public/images/hero/hero-ltr-mobile-780.webp    |   Bin 49330 -> 18582 bytes
 apps/web/public/images/hero/hero-rtl-desktop.avif  |   Bin 73317 -> 0 bytes
 apps/web/public/images/hero/hero-rtl-desktop.jpg   |   Bin 233555 -> 118079 bytes
 apps/web/public/images/hero/hero-rtl-desktop.webp  |   Bin 125512 -> 68476 bytes
 .../public/images/hero/hero-rtl-mobile-1000.avif   |   Bin 43872 -> 0 bytes
 .../public/images/hero/hero-rtl-mobile-1000.jpg    |   Bin 129672 -> 39883 bytes
 .../public/images/hero/hero-rtl-mobile-1000.webp   |   Bin 74418 -> 25874 bytes
 .../public/images/hero/hero-rtl-mobile-780.avif    |   Bin 29061 -> 0 bytes
 .../web/public/images/hero/hero-rtl-mobile-780.jpg |   Bin 83444 -> 26952 bytes
 .../public/images/hero/hero-rtl-mobile-780.webp    |   Bin 49046 -> 17862 bytes
 apps/web/public/images/maps/world-ne-110m.svg      |     1 +
 .../vehicles/ai/ford-mustang-gt-2024-173c0245.jpg  |   Bin 0 -> 119769 bytes
 .../ai/honda-civic-type-r-2023-15292564.jpg        |   Bin 0 -> 119314 bytes
 .../images/vehicles/ai/honda-crv-2024-764c1267.jpg |   Bin 0 -> 118456 bytes
 apps/web/public/images/vehicles/ai/manifest.json   |    56 +
 .../images/vehicles/ai/mazda-mx5-2024-7d606552.jpg |   Bin 0 -> 109591 bytes
 .../vehicles/ai/toyota-gr86-2022-060ed78d.jpg      |   Bin 0 -> 118741 bytes
 .../vehicles/design-reference/car-gallery-main.png |   Bin 0 -> 84681 bytes
 .../design-reference/car-gallery-thumb-1.png       |   Bin 0 -> 3914 bytes
 .../vehicles/design-reference/card-aero-gt-ev.png  |   Bin 0 -> 15385 bytes
 .../design-reference/card-apex-horizon.png         |   Bin 0 -> 20454 bytes
 .../vehicles/design-reference/card-stryker-s9.png  |   Bin 0 -> 17341 bytes
 .../design-reference/card-zenith-e-series.png      |   Bin 0 -> 17645 bytes
 .../vehicles/design-reference/cars-aero-gt-ev.png  |   Bin 0 -> 22255 bytes
 .../design-reference/cars-apex-horizon.png         |   Bin 0 -> 29875 bytes
 .../vehicles/design-reference/cars-stryker-s9.png  |   Bin 0 -> 21550 bytes
 .../vehicles/design-reference/cars-titan-x-suv.png |   Bin 0 -> 34264 bytes
 .../vehicles/design-reference/cars-veloce-r8.png   |   Bin 0 -> 31336 bytes
 .../design-reference/cars-zenith-e-series.png      |   Bin 0 -> 19028 bytes
 .../design-reference/compare-aero-gt-ev.png        |   Bin 0 -> 12187 bytes
 .../design-reference/compare-apex-horizon.png      |   Bin 0 -> 16678 bytes
 .../design-reference/compare-stryker-s9.png        |   Bin 0 -> 15893 bytes
 .../design-reference/garage-aero-gt-ev.png         |   Bin 0 -> 19601 bytes
 .../design-reference/garage-apex-horizon.png       |   Bin 0 -> 20055 bytes
 .../design-reference/garage-stryker-s9.png         |   Bin 0 -> 21866 bytes
 .../design-reference/garage-zenith-e-series.png    |   Bin 0 -> 21281 bytes
 .../vehicles/design-reference/home-hero-car.png    |   Bin 0 -> 76428 bytes
 .../images/vehicles/design-reference/manifest.json |   192 +
 apps/web/public/models/stage-hero.webp             |   Bin 0 -> 196270 bytes
 apps/web/public/studio/avatar.webp                 |   Bin 0 -> 2580 bytes
 apps/web/public/studio/wheel-aeroblade.webp        |   Bin 0 -> 26446 bytes
 apps/web/public/studio/wheel-trackx.webp           |   Bin 0 -> 24386 bytes
 apps/web/public/studio/wheel-vspec.webp            |   Bin 0 -> 36038 bytes
 apps/web/scripts/axe.mjs                           |    24 +
 apps/web/scripts/check-contrast.mjs                |   104 +
 apps/web/scripts/icon-sizing.test.mjs              |    83 +
 apps/web/scripts/layout-bounds.mjs                 |    11 +
 apps/web/scripts/measure-3d-ttfv-tti.mjs           |    17 +-
 apps/web/scripts/nav-scope.test.mjs                |    64 +
 apps/web/scripts/photo-coverage.test.mjs           |    83 +
 apps/web/scripts/token-usage.test.mjs              |    49 +
 apps/web/src/app/[locale]/about/page.tsx           |    26 +
 apps/web/src/app/[locale]/account/page.tsx         |    83 +
 apps/web/src/app/[locale]/cars/[id]/page.tsx       |   526 +-
 apps/web/src/app/[locale]/cars/compare/page.tsx    |   161 +
 apps/web/src/app/[locale]/cars/page.tsx            |    84 +-
 apps/web/src/app/[locale]/community/page.tsx       |   102 +
 apps/web/src/app/[locale]/contact/page.tsx         |    38 +
 apps/web/src/app/[locale]/dealers/page.tsx         |    60 +
 apps/web/src/app/[locale]/error.tsx                |    53 +
 apps/web/src/app/[locale]/garage/page.tsx          |   114 +
 apps/web/src/app/[locale]/layout.tsx               |   231 +-
 apps/web/src/app/[locale]/loading.tsx              |    25 +
 apps/web/src/app/[locale]/login/LoginForm.tsx      |     6 +-
 apps/web/src/app/[locale]/login/page.tsx           |    81 +-
 apps/web/src/app/[locale]/markets/page.tsx         |   390 +
 apps/web/src/app/[locale]/not-found.tsx            |    26 +-
 apps/web/src/app/[locale]/page.tsx                 |   669 +-
 apps/web/src/app/[locale]/privacy/page.tsx         |    26 +
 apps/web/src/app/[locale]/services/page.tsx        |    65 +
 apps/web/src/app/[locale]/sign-in/SignInCard.tsx   |    88 +
 apps/web/src/app/[locale]/sign-in/page.tsx         |    77 +
 apps/web/src/app/[locale]/studio/page.tsx          |   550 +-
 apps/web/src/app/[locale]/terms/page.tsx           |    26 +
 apps/web/src/app/[locale]/workshops/page.tsx       |    56 +
 apps/web/src/app/global-error.tsx                  |    63 +
 apps/web/src/app/globals.css                       |  8803 ++++++++--
 apps/web/src/components/BrandLogo.tsx              |    45 +
 apps/web/src/components/BrandMark.tsx              |    44 +
 apps/web/src/components/CarTabs.tsx                |    46 +
 apps/web/src/components/CarsBrowser.tsx            |   706 +-
 apps/web/src/components/CompareBoard.tsx           |   399 +
 apps/web/src/components/ContentPage.tsx            |    38 +
 apps/web/src/components/DealerFlow.tsx             |    60 +
 apps/web/src/components/DealersBrowser.tsx         |   314 +
 apps/web/src/components/FeaturedVehicles.tsx       |   255 +
 apps/web/src/components/OfflineNotice.tsx          |    53 +
 apps/web/src/components/SectionScaffold.tsx        |    78 +
 apps/web/src/components/SiteFooter.tsx             |   116 +
 apps/web/src/components/StageFullscreen.tsx        |    55 +
 apps/web/src/components/StateBlock.tsx             |   107 +
 apps/web/src/components/StudioLaunch.tsx           |    33 +-
 apps/web/src/components/StudioShell.tsx            |   100 +
 apps/web/src/components/StudioViewer.tsx           |   498 +-
 apps/web/src/components/VehiclePhoto.tsx           |    70 +
 apps/web/src/components/WorkshopsBrowser.tsx       |   297 +
 apps/web/src/components/brand-marks.ts             |   106 +
 apps/web/src/components/werks/CarArt.tsx           |     2 +
 apps/web/src/components/werks/Icons.tsx            |    75 +-
 apps/web/src/components/werks/OptionThumb.tsx      |    27 +-
 apps/web/src/data/cars-pass.json                   | 17205 +++++++++++++++++++
 apps/web/src/data/dealers.json                     | 10086 +++++++++++
 apps/web/src/data/workshops.json                   |  5816 +++++++
 apps/web/src/i18n/routing.ts                       |     6 +-
 apps/web/src/lib/api.ts                            |    72 +-
 apps/web/src/lib/camera-presets.ts                 |   115 +-
 apps/web/src/lib/car-photos.ts                     |   134 +
 apps/web/src/lib/catalogue.ts                      |    24 +
 apps/web/src/lib/dealers.ts                        |   100 +
 apps/web/src/lib/vehicle-design-images.ts          |   146 +
 apps/web/src/lib/vehicle-photos.ts                 |   106 +
 apps/web/src/lib/workshops.ts                      |   122 +
 docs/data/cars-pass-tiers-2026-12-10T1220Z.txt     |   159 +
 docs/design/VISION-DESIGN-MAP.md                   |    41 +
 docs/design/VISION-PAGE-AUDIT.md                   |   164 +
 docs/design/VISION-PHASE-A.md                      |    40 +
 docs/design/VISION-VEHICLE-IMAGE-PIPELINE.md       |    49 +
 docs/evidence/migration-0006-verify.txt            |    20 +
 docs/evidence/migration-0007-verify.txt            |    10 +
 docs/evidence/migration-0008-verify.txt            |     6 +
 docs/licenses/3d-models.json                       |    15 +-
 docs/licenses/images.json                          |   364 +-
 docs/reference/ref-01-spec.md                      |    88 +
 docs/reports/VISION-REVIEW.md                      |   202 +
 docs/reports/VISION-review-notes.md                |   121 +
 package.json                                       |     5 +-
 .../0006_vehicle_price_and_acceleration.sql        |    73 +
 .../db/migrations/0007_model_year_nullable.sql     |    61 +
 packages/db/migrations/0008_car_row_uniqueness.sql |    62 +
 packages/db/scripts/import-cars-pass.mjs           |   483 +
 packages/db/src/generated/db-types.ts              |     4 +
 packages/ui/src/tokens.css                         |   473 +-
 scripts/build-review-bundle.sh                     |   126 +
 scripts/dev-db.mjs                                 |    48 +
 scripts/verify-migration-0006.mjs                  |   221 +
 scripts/verify-migration-0007.mjs                  |   130 +
 scripts/verify-migration-0008.mjs                  |   157 +
 207 files changed, 53320 insertions(+), 2551 deletions(-)
```

## 4. `git diff --name-status`

`A` added, `M` modified, `D` deleted, `R` renamed.

```text
M	.github/workflows/ci.yml
M	.prettierignore
M	apps/api/src/vehicles/list-vehicles.dto.ts
M	apps/api/src/vehicles/vehicle.types.ts
M	apps/api/src/vehicles/vehicles.service.ts
M	apps/web/messages/ar.json
M	apps/web/messages/en.json
M	apps/web/package.json
A	apps/web/public/cars/car-audi-a3-sedan-35-tfsi-2025-de-4b61d47a.jpg
A	apps/web/public/cars/car-audi-a5-sedan-2026-de-cc793134.jpg
A	apps/web/public/cars/car-audi-a6-sedan-2026-de-860a703c.jpg
A	apps/web/public/cars/car-audi-q3-35-tfsi-2025-de-96de182f.jpg
A	apps/web/public/cars/car-audi-q5-2026-de-9a843416.jpg
A	apps/web/public/cars/car-audi-q7-2026-de-3f82d630.jpg
A	apps/web/public/cars/car-audi-q8-2026-de-f39d959f.jpg
A	apps/web/public/cars/car-bmw-3-series-320i-2025-eg-3064abae.jpg
A	apps/web/public/cars/car-bmw-3-series-330i-2025-eg-03acb43e.jpg
A	apps/web/public/cars/car-chery-tiggo-4-urban-2027-au-e1601dcd.jpg
A	apps/web/public/cars/car-chery-tiggo-7-pro-max-2025-eg-f58fa368.jpg
A	apps/web/public/cars/car-chery-tiggo-7-pro-special-edition-2025-au-f58fa368.jpg
A	apps/web/public/cars/car-chery-tiggo-8-pro-max-luxury-2025-eg-173d4132.jpg
A	apps/web/public/cars/car-chery-tiggo-8-pro-max-ultimate-awd-2024-au-cf6d1263.jpg
A	apps/web/public/cars/car-exeed-vx-comfort-eg-0badf097.jpg
A	apps/web/public/cars/car-exeed-vx-luxury-eg-0badf097.jpg
A	apps/web/public/cars/car-hyundai-tucson-1-6-t-gdi-awd-2025-au-34ed500d.jpg
A	apps/web/public/cars/car-kia-carnival-diesel-2027-au-026e71df.jpg
A	apps/web/public/cars/car-kia-ev5-air-eg-49f0320c.jpg
A	apps/web/public/cars/car-kia-k4-1-6-turbo-2026-au-2600a125.jpg
A	apps/web/public/cars/car-kia-seltos-hev-fwd-2027-au-30291483.jpg
A	apps/web/public/cars/car-kia-sportage-diesel-awd-2027-au-04088f54.jpg
A	apps/web/public/cars/car-lexus-es-250-awd-2025-ca-da961e54.jpg
A	apps/web/public/cars/car-mercedes-benz-c-class-c-180-2026-eg-2caa7bd6.jpg
A	apps/web/public/cars/car-mercedes-benz-e-class-e-200-2027-eg-b7474cac.jpg
A	apps/web/public/cars/car-mercedes-benz-gla-200-2026-eg-3b3ac3b1.jpg
A	apps/web/public/cars/car-mercedes-benz-glc-200-4matic-2027-eg-c7bdc724.jpg
A	apps/web/public/cars/car-mg-cyberster-eg-7d6f069b.jpg
A	apps/web/public/cars/car-mg-g50-plus-eg-2256c032.jpg
A	apps/web/public/cars/car-mg-gt-eg-e880a189.jpg
A	apps/web/public/cars/car-mg-hs-eg-f995a51c.jpg
A	apps/web/public/cars/car-mg-mg7-luxury-2025-eg-013e993c.jpg
A	apps/web/public/cars/car-mg-one-eg-62193a63.jpg
A	apps/web/public/cars/car-mg-rx5-plus-eg-2f239009.jpg
A	apps/web/public/cars/car-mg-rx9-eg-c87ef4af.jpg
A	apps/web/public/cars/car-mitsubishi-xpander-hl-2026-sa-f14adb74.jpg
A	apps/web/public/cars/car-nissan-qashqai-2025-au-82472a49.jpg
A	apps/web/public/cars/car-nissan-sunny-mid-2025-eg-aec2517f.jpg
A	apps/web/public/cars/car-nissan-x-trail-2-5-fwd-2025-au-1e6df132.jpg
A	apps/web/public/cars/car-renault-austral-eg-14c157f8.jpg
A	apps/web/public/cars/car-renault-boreal-eg-ad912cda.jpg
A	apps/web/public/cars/car-renault-duster-eg-1db66150.jpg
A	apps/web/public/cars/car-renault-kardian-eg-58507937.jpg
A	apps/web/public/cars/car-renault-megane-1-6-eg-5c20e6d5.jpg
A	apps/web/public/cars/car-renault-taliant-eg-7899a9dd.jpg
A	apps/web/public/cars/car-toyota-4runner-sr5-2025-ca-89c3aac8.jpg
A	apps/web/public/cars/car-toyota-camry-se-2025-ca-223ab6f7.jpg
A	apps/web/public/cars/car-toyota-corolla-1-5-xli-2025-sa-9800c3d2.jpg
A	apps/web/public/cars/car-toyota-corolla-2-0-2025-ca-7d538124.jpg
A	apps/web/public/cars/car-toyota-corolla-cross-le-2025-ca-307117d6.jpg
A	apps/web/public/cars/car-toyota-crown-limited-2025-ca-656f4f59.jpg
A	apps/web/public/cars/car-toyota-rav4-le-awd-2025-ca-7e2a5fac.jpg
A	apps/web/public/cars/car-toyota-sequoia-limited-2025-ca-aa411062.jpg
A	apps/web/public/cars/car-toyota-sienna-le-2025-ca-3c11e0af.jpg
D	apps/web/public/images/hero/hero-ltr-desktop.avif
M	apps/web/public/images/hero/hero-ltr-desktop.jpg
M	apps/web/public/images/hero/hero-ltr-desktop.webp
D	apps/web/public/images/hero/hero-ltr-mobile-1000.avif
M	apps/web/public/images/hero/hero-ltr-mobile-1000.jpg
M	apps/web/public/images/hero/hero-ltr-mobile-1000.webp
D	apps/web/public/images/hero/hero-ltr-mobile-780.avif
M	apps/web/public/images/hero/hero-ltr-mobile-780.jpg
M	apps/web/public/images/hero/hero-ltr-mobile-780.webp
D	apps/web/public/images/hero/hero-rtl-desktop.avif
M	apps/web/public/images/hero/hero-rtl-desktop.jpg
M	apps/web/public/images/hero/hero-rtl-desktop.webp
D	apps/web/public/images/hero/hero-rtl-mobile-1000.avif
M	apps/web/public/images/hero/hero-rtl-mobile-1000.jpg
M	apps/web/public/images/hero/hero-rtl-mobile-1000.webp
D	apps/web/public/images/hero/hero-rtl-mobile-780.avif
M	apps/web/public/images/hero/hero-rtl-mobile-780.jpg
M	apps/web/public/images/hero/hero-rtl-mobile-780.webp
A	apps/web/public/images/maps/world-ne-110m.svg
A	apps/web/public/images/vehicles/ai/ford-mustang-gt-2024-173c0245.jpg
A	apps/web/public/images/vehicles/ai/honda-civic-type-r-2023-15292564.jpg
A	apps/web/public/images/vehicles/ai/honda-crv-2024-764c1267.jpg
A	apps/web/public/images/vehicles/ai/manifest.json
A	apps/web/public/images/vehicles/ai/mazda-mx5-2024-7d606552.jpg
A	apps/web/public/images/vehicles/ai/toyota-gr86-2022-060ed78d.jpg
A	apps/web/public/images/vehicles/design-reference/car-gallery-main.png
A	apps/web/public/images/vehicles/design-reference/car-gallery-thumb-1.png
A	apps/web/public/images/vehicles/design-reference/card-aero-gt-ev.png
A	apps/web/public/images/vehicles/design-reference/card-apex-horizon.png
A	apps/web/public/images/vehicles/design-reference/card-stryker-s9.png
A	apps/web/public/images/vehicles/design-reference/card-zenith-e-series.png
A	apps/web/public/images/vehicles/design-reference/cars-aero-gt-ev.png
A	apps/web/public/images/vehicles/design-reference/cars-apex-horizon.png
A	apps/web/public/images/vehicles/design-reference/cars-stryker-s9.png
A	apps/web/public/images/vehicles/design-reference/cars-titan-x-suv.png
A	apps/web/public/images/vehicles/design-reference/cars-veloce-r8.png
A	apps/web/public/images/vehicles/design-reference/cars-zenith-e-series.png
A	apps/web/public/images/vehicles/design-reference/compare-aero-gt-ev.png
A	apps/web/public/images/vehicles/design-reference/compare-apex-horizon.png
A	apps/web/public/images/vehicles/design-reference/compare-stryker-s9.png
A	apps/web/public/images/vehicles/design-reference/garage-aero-gt-ev.png
A	apps/web/public/images/vehicles/design-reference/garage-apex-horizon.png
A	apps/web/public/images/vehicles/design-reference/garage-stryker-s9.png
A	apps/web/public/images/vehicles/design-reference/garage-zenith-e-series.png
A	apps/web/public/images/vehicles/design-reference/home-hero-car.png
A	apps/web/public/images/vehicles/design-reference/manifest.json
A	apps/web/public/models/stage-hero.webp
A	apps/web/public/studio/avatar.webp
A	apps/web/public/studio/wheel-aeroblade.webp
A	apps/web/public/studio/wheel-trackx.webp
A	apps/web/public/studio/wheel-vspec.webp
M	apps/web/scripts/axe.mjs
A	apps/web/scripts/check-contrast.mjs
A	apps/web/scripts/icon-sizing.test.mjs
M	apps/web/scripts/layout-bounds.mjs
M	apps/web/scripts/measure-3d-ttfv-tti.mjs
A	apps/web/scripts/nav-scope.test.mjs
A	apps/web/scripts/photo-coverage.test.mjs
A	apps/web/scripts/token-usage.test.mjs
A	apps/web/src/app/[locale]/about/page.tsx
A	apps/web/src/app/[locale]/account/page.tsx
M	apps/web/src/app/[locale]/cars/[id]/page.tsx
A	apps/web/src/app/[locale]/cars/compare/page.tsx
M	apps/web/src/app/[locale]/cars/page.tsx
A	apps/web/src/app/[locale]/community/page.tsx
A	apps/web/src/app/[locale]/contact/page.tsx
A	apps/web/src/app/[locale]/dealers/page.tsx
A	apps/web/src/app/[locale]/error.tsx
A	apps/web/src/app/[locale]/garage/page.tsx
M	apps/web/src/app/[locale]/layout.tsx
A	apps/web/src/app/[locale]/loading.tsx
M	apps/web/src/app/[locale]/login/LoginForm.tsx
M	apps/web/src/app/[locale]/login/page.tsx
A	apps/web/src/app/[locale]/markets/page.tsx
M	apps/web/src/app/[locale]/not-found.tsx
M	apps/web/src/app/[locale]/page.tsx
A	apps/web/src/app/[locale]/privacy/page.tsx
A	apps/web/src/app/[locale]/services/page.tsx
A	apps/web/src/app/[locale]/sign-in/SignInCard.tsx
A	apps/web/src/app/[locale]/sign-in/page.tsx
M	apps/web/src/app/[locale]/studio/page.tsx
A	apps/web/src/app/[locale]/terms/page.tsx
A	apps/web/src/app/[locale]/workshops/page.tsx
A	apps/web/src/app/global-error.tsx
M	apps/web/src/app/globals.css
A	apps/web/src/components/BrandLogo.tsx
A	apps/web/src/components/BrandMark.tsx
A	apps/web/src/components/CarTabs.tsx
M	apps/web/src/components/CarsBrowser.tsx
A	apps/web/src/components/CompareBoard.tsx
A	apps/web/src/components/ContentPage.tsx
A	apps/web/src/components/DealerFlow.tsx
A	apps/web/src/components/DealersBrowser.tsx
A	apps/web/src/components/FeaturedVehicles.tsx
A	apps/web/src/components/OfflineNotice.tsx
A	apps/web/src/components/SectionScaffold.tsx
A	apps/web/src/components/SiteFooter.tsx
A	apps/web/src/components/StageFullscreen.tsx
A	apps/web/src/components/StateBlock.tsx
M	apps/web/src/components/StudioLaunch.tsx
A	apps/web/src/components/StudioShell.tsx
M	apps/web/src/components/StudioViewer.tsx
A	apps/web/src/components/VehiclePhoto.tsx
A	apps/web/src/components/WorkshopsBrowser.tsx
A	apps/web/src/components/brand-marks.ts
M	apps/web/src/components/werks/CarArt.tsx
M	apps/web/src/components/werks/Icons.tsx
M	apps/web/src/components/werks/OptionThumb.tsx
A	apps/web/src/data/cars-pass.json
A	apps/web/src/data/dealers.json
A	apps/web/src/data/workshops.json
M	apps/web/src/i18n/routing.ts
M	apps/web/src/lib/api.ts
M	apps/web/src/lib/camera-presets.ts
A	apps/web/src/lib/car-photos.ts
A	apps/web/src/lib/catalogue.ts
A	apps/web/src/lib/dealers.ts
A	apps/web/src/lib/vehicle-design-images.ts
A	apps/web/src/lib/vehicle-photos.ts
A	apps/web/src/lib/workshops.ts
A	docs/data/cars-pass-tiers-2026-12-10T1220Z.txt
A	docs/design/VISION-DESIGN-MAP.md
A	docs/design/VISION-PAGE-AUDIT.md
A	docs/design/VISION-PHASE-A.md
A	docs/design/VISION-VEHICLE-IMAGE-PIPELINE.md
A	docs/evidence/migration-0006-verify.txt
A	docs/evidence/migration-0007-verify.txt
A	docs/evidence/migration-0008-verify.txt
M	docs/licenses/3d-models.json
M	docs/licenses/images.json
A	docs/reference/ref-01-spec.md
A	docs/reports/VISION-REVIEW.md
A	docs/reports/VISION-review-notes.md
M	package.json
A	packages/db/migrations/0006_vehicle_price_and_acceleration.sql
A	packages/db/migrations/0007_model_year_nullable.sql
A	packages/db/migrations/0008_car_row_uniqueness.sql
A	packages/db/scripts/import-cars-pass.mjs
M	packages/db/src/generated/db-types.ts
M	packages/ui/src/tokens.css
A	scripts/build-review-bundle.sh
A	scripts/dev-db.mjs
A	scripts/verify-migration-0006.mjs
A	scripts/verify-migration-0007.mjs
A	scripts/verify-migration-0008.mjs
```

## 5. Migration and SQL files in the diff

Matched by path (`.sql`, a `migrations/` directory, a `migrations.ts` entry point, or `schema.prisma`): **3 file(s)**, of which 3 added, 0 modified, 0 deleted.

| Status | Path                                                             |
| ------ | ---------------------------------------------------------------- |
| A      | `packages/db/migrations/0006_vehicle_price_and_acceleration.sql` |
| A      | `packages/db/migrations/0007_model_year_nullable.sql`            |
| A      | `packages/db/migrations/0008_car_row_uniqueness.sql`             |

Rules that apply to these files when the merge is eventually done: a migration is a new file with an Up and a
Down block, an applied migration is never edited, and migrations land in filename order. Any
`migrations.ts` entry point or ordering list has to agree with the set of files that arrive.

## 6. Proposed merge plan — to be executed later, only with the owner’s approval

> خطة دمج مقترحة — للتنفيذ لاحقًا بموافقة المالك فقط

Nothing below has been executed. This section is a proposal for the owner to approve, reject or change.

1. **Decide the target.** If `main` is an ancestor of `feat/vision-phase-a` (it is), the merge is a fast-forward: no conflict resolution, no merge commit needed, and the only review work is reading the diff.
2. **Land in batches, not in one merge.** Group the changed files by area (database/migrations, API, web, data, scripts/docs) and take one batch per pull request, in that order. Migrations go first and alone, so a failing migration is isolated from application changes.
3. **Re-run the gates on the merged result**, not on the branch: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, plus the migration rollback test for any schema batch.
4. **Keep the head branch** until the merged result has been verified on `main`; close it only afterwards, on the owner’s word.
5. **Approval gate.** No merge to `main` happens without the owner’s explicit written approval for that specific pull request, per the standing rule recorded for this repository.

## 7. How this report was produced

The Markdown is then formatted with prettier so `pnpm format:check` stays green:

```text
npx prettier@3 --write docs/reports/branch-diff-main-vs-phase-a.md
```

Commands behind every number and block above:

```text
node scripts/branch-diff.ts
git rev-parse main
git rev-list --left-right --count main...origin/feat/vision-phase-a
git log --oneline --left-right main...origin/feat/vision-phase-a
git diff --stat main...origin/feat/vision-phase-a
git diff --name-status main...origin/feat/vision-phase-a
git diff --numstat main...origin/feat/vision-phase-a
```
