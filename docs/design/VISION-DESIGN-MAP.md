# VISION design map — the 12 reference pages and the routes that carry them

Source: `VISION-design-reference.pdf`, 12 pages, each one a 1344x756 image with no text
layer. Page order confirmed by reading every page.

| #   | Design page                                   | Route in this repo       | State today                                                                                                                                                    |
| --- | --------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Home — "THE WORLD OF AUTOMOTIVE, REIMAGINED." | `/[locale]`              | Exists. Dark hero, search box, stats, brand row, featured tabs and cards are in place (commit `06abe17`). Needs the design's car photographs and a pixel pass. |
| 2   | Explore Cars                                  | `/[locale]/cars`         | Exists. Search, category tabs, filter rail, grid, sorting, pagination. Needs the design's thumbnails and a pixel pass.                                         |
| 3   | Compare Vehicles                              | `/[locale]/cars/compare` | Exists (new). Selection cards, highlight-differences, sectioned table. Needs thumbnails and a pixel pass.                                                      |
| 4   | Explore Global Automotive Markets             | none                     | **No route.** The markets data exists in the database (2 markets) but there is no page.                                                                        |
| 5   | Car page — Aero GT EV 2025                    | `/[locale]/cars/[id]`    | Exists. Gallery slot, price block, three actions, numbers row, tabs, similar vehicles. Needs the design's gallery images.                                      |
| 6   | Workshops & Services                          | none                     | **No route.** There is a generic `/services` page; it is not the workshops marketplace in the design, and there is no workshops table yet (Phase B item 1).    |
| 7   | Customization Studio (dark)                   | `/[locale]/studio`       | Exists. The studio is its own dark surface; the rest of the site stays light.                                                                                  |
| 8   | My Garage                                     | none                     | **No route.** "My Garage" is only a band on the home page.                                                                                                     |
| 9   | Dealers & Showrooms                           | none                     | **No route.** No sellers or dealers data yet (0 sellers in the database).                                                                                      |
| 10  | Community                                     | none                     | **No route.** The earlier directive excluded accounts and community from Phase 1; the new design includes the page.                                            |
| 11  | Account Settings                              | none                     | **No route.** Auth exists (login, sessions) but there is no settings page.                                                                                     |
| 12  | Login / Sign up                               | `/[locale]/login`        | Exists.                                                                                                                                                        |

## Conflicts that need the owner's word

1. **Community.** The Phase 1 directive excluded accounts and community; design page 10 is the
   community page and page 11 is account settings. Which wins?
2. **Brand names.** The design's brand row and cards use fictional marques (Apex, Veloco, Titan,
   Horizon, Aero, Zenith, Stryker, Noxus). The catalogue holds real, sourced marques (Toyota,
   Honda, Mazda, Ford). Showing the design's marques would mean inventing a catalogue.
3. **Marketing numbers.** The design prints 12K+ vehicles, 45+ brands, 250+ workshops, "1,248
   results" and "4.9 (124 reviews)". The database holds 5 models, 4 brands, 0 workshops and 0
   reviews, so those numbers cannot be shown as facts.
4. **Prices.** The design prints $145,000, $12,000, $210,000, $68,000. No listing or price exists
   in the database, so every card shows "السعر غير متاح" until listings are sourced.
5. **Missing pages 4, 6, 8, 9, 11** need routes, and three of them (markets, workshops, dealers)
   need Phase B data first.

## Extracted images (first pass)

`apps/web/public/images/vehicles/design-reference/` with `manifest.json`: the home hero car and
the four featured cards from page 1, cropped from the PDF page image at its native resolution.
**Deleted on 2026-12-14** (order 018): no page used them, so they were dead weight in the public
directory. The licence record `img-design-reference-crops` keeps the history.
Still to extract: page 2 grid thumbnails (12), page 3 comparison thumbnails (3), page 5 gallery
(1 large + 4 small), page 8 garage (4).
