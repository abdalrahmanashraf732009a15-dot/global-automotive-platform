# ref-01 home — the exact build, as specified

> **خلاصة عربية:** المواصفة الحرفية لصفحة ref-01 كما طلبها المالك: ترتيب الواجهة، وشريط الأرقام، وبطاقة السيارة، والنصوص والروابط، وأين توجد الصور المرجعية.

Written from the owner's channel at 02:13 Cairo, 2026-12-10, after the first
description of the card and the stat band was rejected as an invention. This
file is the checklist for building the page. Nothing here is inferred: every
string, every element and every exclusion is the owner's own wording.

## The hero, in order

1. Badge pill: `THE FUTURE OF AUTOMOTIVE ECOSYSTEM`
2. Three-line headline: `THE WORLD OF` / `AUTOMOTIVE,` / `REIMAGINED.`
3. Subline: `Discover, Compare, Customize and Experience the Future of Automotive.`
4. Search panel: input with placeholder `Search by make, model or category...`,
   then a row of three selects `Category` / `Price` / `Region`, then the blue
   square search button.
5. Two buttons: `Explore Cars` with the arrow, and `Discover VISION`.
6. The stat band (see below).

## The stat band is copy, not a count

Do **not** wire it to `cars-pass.json`. It renders exactly these three figures
with their labels, in this order, each with its own small outline icon on the
left:

- `12K+` / `Vehicle Cars`
- `45+` / `Brands`
- `250+` / `Certified Workshops`

Counting the catalogue gives 25 / 8 / 0 and destroys the parity. The only
honesty device on this page is the single demo disclosure line, once, in the
footer. No per-card badges, no asterisks, no tooltips.

## The card has four things, and only four

1. The photo, rounded top corners, dark studio background, about 16:9, no
   overlay text.
2. The name, one line, bold, dark, no year beside it.
3. One row of three small **outlined pill chips**, each a small line icon then
   the value: power (`720 HP`), then 0-100 (`3.6 s 0-100`), then the third chip
   (`AWD` on card 2, `V8 Twin-Turbo` on card 3, `Electric` on card 4 in the
   reference — take the third chip's content from the reference per card rather
   than inventing a field).
4. A bottom slot holding the **price** (`$112,000`), which on hover is replaced
   by a full-width blue **View Details** button.

There is no status chip, no model year, no rating, no byline, no star row, no
heart, no compare checkbox on the card. Adding one of those is designing instead
of matching.

Featured cards take the first four catalogue rows in catalogue order: real car,
real photo, real figures; where a figure is null it renders `—` in the same chip
and the chip does not disappear or change width.

## Brand row and section headers — exact strings

- `Explore by Brand`, centred, with the subline
  `Global manufacturers and exclusive custom brands` under it, then eight evenly
  spaced brand marks with the name under each.
- Then `Featured Vehicles` on the left with `View All` on the right.
- Then the filter row `All` `Supercars` `SUVs` `Electric` `Luxury` `Sports`,
  with `All` active as a solid blue pill.

The eight brand marks are the real marques the catalogue has — Audi, BMW,
Mercedes-Benz, Toyota, Lexus, Nissan, Mitsubishi, Chery — one mark each,
monochrome dark, name under it, in the same centred rhythm, positions, spacing
and size as the reference's eight. Only the identity changes.

## Nav and logo

Nav: `Home` `Explore Cars` `Compare` `My Garage` `Customization` `Workshops`
`Dealers` `Community`, then `Log In`, the search icon, the globe, and the blue
`Sign In`.

Logo: the mark plus `VISION` with `GLOBAL AUTOMOTIVE PLATFORM` beneath it.

## Delivery

Run the parity tool at 1792x1008, keep the side and diff images, and do not
report the page until the diff is inside tolerance. If the number band, the
filter row or the nav differs by a letter, it is not done.

## Reference crops

`/downloads/ref01-top-3c29bfdb.png` (hero, nav, search panel),
`/downloads/ref01-cards-16c1153c.png` (brand row, section header, filter row,
four cards), `/downloads/z-card-4bd066e6.png` (one card at 4x),
`/downloads/z-stats-ae15f80c.png` (the stat band at 4x). Full page:
`/downloads/ref-01-6186e21e.png` at 1792x1008.
