# Order 056 / WP45 — 100 service centres

Branch `feat/m2-wp45-centers`, base `feat/vision-phase-a`. No migration: `service_centers`
was created by 0022 and closed by 0023, and WP45 is data plus the rules that check it.

## What is in the table

| #   | Rows                       | `verification_status` | `is_placeholder` |
| --- | -------------------------- | --------------------- | ---------------- |
| 10  | real centres, one row each | `in_review`           | `false`          |
| 90  | layout placeholders        | `unverified`          | `true`           |

Nothing is `verified`. `in_review` is the ceiling this work package can reach: reading a
brand's page is not a reviewer's sign-off, and the only path to `verified` is
`fn_approve_verified` (0023), which needs a reviewer, a reason and a confidence of 90–100.
The seeder writes `in_review` and cannot write anything higher: `vdv_require_approval` is
attached to the table and refuses a plain `INSERT` or `UPDATE` that claims `verified`.

Every row carries a `source_id`. The placeholders cite the project-generated placeholder
registry, the 10 cite the brand page each was read from.

## The 10 centres, field by field

Every value below was read on **2026-12-16** on the brand's own page, and the sentence the
page used is quoted in `pageStates` in `scripts/service-centers/centers.ts`. A field the
page does not state is null.

| Centre                                  | City     | Address                                                                                         | Phone    | Website                                                                 | Page read                                                                        |
| --------------------------------------- | -------- | ----------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Toyota Egypt Care Center - El Abaseya   | Cairo    | 10 Greek Hospital St, As Sarayat, Al Waili, Cairo Governorate, Egypt                            | 16550    | https://toyota.com.eg/en/locations                                      | https://toyota.com.eg/en/locations (branch detail "Toyota Egypt - El-Abaseya")   |
| Toyota Egypt Care Center - Sheikh Zayed | Giza     | محطه بنزين (chill out) امام مدخل الشيخ زايد 2 , محور 26 يوليو                                   | 16550    | https://toyota.com.eg/en/locations                                      | https://toyota.com.eg/en/locations (branch detail "Toyota Egypt - Sheikh Zayed") |
| Kia Service Center - Roxy Heliopolis    | Cairo    | 3 Roxy Square - Heliopolis                                                                      | 19542    | https://www.kia.com.eg/dealers                                          | https://www.kia.com.eg/dealers (service-centre table)                            |
| Kia Service Center - Kattameya          | Cairo    | Al-Marwaha Square, the beginning of Ain Sokhna Road - behind the Mohamed Zaki Katameya Showroom | 19542    | https://www.kia.com.eg/dealers                                          | https://www.kia.com.eg/dealers (service-centre table)                            |
| Kia Service Center - Sheikh Zayed       | Giza     | July 26 axis, Chill Out gas station, Al Khamayel city - Sheikh Zayed                            | 19542    | https://www.kia.com.eg/dealers                                          | https://www.kia.com.eg/dealers (service-centre table)                            |
| BMW Center Kattameya                    | **null** | Area 10A, Ring Rd, Maadi, Egypt                                                                 | **null** | https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html | https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html          |
| BMW Center Almaza                       | **null** | 258 Al-Moltaqa Al-Arabi District, Al-Nasr Road, Almaza                                          | **null** | https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html | https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html          |
| BMW Center Abo Rawash                   | **null** | Area 31, Industrial Zone, Abo Rawash                                                            | **null** | https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html | https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html          |
| Diamond Motors Abo Rawash (Mitsubishi)  | Giza     | Km 28 Cairo - Alexandria Desert Rd, Al Giza Desert                                              | 16606    | https://www.mitsubishimotors-eg.com/en/buy/dealer-locator               | https://www.mitsubishimotors-eg.com/en/buy/dealer-locator (dealer table)         |
| Diamond Motors Maadi (Mitsubishi)       | Cairo    | El-Nasr Rd, Mansheya El-Masry, Tura                                                             | 16606    | https://www.mitsubishimotors-eg.com/en/buy/dealer-locator               | https://www.mitsubishimotors-eg.com/en/buy/dealer-locator (dealer table)         |

`website` is the brand's own page that lists the centre, because none of the four brands
publishes a page of its own for an individual centre: `https://toyota.com.eg/en/locations/<slug>`
returns 404 for both Toyota branches. A validator rule refuses a website on any other host.

### What stayed null, and why

- **BMW city (3 rows).** The dealer locator gives each centre's street address and its
  service hours, but names no city: "Area 10A, Ring Rd, Maadi, Egypt", "258 Al-Moltaqa
  Al-Arabi District, Al-Nasr Road, Almaza", "Area 31, Industrial Zone, Abo Rawash". Maadi
  and Abo Rawash are districts; writing "Cairo" or "Giza" would be an inference, not a
  reading. Null.
- **BMW phone (3 rows).** The page publishes one number for the network, "Hotline: 19269",
  in its introduction. It is not a number for any single centre, so it is not written into
  a centre's row. If the reviewer wants the network hotline on BMW rows it is a decision to
  take, not a fact to copy.
- **Toyota address on the list page.** The list of branches carries names only; the address
  and the hotline are on the branch detail the page opens ("See more details"). Both were
  read there, which is the same page URL.

### The order's sample data, checked rather than copied

The order's WP45 sample rows were:

- Toyota, phone `16550`, website `https://toyota.com.eg/locations` — the phone is real and is
  the care-centre hotline, confirmed on both Toyota branch details. The website as written
  redirects; the page that was read is `https://toyota.com.eg/en/locations`.
- Kia, phone `19542`, website `https://kia.com.eg/dealers` — confirmed; the page that was
  read is `https://www.kia.com.eg/dealers`.
- The sample's `data_sources` row used `url: 'https://internal.vision/centers'`. That URL
  does not exist, and `data_sources.url` is `NOT NULL UNIQUE` and is what a reviewer opens,
  so the rows cite the four real brand pages instead.

## The 90 placeholders

Each placeholder row carries exactly: `name`, `name_ar`, `market_code`, `city`,
`is_placeholder = true`, `source_id`, `source_url` (the placeholder registry in this
repository), `source_note`, `source_fetched_at`, `verification_status = 'unverified'`.

It deliberately carries **no** `address`, `phone`, `website`, `latitude` or `longitude`, no
`brand_id`, no `verified_at` and no `verified_note`. The table's
`ck_service_centers_placeholder` check enforces the contact part: a placeholder with a phone
or an address cannot be inserted at all.

The names are `Placeholder service center NN (City)` in `name`, with the Arabic name in
`name_ar` (`عنصر نائب لمركز خدمة NN (القاهرة)`). They read as layout slots, not as
businesses, and no placeholder is ever written in a form that could be mistaken for a real
workshop.

## The rules that keep it honest

`scripts/service-centers/validator.ts`, run by `pnpm test:centers` in CI:

1. 10 sourced centres and 90 placeholders, 100 in total, no duplicate names.
2. A centre's source key must be registered in `scripts/parts/provenance.ts`, and its page
   must be recorded in `SOURCE_URLS`.
3. Every value a centre carries must appear in the sentence quoted for it in `pageStates`:
   a phone, address, city or website with no sentence behind it is refused, and so is a
   sentence for a field the row leaves null.
4. A phone must be the digits the page prints, and a website must be on the host of the page
   it was read from.
5. A placeholder must be Arabic-labelled and must carry nothing but name, city and market.

`validateDatabaseRows` reads the table back after a write and checks the same promises
against the rows, including `source_id` on every row, the fetch date, and that no placeholder
carries contact data.

## Evidence

```
$ pnpm test:centers
# tests 13
# pass 13
# fail 0

$ pnpm --filter @gap/db exec tsc -p ../../scripts/service-centers/tsconfig.json
(no output, exit 0)

$ pnpm exec prettier --check scripts/service-centers
All matched files use Prettier code style!

$ pnpm --filter @gap/db exec tsx ../../scripts/service-centers/seeder.ts --dry-run
centres: 10 sourced, 90 placeholders
dry run: nothing written
```

The seeder's write path was not executed against a live database here (no PostgreSQL server
in the environment this was built in); the `--dry-run` and the validator tests run without
one, and the table's own constraints are covered by the Database job's constraint suite,
which this branch does not touch.
