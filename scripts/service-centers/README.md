# WP45b: Egyptian service-center catalog

Report date: 2026-12-19 (revision 3). Continuation of [PR #252](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/252). The base branch is `feat/vision-phase-a`, base commit `b56d5383416004260c69a719f166313e7caac1db`. The PR head these notes are written against is `7411ebba61552f11eace923488da75e7bee77d08` (tree `111df4869532ffc8cd9a15d0a6d49a94a75afc05`); a branch head is not a base. Two other commits appear in this history and neither is the base of #252: `f5b9fe9e615c6ec1ebff95df2a5e9455d545be1b` is an ancestor on this branch where the catalog data work started, and `ff2461525bccde20f13fc22391f34ca2a6533c27` was the base of the earlier stacked PR #231. This is the catalog for review, not a database import or approval.

**Merged (2026-12-19 21:25 EET).** PR #261 merged into `feat/vision-phase-a` as `84b6e87613f631df06312e5b1715f9b93c7dce6e` (tree `5f53925b576ea479b90a25f530b970aa0a6a5873`); the branch head it merged is `3962ffb233232ffce14c34043d724c99b401c133`, and its tree is the same `5f53925b`, so the merged tree is the reviewed tree. The counts below were re-run on the merged head and are unchanged. Evidence and the open findings: [`docs/reports/wp45b-post-merge-audit-step-1.md`](../../docs/reports/wp45b-post-merge-audit-step-1.md).

## Correction in this revision

The first version of this file recorded 46 rows as having no published hours. Twelve of those were wrong or misleading, and this revision fixes them.

- Three Mitsubishi rows do carry a value in the dealer locator's Working hours cell: CIG (9:00 AM 5:00 PM), Petro Group on Kabary Road in Moharam Bek (9:00 AM 5:00 PM) and Karnak in Qena (10:00 AM 10:00 PM). The first extraction read that cell as blank. Only Diamond Motors Point Avenue is genuinely blank.
- One Kia row has published hours in the Arabic service-locator table: New Cairo, Fifth Settlement (10:00 AM to 8:00 PM). The first pass read only the English card.
- Eight Chery rows have hours on GB Auto's after-sales locator, which the first pass excluded by policy while the row reason named only the Chery page. Those reasons read as if no source published hours for the site.

GB-Kaloiub and GB-Sohag stay null: that locator carries two cards for each of those sites with conflicting schedules, and their reasons now say so.

## Result from the file

**100 physical service centers in Egypt. No placeholders. Target gap: 0.** The prior catalog had 43 entries: 42 were retained and 58 were added. Kia Abu Rawash remains out of this catalog because it appeared in the older table but not the current paginated service listing. That does not prove it closed. If the older row was already seeded, the new seeder aborts and rolls back rather than deleting or overriding it. The reviewer must decide that existing row's disposition before a database import.

62 rows have all requested fields. 38 have at least one `null`; each `null` has an explicit reason. The name, at least one brand and a source citation are present on all 100 rows. `city` is the published city or locality, not a guess from the governorate. An address can be a published landmark or plus code. A phone can be a published network line; it is not represented as a direct branch line where the operator gives only the network line. 17 rows quote service hours and 49 quote facility hours, which do not guarantee a service desk is open. Toyota Alamein is listed in the current locator; Toyota describes the site as seasonal, so confirm the season directly.

| Field         | Filled | `null` |
| ------------- | -----: | -----: |
| Address       |     98 |      2 |
| Phone         |     92 |      8 |
| City/locality |     99 |      1 |
| Hours         |     66 |     34 |

## Sources and duplicate checks

A primary source names the site. A supporting source can supply a different field or confirm another brand. Counts below come from the catalog via `audit.ts`; evidence counts can overlap across rows. The source registry stores URL/type, and each field citation resolves to a URL, retrieval date and short source quote. The evidence keeps the page's wording or exact values across adjacent locator fields; spacing and telephone punctuation may be normalized. Brand names here reflect publicly documented support, not all marques a workshop might accept.

All 100 primary listings come from official manufacturer/distributor pages or the public feeds loaded by those pages. Evidence uses 17 official-manufacturer/distributor URLs, 1 operator website and 3 Google Maps URLs linked by Kia’s own locator. No Facebook or aggregator entries were used.

| Source                                                                                                                                                               | Type              | Primary rows | Rows citing this source |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | -----------: | ----------------------: |
| [Toyota Egypt locator feed](https://toyota.com.eg/en/api/v1/locations/?per_page=-1)                                                                                  | `official_dealer` |           18 |                      18 |
| [Kia Egypt service locator page 3](https://www.kia.com.eg/dealers?category=3&page=3)                                                                                 | `official_dealer` |            9 |                       9 |
| [Kia Egypt dealer locator](https://www.kia.com.eg/dealers)                                                                                                           | `official_dealer` |            0 |                      11 |
| [BMW Egypt dealer locator](https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html)                                                                  | `official_dealer` |            7 |                       7 |
| [Mitsubishi Egypt dealer locator](https://www.mitsubishimotors-eg.com/en/buy/dealer-locator)                                                                         | `official_dealer` |            6 |                       7 |
| [Kia Egypt service locator page 1](https://www.kia.com.eg/dealers?category=3)                                                                                        | `official_dealer` |            4 |                       5 |
| [Kia Egypt’s linked Mokattam Google Maps listing](https://maps.app.goo.gl/ZQtJDstjQZrFxJAf9?g_st=ic)                                                                 | `google_maps`     |            0 |                       1 |
| [Kia Egypt service locator page 1 (Arabic)](https://www.kia.com.eg/ar/dealers?category=3)                                                                            | `official_dealer` |            0 |                       1 |
| [Kia Egypt service locator page 2](https://www.kia.com.eg/dealers?category=3&page=2)                                                                                 | `official_dealer` |            4 |                       5 |
| [Kia Egypt’s linked Sheraton Google Maps listing](https://maps.app.goo.gl/jA6qR9X5YoMaRwDr7?g_st=iw)                                                                 | `google_maps`     |            0 |                       1 |
| [Kia Egypt’s linked Madinaty Google Maps listing](https://maps.app.goo.gl/bDAxmzKx1mw2xzaKA?g_st=iw)                                                                 | `google_maps`     |            0 |                       1 |
| [Chery Egypt dealer locator](https://www.chery-eg.com/en/find_us)                                                                                                    | `official_dealer` |           18 |                      18 |
| [GB Auto passenger cars after-sales locator](https://www.gb-auto.com/en/after_sales/)                                                                                | `official_dealer` |            0 |                      17 |
| [Toyota Egypt Alamein seasonal service notice (2024)](https://toyota.com.eg/en/newsroom/single/your-service-in-sahel-by-toyota-egypt-in-chillout-station-in-alamein) | `official_dealer` |            0 |                       1 |
| [Renault Egypt EIM public locator feed](https://rsidealerlocator.makolab.pl/service/dealers.svc/dealers/eg)                                                          | `official_dealer` |           20 |                      20 |
| [Renault Egypt EIM locator service definitions](https://rsidealerlocator.makolab.pl/service/dealers.svc/services/eg)                                                 | `official_dealer` |            0 |                      20 |
| [French Motors Service branch hours](https://www.frenchmotors.org/)                                                                                                  | `operator_site`   |            0 |                       2 |
| [Ford Egypt / Auto Jameel branches](https://www.fordegypt.com/branches)                                                                                              | `official_dealer` |            8 |                       8 |
| [Opel Egypt dealer locator](https://www.opelegypt.net/en/tools/opel-locate-dealer.html)                                                                              | `official_dealer` |            4 |                       4 |
| [Opel Egypt contact](https://www.opelegypt.net/en/tools/contact.html)                                                                                                | `official_dealer` |            0 |                       4 |
| [Honda Egypt locations](https://hondaegypt.com.eg/locations)                                                                                                         | `official_dealer` |            2 |                       2 |

17 sites have evidence for more than one marque. Brand counts overlap: BMW 7, Changan 5, Chery 18, Ford 8, Haval 5, Honda 2, Hyundai 13, Kia 19, Mazda 3, Mitsubishi 7, Opel 4, Renault 21, Toyota 18.

- Renault's [locator page](https://www.renault.com.eg/RenaultNetwork.html) loads its public dealer and service-definition feeds. Selected Renault rows explicitly have service code `4` (`Servicing`), not just sales, a spare-parts listing or an unlabeled dealer pin. For the El-Shorouk and El-Rehab French Motors locations, the operator's own published hours take precedence over the network schedule.
- Toyota's [locations page](https://toyota.com.eg/en/locations) loads a public locator feed with address, phone and service-type data. It gives a current-day time range, not a recurring weekly schedule. That range is not promoted to regular hours. Toyota Lexus/Cairo Festival City and ambiguous co-located dealer rows were not added to reach the target.
- Kia's Arabic locator table carries the working-hours column used for the New Cairo (Fifth Settlement) row; the English card alone shows no hours. Kia's current locator takes precedence where the prior table disagrees (for example, Asyut and Kattameya). The directions link for Mokattam identifies one Kia/Renault EIM workshop, counted once. At Gamasa/Damietta, the matching El-Adawy operator, Coastal Road location and Mitsubishi contact are one site, not three. Kia and Renault also list the same named Ragheb workshop in the Sharm industrial zone; the Renault pin points elsewhere, so no coordinates were imported. The conflicting Kia/Renault Malik Anas pin identity in Aswan was not treated as proof of a second brand.
- GB Auto is used only where the brand tab, site address or operator details and branch identity can be matched. Its Haval/Changan/Hyundai/Mazda listings at shared sites do not add rows. GB Auto's after-sales locator supplies the hours for eight Chery service rows, where the card matches the Chery listing by address and the 16661 Chery network number. Kaloiub and Sohag carry duplicate cards with conflicting schedules and stay null. GB Auto brand tabs for other marques do not add rows. Showrooms, parts-only stores and body/paint departments at a workshop already counted are excluded.

## Every missing field

An entry can be listed as a real service location while a field is unavailable. No number or schedule is inferred from a different workshop.

| Center                                                  | Fields unavailable and why                                                                                                                                                                                                                                                       |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Toyota Egypt Care Center - El Abaseya                   | **Hours:** The official locator feed provides a current-day range only, not a regular schedule; the inherited note recorded an untimed day only.                                                                                                                                 |
| Toyota Egypt Care Center - Sheikh Zayed                 | **Hours:** The official locator feed provides a current-day range only, not a regular schedule; the inherited note recorded an untimed day only.                                                                                                                                 |
| Kia Service Center - Asyut                              | **Hours:** Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.                                                                                                                                         |
| Chery Service Center - GB-Kaloiub                       | **Hours:** The Chery card publishes no hours. GB Auto’s after-sales locator carries two cards for this site with conflicting hours: 9:00 am to 5 pm, Saturday to Thursday, and 8:30 AM to 5:00 PM, all days. No single schedule is recorded.                                     |
| Chery Service Center - GB-Sohag                         | **Hours:** The Chery card publishes no hours. GB Auto’s after-sales locator carries two cards for this site with the same hours but conflicting working days: Saturday to Wednesday, and all days. No single schedule is recorded.                                               |
| Chery Authorized Service Center - Elite Auto            | **Phone:** The distributor prints an incomplete mobile number, so no usable Chery number was carried forward.                                                                                                                                                                    |
| Chery Authorized Service Center - New Car service       | **Phone:** The distributor prints an incomplete mobile number, so no usable Chery number was carried forward.                                                                                                                                                                    |
| Mitsubishi Service Center - Diamond Motors Point Avenue | **Hours:** The dealer locator leaves this service row’s Working hours cell blank.                                                                                                                                                                                                |
| Toyota Egypt - El Alamein                               | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Egypt - Abu Rawash                               | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Egypt - Moharam Beik                             | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Egypt - Sharm El Sheikh                          | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.; **Address:** The official locator identifies only the Sharm El Sheikh district and governorate, not the workshop address.                                      |
| Toyota Egypt - Ismailia                                 | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Egypt - Sadat                                    | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Egypt - Mansoura                                 | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Service - Abo Samra For Cars (Al-Arish)          | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Service - UNITED AUTOMOTIVE CO.FOR CAR (Tanta)   | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Service - Professional Auto (Suez)               | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Service - Abou Heta for I&E. & T. Cars (Hurgada) | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Service - Abou Heta for I&E. & T. Cars (Beba)    | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Service - GAM (Katameya)                         | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Egypt - El Dokki                                 | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Egypt - Maadi                                    | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Toyota Egypt - Joseph Tito                              | **Hours:** The official locator feed provides a current-day range only, not a published weekly service schedule.                                                                                                                                                                 |
| Renault GTZ Motors                                      | **City/locality:** The locator lists a governorate and a road between two cities, not a city for the premises.                                                                                                                                                                   |
| Ford - Al Aksa                                          | **Address:** The dealer gives only the Zahraa Al Maadi district, not the street or premises address.                                                                                                                                                                             |
| Opel - Mansour – New Cairo                              | **Hours:** The locator gives no branch hours; Opel’s contact page gives only customer-service phone hours.                                                                                                                                                                       |
| Opel - Mansour – Abu Rawash                             | **Hours:** The locator gives no branch hours; Opel’s contact page gives only customer-service phone hours.                                                                                                                                                                       |
| Opel - Mansour – Amreya                                 | **Hours:** The locator gives no branch hours; Opel’s contact page gives only customer-service phone hours.                                                                                                                                                                       |
| Opel - Mansour – Assiut (Bani Ghaleb)                   | **Hours:** The locator gives no branch hours; Opel’s contact page gives only customer-service phone hours.                                                                                                                                                                       |
| Honda CFC Showroom - Service Center - Spare Parts       | **Hours:** Honda’s locations page does not publish service-center hours.                                                                                                                                                                                                         |
| Honda Obour - Service Center - Spare Parts              | **Hours:** Honda’s locations page does not publish service-center hours.                                                                                                                                                                                                         |
| Kia - El Rayes - Sano Cars                              | **Hours:** Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.; **Phone:** The current Kia service card gives no branch telephone; Kia’s site-wide line is not the independent operator’s branch line. |
| Kia - El Rawas Agoza 2                                  | **Hours:** Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.; **Phone:** The current Kia service card gives no branch telephone; Kia’s site-wide line is not the independent operator’s branch line. |
| Kia - El Omda Auto                                      | **Hours:** Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.; **Phone:** The current Kia service card gives no branch telephone; Kia’s site-wide line is not the independent operator’s branch line. |
| Kia - Glow                                              | **Hours:** Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.; **Phone:** The current Kia service card gives no branch telephone; Kia’s site-wide line is not the independent operator’s branch line. |
| Kia - Korean Center                                     | **Hours:** Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.; **Phone:** The current Kia service card gives no branch telephone; Kia’s site-wide line is not the independent operator’s branch line. |
| Kia - Abu Hetta Hurgada - Service Centre                | **Hours:** Kia’s English service card publishes no hours for this branch, and the Arabic locator’s working-hours table does not list it.; **Phone:** The current Kia service card gives no branch telephone; Kia’s site-wide line is not the independent operator’s branch line. |

## Google Business hours, checked and not used

On 2026-12-19 five of the rows still without an official schedule were checked on Google Maps for this note only; no Google value is recorded in any row. All five listings carried an hours block: Toyota El Abaseya (Mon-Fri 8 AM to 5 PM in the panel), Toyota Sheikh Zayed (open, closes 9 PM), Kia Glow (Mon-Thu 9 AM to 5 PM, Friday closed), Honda Cairo Festival City (open, closes 6 PM) and Mansour New Cairo (closed, opens 8 AM Sunday). That is 5 of 5 in a five-row sample, too small to extend to the other 29 rows.

Google hours are a different source class from the operator's own publication: the business sets them or users suggest them, they do not separate a service desk from a showroom, and the Mansour result matched a used-car site at the same Ring Road address rather than the service centre. Whether to accept them for the remaining rows is the reviewer's decision, not a data entry this file makes.

## Tests and CI results

**On the merged head `84b6e87613f631df06312e5b1715f9b93c7dce6e` (post-merge audit, 2026-12-19):**
`pnpm test:centers` is 18 of 18 (18 tests, 0 fail), `audit.ts` exits 0, `tsc -p scripts/service-centers/tsconfig.json`,
eslint and prettier are clean. CI on that head: `ci.yml` run 50521963411 (success, 8 of 8 jobs), Data CI run
50521963421, Accessibility run 50521963408 and 3D optimizer run 50521963419 — all success, all on `84b6e876`.

**Historical, before the merge:** every result in the block below belongs to the head named in it and to no
other commit. `pnpm test:centers` (16 of 16 at the time; the suite has since grown to 18), `audit.ts`,
`pnpm --filter @gap/db exec tsc --noEmit`, eslint and prettier were run on
`7411ebba61552f11eace923488da75e7bee77d08` (tree `111df4869532ffc8cd9a15d0a6d49a94a75afc05`). The four
pull-request workflows below ran on `d4619fb3c35bb5a12462223db20f133d6bcb8e12` (tree
`03141dab6ca0d428ebf6d3e23f83084993bfde1c`), the merge that the reviewed head adds one documentation commit
to; those CI numbers describe that merge commit, not a later one. Four pull-request workflows started on it
on 2026-12-19 at 09:01Z and all four passed.

| Workflow                   |                    Run | Result               |
| -------------------------- | ---------------------: | -------------------- |
| CI (`ci.yml`)              | #1182, run 50468334390 | success, 8 of 8 jobs |
| Data CI (`data-ci.yml`)    |  #293, run 50468334421 | success              |
| Accessibility (`a11y.yml`) |  #265, run 50468334396 | success              |
| 3D optimizer (`3d-ci.yml`) |  #405, run 50468334428 | success              |

The eight jobs in the CI run were Lint, format, types; Dataset invariants; Database (migrations, 87 constraint tests, rollback, seed); API tests with the 80% coverage gate; Web build + Storybook; docker compose; axe WCAG + Lighthouse; and Admin console e2e (Playwright). That run covers the whole merged tree, not only this directory. `scripts/service-centers/` also passed on its own: `pnpm test:centers` 16 of 16 at that head, and the type, lint and format checks in the commands below.

## Arabic names and cities: where each value comes from

Two different rules, because the two values are different things.

**The city** is the Arabic name of the city itself. `WP45B_CITY_AR` in `wp45b-data.ts` maps each row's own `city` value to that name, and every entry carries the Arabic page that states it, registered with the source type `city_reference`: the Arabic Wikipedia list of Egyptian cities for the city names, and the city's own Arabic article where it has one. 97 of the 100 rows carry the value. The three that do not are named below with the reason. These values are a reading of an Arabic page, not a translation of the English column; the page is cited on the row through `fieldSources.cityAr`.

**The centre name** is only ever the name the brand's own Arabic page prints. `WP45B_NAME_AR` holds those, and `WP45B_NAME_AR_REVIEW` holds the reason for every row that has none. Nine rows gained an Arabic name in this revision: seven Toyota rows from Toyota Egypt's Arabic locator feed, which returns the same location ids as its English feed, and two Mitsubishi rows from the Arabic dealer locator, matched on the branch phone number. Forty rows still have no Arabic name and say why in their own `note`: Renault (20), Ford (8), Kia (6), Opel (4) and Honda (2). Renault, Ford and Honda publish no Arabic page for these sites; Kia and Opel do publish one, but neither Arabic table carries a phone and neither runs in the same order as the English table, so a row cannot be tied to an Arabic row without an Arabic-language address match. No Arabic spelling is invented for any of them.

The other 51 Arabic names were already in the earlier package and carry no per-value quote in this branch: they are counted as unsourced by `audit.ts` (`nameArSourced` 9 of `nameAr` 60) and are declared here rather than presented as read. The `arabic` block of `audit.ts` is counts only (`nameAr`, `cityAr`, `both`, `nameArSourced`, `cityArSourced`, `nameArNeedsReview`); it lists no rows. The rows whose Arabic name or city is absent are named in the table above and in the rows of this file, and the full per-row comparison of the Arabic place against `city` is in `docs/evidence/wp45b-post-merge/address-rules.json`.

## Commit provenance

Eleven commits carry this branch's work: the eleven that came in through #261, `406f9c80..3962ffb2`. Two of them are merges, so nine are authoring commits: three by `Rook` and six by `Instinct Agent`. Counted by the author field across all eleven it is three `Rook` and eight `Instinct Agent`, because both merges are authored `Instinct Agent`:

| Commit                          | Author                                | What it is                                                                            |
| ------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------- |
| `d672f40`, `e610c14`, `f5b9fe9` | Rook `<rook@vision.local>`            | the earlier 43-row package, the `city_ar` column and seeder, and the Chery source fix |
| `e7069c7`                       | Instinct Agent `<agent@instinct.com>` | the 100-row catalog and the hours revision                                            |
| `7411ebb`, `11b641f`            | Instinct Agent `<agent@instinct.com>` | the CI record for the merged head, and the base/head wording with the Honda note      |
| `3f3fb0b`, `845538d`, `605bd3f` | Instinct Agent `<agent@instinct.com>` | the Arabic city values, the Arabic checks in the validator, and the Arabic names      |
| `d4619fb`, `3962ffb`            | Instinct Agent `<agent@instinct.com>` | merge commits: `feat/vision-phase-a` into this branch                                 |

The `Instinct Agent` commits were produced by an assistant working under the owner's instruction, not typed by the owner. No commit in the chain carries the author `WP45b <wp45b@local>`, and `0423534`, cited in an earlier version of this table, is not in this repository (`git cat-file -e`, `git rev-list --all` and the commits API all come back empty). The three `Rook` commits carry an author date earlier than their committer date (04:09 and 04:11 against 04:26 on 17 December), which is what the re-authoring described in `docs/reports/wp45b-post-merge-audit-step-1.md` leaves behind. The owner decides whether that attribution stands.

## How to review and test

`centers.ts` assembles the active rows. `wp45b-data.ts` contains the newly sourced records and field updates. `validator.ts` checks the count, Egypt scope, distinct normalized names/addresses, quotes and their source registrations, phone format, and an explicit reason for each missing field. A shared phone line is not a unique site identifier. `audit.ts` calculates this report's counts and lists every incomplete row.

```bash
pnpm test:centers
pnpm --filter @gap/db exec tsc -p ../../scripts/service-centers/tsconfig.json
pnpm --filter @gap/db exec tsx ../../scripts/service-centers/seeder.ts --dry-run
pnpm --filter @gap/db exec tsx ../../scripts/service-centers/audit.ts
pnpm exec eslint scripts/service-centers
pnpm exec prettier --check 'scripts/service-centers/**/*.{ts,md}'
```

No database was opened, seeded, approved or migrated. The existing DB schema stores one primary `brand_id`; additional documented brands, per-field citations and hours are in the catalog files. The patch does not add database columns, expose those fields in the UI, or claim a completed database rollout or live end-to-end validation.
