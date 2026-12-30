# ADR-0007: A price is shown in the currency its source stated, with the date, and is never converted

**Deciders:** the owner (what a price may claim), implemented by the engineering side.
**Related:** ADR-0002 (prices arrive from collection and keep their provenance), ADR-0013 (a price row carries the same verification fields as any other value).

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 6), on the owner's 15 decisions.

## Context

The launch markets are Egypt, UAE and Saudi Arabia, three currencies (EGP, AED, SAR), and the existing rule is that markets are never mixed. A converted price is a number no source ever published: it moves with the exchange rate of the day, it hides the dealer's own rounding, and it invites a comparison the project cannot support.

The repository already keeps the pieces: the API's vehicle type carries `priceAmount`, `priceCurrency` and `priceType` (`starting_price`, `list_price`, `price_on_request`), migration 0006 added price columns, and WP4's `variants` table adds `price_source` and `price_date`. There is no exchange-rate table and this ADR is why.

## Decision

1. **Store the price as the source stated it:** amount, currency code, the source, and the date the source stated it.
2. **Show the amount with its currency and its date** next to it. A price without a date is not displayed.
3. **No automatic conversion, anywhere:** not in the API, not in the UI, not in a comparison view, not in a filter.
4. **No cross-market price comparison.** A price band filter applies inside one currency. Selecting two markets shows two sets of prices, not one ranked list.
5. **A missing price is `null`,** rendered as "price not published" in both languages, never as zero and never as an estimate.
6. **Dealer prices stay labelled as dealer prices,** with the dealer's name, the date and the link, and are never mixed into an official price (the existing rule, unchanged).

## Consequences

- Every price on the site is a statement the source made, and the date makes its age visible.
- Users cannot sort across markets by price. That is the honest cost of not converting; a visitor who wants a comparison does it himself.
- The interface has work to do: currency code, date and source on every price, in two languages, without crowding the card.
- If a conversion is ever wanted, it needs its own decision, its own rate source and its own label. It cannot arrive as a formatting change.

## What this ADR does not decide

- Whether an explicitly labelled, approximate conversion is ever acceptable. That is the owner's call, and it is not taken.
- Which sources count as a price source for a given market.
- How a price history is kept when a source changes its figure.

## Source

Order 005 of 2026-12-12, §3 WP3 row 6 ("العملات: عرض العملة الأصلية + تاريخ + مصدر، مفيش تحويل تلقائي"). Repository facts: `apps/api/src/vehicles/vehicle.types.ts` (`priceAmount`, `priceCurrency`, `priceType`), `packages/db/migrations/0006_vehicle_price_and_acceleration.sql`, and WP4's `variants` columns in order 005 §4. The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
