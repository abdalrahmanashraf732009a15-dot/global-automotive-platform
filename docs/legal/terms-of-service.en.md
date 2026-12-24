> **DRAFT — NOT LEGAL ADVICE.** Drafted 2026-12-14 from the code and data on branch
> `feat/m2-wp18-legal` (base `c85f092d`). It has not been reviewed by a lawyer and must not be
> published as it stands. Every `[[PLACEHOLDER]]` has to be filled by the owner first; the list is
> in [README.md](README.md). The Arabic version is
> [terms-of-service.ar.md](terms-of-service.ar.md).

# Terms of Service — VISION

Version: draft 0.1 · Date: 2026-12-14 · Operator: `[[OPERATOR_LEGAL_NAME]]`

## 1. Who operates this service

VISION (the "site") is operated by `[[OPERATOR_LEGAL_NAME]]`, `[[REGISTRATION_NUMBER]]`,
registered at `[[REGISTERED_ADDRESS]]` ("we", "us"). You can reach us at `[[CONTACT_EMAIL]]`; the
contact route that exists today is described in section 13.

## 2. What the service is today

The site is an information and visualisation platform for cars. It has two parts:

- **A car catalogue.** Model pages with specifications, prices where a source publishes one, and
  photographs or illustrations. It covers the markets the catalogue documents today; the list of
  markets on `/markets` is generated from the records themselves, so it grows as records are added.
- **A 3D studio.** An interactive viewer (`/studio`) that loads a small set of 3D models and lets
  you change paint, wheels and environment, with a measurement and an A/B comparison view.

The site does **not** sell cars, parts or services, and it has no checkout, cart, order or payment
step. Nothing on the site is an offer to sell, a binding quote, or a reservation.

The site is available in English and Arabic. English is the default locale; Arabic carries the same
pages and the same data.

## 3. Accounts

There is **no public registration** today: the site has no sign-up form, no "create account" route
and no password-reset flow, and it asks no visitor for a name, email address or phone number. The
accounts that exist are internal staff and administrator accounts used to publish and moderate
catalogue data.

The site does show a public sign-in page at `/sign-in`, and its fields are disabled: the page says
on itself that accounts are not open. If public accounts are introduced, these terms are updated
before the feature runs, not after.

## 4. Catalogue data, sources and accuracy

- Every published value comes from a document we cite: a manufacturer's own page or brochure, or a
  public-domain government dataset (NHTSA vPIC). Each record carries its source, its retrieval
  date and a verification status in the database.
- **A fact the source does not state is left empty and shown as unavailable.** We do not fill a gap
  from another market, another model year or an estimate, and a missing figure is not replaced by a
  guess.
- **Prices are the source's own figure in the source's own currency.** A catalogue price is printed
  in that currency and is never replaced by a converted figure. A conversion uses a stored rate and
  prints the rate and where it came from next to the result; where no rate is stored for a pair, the
  site does not convert it rather than estimate one. A price may be a starting price or a list
  price, and the page says which; a dealer price is labelled as a dealer price with the dealer's
  name and date, and is never mixed with an official price.
- Specifications, equipment, availability and prices change without notice, and a market's
  published figure can differ from the figure on the site between two retrievals. **For a decision
  that matters, check the manufacturer's current published document.** The catalogue is not a
  substitute for it.

## 5. Markets and currencies

The catalogue documents records per market. A market appears on `/markets` only when the catalogue
holds records for it, and the site states which markets are available today instead of listing
planned ones. The catalogue prints each record's own figure in that record's own currency; a
conversion between currencies is a service that uses a stored rate carrying its source and the date
it was read, and it refuses a pair it holds no rate for instead of estimating one. Duty, delivery and
local pricing rules are not calculated by the site; where the data does not carry a figure, the page
says so.

## 6. The 3D studio and its models

- The studio is **experimental** and is excluded from search engines until the owner's launch
  conditions are met.
- The models available today are **placeholders and procedural test vehicles, labelled as such**.
  They are not licensed production models of any real car, and they are not dimensionally accurate
  representations of a specific vehicle.
- A modification you make in the studio is a visual preview held in your browser session. It is not
  an order, a fitment confirmation or a quote, and nothing is saved to an account (see section 3).
- Parts, fitment rules and pricing for modifications are not part of the service today. When they
  are, these terms and the studio's own notices are updated first.

## 7. Images, illustrations and trade marks

- Catalogue images today are **generated illustrations**, recorded as generated in
  `docs/licenses/images.json`, plus images supplied by the operator and a public-domain map
  (Natural Earth). Each asset's licence and attribution are recorded in that file.
- Manufacturer and brand names, logos and model names belong to their owners. We name them to
  identify a vehicle, a dealer or a workshop. Naming a brand is not a claim of affiliation,
  sponsorship or endorsement by that brand, and no brand has approved this site.
- If you believe an image or a mark is used without the right to do so, write to
  `[[CONTACT_EMAIL]]` and we will review it.

## 8. Dealer and workshop listings

`/dealers` and `/workshops` list businesses with the details those businesses publish themselves on
their own official locator pages: name, address, phone number, opening hours, website and the
services they state. Each row carries the page it came from and the date it was checked. The
listing is informational: we do not endorse a business, we do not verify its work, and we are not a
party to anything you agree with it. A business that wants its row corrected or removed can write to
`[[CONTACT_EMAIL]]`.

## 9. Acceptable use

You agree not to:

- scrape, crawl or bulk-extract the catalogue or the directories, or work around the request limits;
- attempt to access an account, an administrative area or data you are not authorised to access, or
  probe, scan or test the security of the site without written permission;
- copy the catalogue in a way that hides its sources, or present our data as your own;
- use the site in a way that breaks the law, or misrepresent an affiliation with us or with a brand.

We may rate-limit, block or refuse traffic that does these things.

## 10. Intellectual property

The site's own text, layout, code and generated illustrations belong to the operator or are used
under the licence recorded for them. Third-party data, images and trade marks remain their owners'
property and are used under the terms recorded with each one. You may read, share links to and
print pages for your own use; you may not resell the catalogue or republish it as a dataset without
written permission.

## 11. Availability and changes

The site is provided as it is and as available. We do not promise uninterrupted access, and features
may change, be withdrawn or be marked experimental. The studio, the dealers and workshops
directories and any market coverage may change without notice. We may suspend access to protect the
service or other users.

## 12. Liability

- The catalogue, the studio and the directories are informational. We do not warrant that a
  specification, a price, an address, a phone number or a 3D preview is accurate, current or
  complete, and we are not liable for a decision taken on the strength of one without checking the
  source.
- To the extent the law allows, we are not liable for indirect or consequential loss, or for loss of
  profit, arising from use of the site.
- Nothing in these terms excludes a liability that cannot be excluded by law, including liability
  for death or personal injury caused by negligence, or for fraud.
- `[[OWNER_DECISION: liability cap, if any, and the jurisdiction whose law sets it]]`

## 13. Contact

The only contact route that exists today is the project's public issue tracker:
`https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/issues`, reached from
`/contact`. A private contact address for legal notices, data requests and takedown requests has to
exist before these terms are published: `[[CONTACT_EMAIL]]`.

## 14. Changes to these terms

We publish a new version with a new date when the service or the rules change, and a change that
affects your rights is announced on the site before it takes effect. The version and date at the top
of this document identify the version in force.

## 15. Governing law and disputes

`[[OWNER_DECISION: governing law and the courts or dispute route]]`. Nothing here removes a right
you have under the mandatory law of the country where you live.

## 16. Where each statement in this draft comes from

This section is not part of the published terms. It records the code and data each factual claim
rests on, so a reviewer can check the draft against the product.

| Claim                                        | Evidence in this repository                                                                                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No registration, login only                  | `apps/api/src/auth/auth.controller.ts` has `login`, `refresh`, `logout` and no `register`                                                                                                                                                   |
| Two locales, English default                 | `apps/web/src/i18n/routing.ts` (`locales: ['en','ar']`, `defaultLocale: 'en'`)                                                                                                                                                              |
| No checkout, cart or payment route           | No route in `apps/api/src` outside `auth`, `vehicles`, `search`, `vdv`, `studio`, `media`, `admin`, `users`, `builds`                                                                                                                       |
| Prices in the record's own currency          | `apps/web/src/app/[locale]/markets/page.tsx` formats `price` + `price_currency` and never restates a stored price; conversion is `apps/api/src/currency/currency.service.ts` (stored rate, no fallback) with `apps/web/src/lib/currency.ts` |
| Markets listed from the records              | Same file: `markets` is built from `cars.map(v => v.market)`                                                                                                                                                                                |
| Every value cites a source                   | `scripts/ingestion/README.md`; `0010` makes `data_sources.url NOT NULL UNIQUE`                                                                                                                                                              |
| Missing values stay empty                    | `scripts/ingestion/README.md` ("A `NULL` beats a guess")                                                                                                                                                                                    |
| Studio models are placeholders               | `apps/web/src/components/StudioViewer.tsx` (`ModelId` = `coupe`, `suv`, `test_sport_001`, `test_suv_001`)                                                                                                                                   |
| Studio is out of the index                   | `apps/web/src/app/[locale]/studio/page.tsx` (`robots: { index: false }`)                                                                                                                                                                    |
| Catalogue images are generated illustrations | `docs/licenses/images.json`, `docs/architecture/image-licensing.md` §"the 54 catalogue images"                                                                                                                                              |
| Dealer/workshop rows carry their source      | `apps/web/src/lib/dealers.ts`, `apps/web/src/lib/workshops.ts`, `apps/web/src/data/dealers.json`                                                                                                                                            |
| Contact route is the issue tracker           | `apps/web/src/app/[locale]/contact/page.tsx` (`NEXT_PUBLIC_ISSUES_URL`)                                                                                                                                                                     |
