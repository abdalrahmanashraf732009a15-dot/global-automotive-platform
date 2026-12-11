# VISION page audit — the 12 reference pages, element by element

> **خلاصة عربية:** تدقيق صفحة بصفحة وعنصرًا بعنصر للصفحات المرجعية الاثنتي عشرة، مع حالة كل عنصر (مطابق، مختلف، ناقص، موقوف) وقرارات المالك المجمّعة.

Source of truth: `VISION-design-reference.pdf` (12 pages, 1344x756 each). Every row
below was checked against a render of the design page and a screenshot of the
built page at 1440. Status values: **match**, **differs**, **missing**, **blocked**
(needs data or an asset that does not exist yet, or a decision only the owner can
make).

Method: for each page, compare header, footer, section order, column count,
spacing, type sizes, colours, radii, shadows, image and button placement, and the
copy itself. Colours and layout follow the reference exactly; nothing is invented.

## Summary

| #   | Page             | Route                    | State                                                                                                                                                                                                                                                                                                                                                                                            |
| --- | ---------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Home             | `/[locale]`              | Top of page matches. The bands below the design's last section are ours, not the reference.                                                                                                                                                                                                                                                                                                      |
| 2   | Explore Cars     | `/[locale]/cars`         | Matches in structure; thumbnails and the card's badge row need a pass.                                                                                                                                                                                                                                                                                                                           |
| 3   | Compare          | `/[locale]/cars/compare` | Built to the frame: a card per chosen car with its picture and an add slot, the toolbar over it, the table with the inverse-navy header and section bars, best marks on numbers. Card price and rating stay absent (no price or review data), and the reference's financial-offers row has no offers behind it.                                                                                  |
| 4   | Markets          | `/[locale]/markets`      | Built to the frame: filter row, dark market panel, selected-market card, marque strip, vehicle row, all on the real market records. The map itself is not built (open decision 6).                                                                                                                                                                                                               |
| 5   | Car page         | `/[locale]/cars/[id]`    | Matches in structure and the gallery now shows the car's own illustrative render with the small print under it. The reference's thumbnail strip needs more than one photograph per car; each car has one render, so no strip is shown rather than four copies of the same picture.                                                                                                               |
| 6   | Workshops        | `/[locale]/workshops`    | Built to the frame: search row, count, filter rail with counts, empty state where the grid sits. Controls disabled with a line saying why. Cards wait on workshop data.                                                                                                                                                                                                                          |
| 7   | Studio           | `/[locale]/studio`       | The dark three-panel screen is built: build panel, stage, customization panel on the inverse tokens. The dark surface now runs from the header down, the stage sits on a drawn platform, and the view bar carries the camera presets. What is left on this page is the build panel's performance bars and the modification cards, which need part and price records the catalogue does not have. |
| 8   | My Garage        | `/[locale]/garage`       | Built to the frame: breadcrumb, four counters at a real zero, section tabs, empty state, activity panel. Cards wait on accounts.                                                                                                                                                                                                                                                                 |
| 9   | Dealers          | `/[locale]/dealers`      | Built to the frame: filter row with the map link, count, filter rail with counts, empty state. Cards wait on dealer data.                                                                                                                                                                                                                                                                        |
| 10  | Community        | none                     | **Missing.** No route.                                                                                                                                                                                                                                                                                                                                                                           |
| 11  | Account settings | `/[locale]/account`      | Built to the frame: breadcrumb, title and lead, the settings rail on the reading side, and the profile card with its header, save action, state body and cancel/save foot. The fields are absent rather than blank, because public accounts are not active.                                                                                                                                      |
| 12  | Login / Sign up  | `/[locale]/login`        | Built to the frame: the dark brand panel with the design's headline, lede and the catalogue's own counts, and the form card beside it with a show-password control. The reference's social buttons, sign-up tab and password reset are absent because no such route exists.                                                                                                                      |

## Differences, page by page

### 1 — Home (`/[locale]`)

| Element           | Reference                                                                                                               | Current                                                                          | Action                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Header            | Wordmark, six links, log in, search, sign up pill                                                                       | Wordmark, six links, language pill, menu button, no log in / sign up             | **open** — the site has no public account flow yet (auth exists, no UI entry) |
| Hero              | Dark stage, eyebrow chip, three-line headline, lede, search card with three selects and a button, two CTAs, three stats | Same, in Arabic RTL, with the owner's photograph                                 | match                                                                         |
| Explore by Brand  | Eight marques in a row, name under the mark                                                                             | Real makes from the catalogue, in pills                                          | differs — the design has marks; we have no licensed marque logos. **open**    |
| Featured Vehicles | Tabs, four cards with photo, badges, rating, spec row, price, CTA                                                       | Tabs, five real cars, missing-photo panel, spec row, price unavailable           | match in structure; photos pending (images step)                              |
| Below Featured    | The reference page ends here                                                                                            | Six more bands: features strip, sections, catalog, studio, modifications, garage | **open** — keep or cut, the reference does not show them                      |

### 2 — Explore Cars (`/[locale]/cars`)

| Element                   | Reference                                                                                | Current                                                  | Action                                                                                   |
| ------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Search bar + count + sort | Search field, result count, sort select                                                  | present                                                  | match                                                                                    |
| Category tabs             | All, Supercars, SUVs, Electric, Luxury, Sports, Hybrids                                  | present, mapped to body styles                           | match                                                                                    |
| Filter rail               | Brand search, body type, year, fuel, transmission, horsepower slider, price range, Apply | present as text groups                                   | differs — the design's rail has inputs; ours is a static list. Needs interactive filters |
| Cards                     | Photo, badge, rating, make/model, spec row, price, CTA                                   | Photo slot, make/model, spec row, price unavailable, CTA | differs — no rating row (no reviews in the data), no badge chip                          |
| Pagination                | Previous, 1 2 3 4 … 12, Next                                                             | present                                                  | match                                                                                    |

### 3 — Compare (`/[locale]/cars/compare`)

| Element               | Reference                                                                    | Current                                                                         | Action                                                                                        |
| --------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Vehicle cards         | A card per car: picture, name, trim, rating, price, remove, best-value badge | picture, year, body, name, trim, price line, remove                             | match but for rating and price (no data), and no best-value badge (no prices to rank)         |
| Add slot              | A dashed card, "+ Add vehicle", search to add                                | dashed card with a select of the cars not yet chosen                            | match                                                                                         |
| Toolbar               | Highlight differences, "compare up to 4", export, share                      | highlight toggle, count, share (copies the link), export (prints to PDF), clear | match                                                                                         |
| Table header          | Dark navy row with each car's name and a details link                        | same                                                                            | match                                                                                         |
| Section bars          | Dark navy bars: Performance, Dimensions, Efficiency, Technology              | dark bars: engine and performance, dimensions and weight, model data            | match; efficiency and technology rows are absent because the catalogue carries no such fields |
| Best marks            | "Best" pill on the winning value                                             | pill on the highest power, torque, displacement and wheelbase                   | match                                                                                         |
| Bottom row            | Add to Garage, Compare Financial Offers                                      | one link per car to its page, where Add to Garage lives                         | partial: no financial offers exist                                                            |
| Highlight differences | Differences tinted                                                           | differences tinted                                                              | match                                                                                         |

### 4 — Markets (`/[locale]/markets`)

| Element                         | Reference                                                      | Current | Action                                                         |
| ------------------------------- | -------------------------------------------------------------- | ------- | -------------------------------------------------------------- |
| Filter bar                      | Country select, region select, currency select, country search | absent  | build                                                          |
| Map panel                       | Dark world map with pins, region tabs, legend, zoom            | absent  | build with an inline SVG world outline (no external asset)     |
| Selected market panel           | Name, currency, six metrics, trend line, CTA                   | absent  | build from the market record                                   |
| Leading brands in the market    | Six brand cards                                                | absent  | build from the market's brands                                 |
| Featured vehicles in the market | Four cards with price and availability                         | absent  | build from the catalogue, empty state when the market has none |

### 5 — Car page (`/[locale]/cars/[id]`)

| Element                    | Reference                                                 | Current                                                      | Action                                                                                            |
| -------------------------- | --------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Gallery                    | One main image, four thumbnails under it                  | The car's illustrative render, with the small print under it | the strip needs more than one photo per car; one render each, so no strip rather than four copies |
| Price block, three actions | present                                                   | present                                                      | match                                                                                             |
| Numbers row                | four figures                                              | present                                                      | match                                                                                             |
| Tabs                       | Overview, Specifications, Customization, Reviews, Similar | present without Reviews (no review data)                     | match                                                                                             |

### 6 — Workshops (`/[locale]/workshops`)

| Element     | Reference                                                                                 | Current         | Action                                                                         |
| ----------- | ----------------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------ |
| Search row  | Country, city, radius, search field, count, "View on Map"                                 | absent          | build                                                                          |
| Filter rail | Service categories with icons and counts, verification, rating, availability, specialties | text rail       | build with the design's icons and honest zero counts                           |
| Card grid   | Six workshop cards with photo, rating, badges, tags, "From" price, two buttons            | one empty state | build the card component; the grid shows the empty state until workshops exist |
| Pagination  | present                                                                                   | absent          | build                                                                          |

### 7 — Studio (`/[locale]/studio`)

| Element     | Reference                                                                                                                     | Current                  | Action                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ---------------------------------------------------------------------- |
| Chrome      | Dark header and a full dark app surface                                                                                       | light page shell         | build                                                                  |
| Left panel  | Build name, performance dashboard bars, applied modifications, cost and checkout with two buttons                             | absent                   | build                                                                  |
| Stage       | Car on a glowing circular platform, 360 label                                                                                 | 3D model on a grey floor | build the platform and lighting                                        |
| Top bar     | Model name, view buttons (Front, 3/4, Side, Rear, Top, Interior, X-Ray), Studio/Night/Track                                   | absent                   | build the view buttons against the existing camera presets             |
| Right panel | Tabs (Exterior, Wheels, Aero Kits, Interior, Performance), paint finishes, wheel cards with prices, aero checkboxes, calipers | absent                   | build from `customization_options`; prices only where a record has one |

### 8 — My Garage (`/[locale]/garage`)

| Element       | Reference                                                                                | Current     | Action                                                              |
| ------------- | ---------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------- |
| Stats row     | Four tiles                                                                               | absent      | build                                                               |
| Tabs          | All Vehicles, Saved Cars, Custom 3D Builds, Favorites, Maintenance, Service Appointments | absent      | build                                                               |
| Card grid     | Four garage cards with photo, badges, spec row, status lines, two buttons                | empty state | build the card; the grid shows the empty state until accounts exist |
| Activity list | Recent activities and service history                                                    | absent      | build the panel                                                     |

### 9 — Dealers (`/[locale]/dealers`)

| Element      | Reference                                             | Current                   | Action                                                                    |
| ------------ | ----------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------- |
| Search row   | Location, brand, type, search                         | absent                    | build                                                                     |
| Map and list | Dealer cards with address, hours, rating, two buttons | empty state and text rail | build the card and the list; the map is the same inline outline as page 4 |

### 10 — Community (no route)

The design is a feed: composer, post cards with author, image, engagement row and
comments, plus a members rail. The owner's Phase 1 directive excluded accounts and
community; the reference includes them. **blocked** on that decision.

### 11 — Account settings (`/[locale]/account`)

The design is a settings screen: section rail (Profile, Security, Notifications,
Billing, Preferences), form cards, a danger zone. **blocked** on auth UI: the site
has sessions but no public sign-in entry yet.

### 11 — Account settings (`/[locale]/account`)

| Element                 | Reference                                                                       | Current                                                                                                           | Action                                                      |
| ----------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Breadcrumb, title, lead | Home / Account Settings / Personal Profile                                      | Home / Account settings, title and lead                                                                           | match                                                       |
| Rail                    | A profile summary card and nine section links                                   | A rail card with the settings sections as plain text and a line saying nothing is editable yet                    | match in structure; the summary needs a signed-in account   |
| Profile card            | Title, direction line, Save, avatar and cover, ten fields, notification toggles | Title, direction line, disabled Save, an honest state and a link to sign in, disabled Cancel and Save at the foot | frame matches; the fields and toggles are absent, not blank |

### 12 — Login / Sign up (`/[locale]/login`)

| Element       | Reference                                                                                                                                         | Current                                                                                                    | Action                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Split         | Dark brand panel beside a white form card                                                                                                         | same, mirrored for RTL                                                                                     | match                                                                                                             |
| Panel         | Brand, headline in two lines, lede, three marketing stats                                                                                         | brand, headline, lede, the catalogue's real counts (models, makes)                                         | match, with real numbers in place of the marketing ones                                                           |
| Card          | Welcome line, Log in / Sign up tabs, email, password with a show control, remember me, forgot password, primary button, social buttons, terms row | title, one line of direction, email, password with a show control, primary button, terms and privacy links | match but for the tabs, remember-me, reset and social buttons: no sign-up route, no reset flow, no OAuth provider |
| Field styling | The design's own inputs                                                                                                                           | the design's inputs                                                                                        | match                                                                                                             |

## Open decisions for the owner (collected, not asked one by one)

1. **Header account entry.** The reference shows Log in and Sign up in the header;
   the site has auth but no public account flow. Add the two links?
2. **Brand marks.** The reference shows eight marque marks in the brand row. We have
   no licensed marque logos, so the row shows names. Keep names, or drop the row?
3. **Home bands below Featured Vehicles.** The reference page ends at the featured
   cards. We render six more bands. Cut them, or keep them as the page's lower half?
4. **Community page.** Excluded by the Phase 1 directive, included in the reference.
5. **Reviews and ratings.** The reference shows star ratings and review counts on
   cards, workshops and dealers. No reviews exist in the data, so every rating is
   absent rather than invented. Keep them absent until reviews are sourced?
6. **The map.** Pages 4 and 9 put a world or city map beside the list. The
   reference's map is an illustration whose pins sit on markets that do not exist
   here, and the project holds no licensed map asset (no external images). Pages 4
   and 9 therefore show the market and dealer lists in the map's place. Supply a
   licensed map or approve an inline outline?
