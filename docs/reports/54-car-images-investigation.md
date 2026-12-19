# The 54 catalogue pictures — where they came from

Order 018, 2026-12-14. The question: the 54 files in `apps/web/public/cars/` are on the
catalogue cards, and nothing records where they came from. This is what the repository
itself can establish, and what it cannot.

**Finding: the source is not recorded anywhere.** All 54 files arrived on 2026-12-10 in 11
commits by two git identities (`VISION`, `VISION build`), with no URL, no author, no licence
and no generator named in any commit message, in the licence record, or in the files' own
metadata. The licence record that lists them (`cars-pass-images` in `docs/licenses/images.json`)
has no `license`, `author`, `sourceUrl` or `commercialUseAllowed` field at all — only a note
calling them "generated illustrations supplied with the catalogue pass". That note is a
description, not a rights basis. Until the owner names the source and its terms, no file has
a licence that allows display, and every one of them is `not_displayed`.

## What each file's history says

`git log --follow --diff-filter=A` per file, and `git log --all -- apps/web/public/cars/`
for the directory. Every file was added in one of these 11 commits:

| Commit     | Date       | Author       | Files | Subject                                                                                              |
| ---------- | ---------- | ------------ | ----- | ---------------------------------------------------------------------------------------------------- |
| `4a719ec7` | 2026-12-10 | VISION       | 8     | studio: the stage is the generated Aero-GT hero, and the launch control is gone                      |
| `5ad0b8b9` | 2026-12-10 | VISION build | 1     | studio: the screen rebuilt against design page 07                                                    |
| `6f1b8ab0` | 2026-12-10 | VISION build | 9     | feat(home): build ref-01 against the frame, with the brand row computed and nulls rendered as a dash |
| `706530ea` | 2026-12-10 | VISION build | 4     | feat(home): dark-floor hero render, card chips carry the price, frame's copy                         |
| `8c7a9666` | 2026-12-10 | VISION build | 4     | data(home): catalogue 53 rows, 13 marques, 19 priced in EGP                                          |
| `95924ca0` | 2026-12-10 | VISION build | 1     | data(home): catalogue 54 rows, 20 priced in EGP, Kia EV5 added                                       |
| `9c06d572` | 2026-12-10 | VISION build | 5     | data(home): catalogue 43 rows with the Egyptian prices, five MG photos                               |
| `ce103987` | 2026-12-10 | VISION build | 9     | catalogue: the 25-car pass and its nine photographs                                                  |
| `e1f696aa` | 2026-12-10 | VISION build | 3     | catalogue: the 12-car pass and its four new photographs, in place for the home band                  |
| `eb406de1` | 2026-12-10 | VISION build | 6     | data(home): catalogue 49 rows, 15 priced in EGP, six more photos                                     |
| `f2abfa2e` | 2026-12-10 | VISION build | 4     | studio: measured values are white, captions are green, the bar matches the reference                 |

Two of the commit bodies carry a sentence about the pictures:

- `ce103987`: "The owner's final pass: 25 vehicles across 8 marques, with the four photographs
  that were missing … The five new Toyota files carry a VISION watermark in the lower right
  corner and are being replaced by the owner; the licence record says so and the home band
  will not use them until the clean files arrive." A watermark is not a licence, and the
  commit does not say where the other 20 came from.
- `e1f696aa`, `706530ea`, `6f1b8ab0`, `8c7a9666`, `9c06d572`, `eb406de1`, `95924ca0` call the
  files "photographs" and "photos"; `cars-pass-images` calls them generated illustrations.
  The two descriptions disagree, and neither names a source.

## What the files themselves say

`exiftool` over all 54: no `Software`, no `CreatorTool`, no `Make`, no `Model`, no `Comment`.
The metadata is empty, which is consistent with a render or with a stripped photograph and
does not distinguish them. Sizes are not uniform: widths 1326–1672, heights 601–937,
139–213 KiB. A single pipeline at one aspect ratio would not produce that spread.

Sampled visually (one file, `car-toyota-camry-se-2025-ca-223ab6f7.jpg`): a studio-lit render
of a Camry-shaped car on a reflective floor, badge area smooth, no watermark, no plate. It is
consistent with the other illustrations on the site and with the note in `cars-pass-images`.
It is not a manufacturer photograph with EXIF, and it is not presented as one.

Two pairs of files are byte-identical under different names:

- `car-chery-tiggo-7-pro-max-2025-eg-f58fa368.jpg` and `car-chery-tiggo-7-pro-special-edition-2025-au-f58fa368.jpg` (md5 `d421ea7e…`) — one picture standing for two records
- `car-exeed-vx-comfort-eg-0badf097.jpg` and `car-exeed-vx-luxury-eg-0badf097.jpg` (md5 `ca65f73d…`) — one picture standing for two records

## Per file

| File                                                          | Added      | Commit     | Author       |
| ------------------------------------------------------------- | ---------- | ---------- | ------------ |
| `car-audi-a3-sedan-35-tfsi-2025-de-4b61d47a.jpg`              | 2026-12-10 | `4a719ec7` | VISION       |
| `car-audi-a5-sedan-2026-de-cc793134.jpg`                      | 2026-12-10 | `ce103987` | VISION build |
| `car-audi-a6-sedan-2026-de-860a703c.jpg`                      | 2026-12-10 | `ce103987` | VISION build |
| `car-audi-q3-35-tfsi-2025-de-96de182f.jpg`                    | 2026-12-10 | `5ad0b8b9` | VISION build |
| `car-audi-q5-2026-de-9a843416.jpg`                            | 2026-12-10 | `e1f696aa` | VISION build |
| `car-audi-q7-2026-de-3f82d630.jpg`                            | 2026-12-10 | `e1f696aa` | VISION build |
| `car-audi-q8-2026-de-f39d959f.jpg`                            | 2026-12-10 | `e1f696aa` | VISION build |
| `car-bmw-3-series-320i-2025-eg-3064abae.jpg`                  | 2026-12-10 | `4a719ec7` | VISION       |
| `car-bmw-3-series-330i-2025-eg-03acb43e.jpg`                  | 2026-12-10 | `4a719ec7` | VISION       |
| `car-chery-tiggo-4-urban-2027-au-e1601dcd.jpg`                | 2026-12-10 | `6f1b8ab0` | VISION build |
| `car-chery-tiggo-7-pro-max-2025-eg-f58fa368.jpg`              | 2026-12-10 | `6f1b8ab0` | VISION build |
| `car-chery-tiggo-7-pro-special-edition-2025-au-f58fa368.jpg`  | 2026-12-10 | `6f1b8ab0` | VISION build |
| `car-chery-tiggo-8-pro-max-luxury-2025-eg-173d4132.jpg`       | 2026-12-10 | `ce103987` | VISION build |
| `car-chery-tiggo-8-pro-max-ultimate-awd-2024-au-cf6d1263.jpg` | 2026-12-10 | `6f1b8ab0` | VISION build |
| `car-exeed-vx-comfort-eg-0badf097.jpg`                        | 2026-12-10 | `8c7a9666` | VISION build |
| `car-exeed-vx-luxury-eg-0badf097.jpg`                         | 2026-12-10 | `8c7a9666` | VISION build |
| `car-hyundai-tucson-1-6-t-gdi-awd-2025-au-34ed500d.jpg`       | 2026-12-10 | `6f1b8ab0` | VISION build |
| `car-kia-carnival-diesel-2027-au-026e71df.jpg`                | 2026-12-10 | `6f1b8ab0` | VISION build |
| `car-kia-ev5-air-eg-49f0320c.jpg`                             | 2026-12-10 | `95924ca0` | VISION build |
| `car-kia-k4-1-6-turbo-2026-au-2600a125.jpg`                   | 2026-12-10 | `6f1b8ab0` | VISION build |
| `car-kia-seltos-hev-fwd-2027-au-30291483.jpg`                 | 2026-12-10 | `6f1b8ab0` | VISION build |
| `car-kia-sportage-diesel-awd-2027-au-04088f54.jpg`            | 2026-12-10 | `6f1b8ab0` | VISION build |
| `car-lexus-es-250-awd-2025-ca-da961e54.jpg`                   | 2026-12-10 | `4a719ec7` | VISION       |
| `car-mercedes-benz-c-class-c-180-2026-eg-2caa7bd6.jpg`        | 2026-12-10 | `4a719ec7` | VISION       |
| `car-mercedes-benz-e-class-e-200-2027-eg-b7474cac.jpg`        | 2026-12-10 | `4a719ec7` | VISION       |
| `car-mercedes-benz-gla-200-2026-eg-3b3ac3b1.jpg`              | 2026-12-10 | `4a719ec7` | VISION       |
| `car-mercedes-benz-glc-200-4matic-2027-eg-c7bdc724.jpg`       | 2026-12-10 | `4a719ec7` | VISION       |
| `car-mg-cyberster-eg-7d6f069b.jpg`                            | 2026-12-10 | `eb406de1` | VISION build |
| `car-mg-g50-plus-eg-2256c032.jpg`                             | 2026-12-10 | `9c06d572` | VISION build |
| `car-mg-gt-eg-e880a189.jpg`                                   | 2026-12-10 | `9c06d572` | VISION build |
| `car-mg-hs-eg-f995a51c.jpg`                                   | 2026-12-10 | `9c06d572` | VISION build |
| `car-mg-mg7-luxury-2025-eg-013e993c.jpg`                      | 2026-12-10 | `706530ea` | VISION build |
| `car-mg-one-eg-62193a63.jpg`                                  | 2026-12-10 | `9c06d572` | VISION build |
| `car-mg-rx5-plus-eg-2f239009.jpg`                             | 2026-12-10 | `9c06d572` | VISION build |
| `car-mg-rx9-eg-c87ef4af.jpg`                                  | 2026-12-10 | `eb406de1` | VISION build |
| `car-mitsubishi-xpander-hl-2026-sa-f14adb74.jpg`              | 2026-12-10 | `ce103987` | VISION build |
| `car-nissan-qashqai-2025-au-82472a49.jpg`                     | 2026-12-10 | `f2abfa2e` | VISION build |
| `car-nissan-sunny-mid-2025-eg-aec2517f.jpg`                   | 2026-12-10 | `706530ea` | VISION build |
| `car-nissan-x-trail-2-5-fwd-2025-au-1e6df132.jpg`             | 2026-12-10 | `706530ea` | VISION build |
| `car-renault-austral-eg-14c157f8.jpg`                         | 2026-12-10 | `eb406de1` | VISION build |
| `car-renault-boreal-eg-ad912cda.jpg`                          | 2026-12-10 | `eb406de1` | VISION build |
| `car-renault-duster-eg-1db66150.jpg`                          | 2026-12-10 | `eb406de1` | VISION build |
| `car-renault-kardian-eg-58507937.jpg`                         | 2026-12-10 | `eb406de1` | VISION build |
| `car-renault-megane-1-6-eg-5c20e6d5.jpg`                      | 2026-12-10 | `8c7a9666` | VISION build |
| `car-renault-taliant-eg-7899a9dd.jpg`                         | 2026-12-10 | `8c7a9666` | VISION build |
| `car-toyota-4runner-sr5-2025-ca-89c3aac8.jpg`                 | 2026-12-10 | `ce103987` | VISION build |
| `car-toyota-camry-se-2025-ca-223ab6f7.jpg`                    | 2026-12-10 | `ce103987` | VISION build |
| `car-toyota-corolla-1-5-xli-2025-sa-9800c3d2.jpg`             | 2026-12-10 | `706530ea` | VISION build |
| `car-toyota-corolla-2-0-2025-ca-7d538124.jpg`                 | 2026-12-10 | `f2abfa2e` | VISION build |
| `car-toyota-corolla-cross-le-2025-ca-307117d6.jpg`            | 2026-12-10 | `f2abfa2e` | VISION build |
| `car-toyota-crown-limited-2025-ca-656f4f59.jpg`               | 2026-12-10 | `ce103987` | VISION build |
| `car-toyota-rav4-le-awd-2025-ca-7e2a5fac.jpg`                 | 2026-12-10 | `f2abfa2e` | VISION build |
| `car-toyota-sequoia-limited-2025-ca-aa411062.jpg`             | 2026-12-10 | `ce103987` | VISION build |
| `car-toyota-sienna-le-2025-ca-3c11e0af.jpg`                   | 2026-12-10 | `ce103987` | VISION build |

## What this changes

- Every one of the 54 rows is `display_status = 'not_displayed'` with the reason "source
  unknown, pending owner confirmation" (migration 0019), and `carPhoto()` returns nothing, so
  the catalogue draws its own placeholder on every card.
- The files stay on disk. A picture that is withheld is not a picture that is lost: the day
  the owner names the source and its licence, the record changes and the cards come back.
- What only the owner can answer: where the 54 came from, and under what terms he can show
  them. If they were generated for the project, the licence is still `UNKNOWN` until he says
  so in a form a reviewer can record; if they came from a website, they are out and the
  placeholder stays.
