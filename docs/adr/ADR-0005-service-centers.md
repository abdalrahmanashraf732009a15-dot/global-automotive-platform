# ADR-0005: Service centres start at ten documented entries and grow to a hundred

**Deciders:** the supervisor for the scope; the owner for what the directory claims publicly.
**Related:** ADR-0013 (each centre carries its verification fields), ADR-0002 (collection method), ADR-0010 (how a visitor reports a wrong address).

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 4), on the owner's 15 decisions.

## Context

A directory of workshops and service centres is only useful if the addresses and phone numbers work. A large scraped list of places that closed two years ago is worse than a short list that is current, and the project has no way to call a hundred places to check.

M0 does not seed this data at all: order 005 keeps data out of M0 and starts it in M1. What M0 fixes is the shape and the promise.

## Decision

1. **Ten centres first, each documented:** name in both languages where the source gives it, category, address, city, country, and a `source_url` with the date it was checked. Ten entries that pass review beat a hundred that do not.
2. **Six categories:** maintenance, tuning, tires, care, protection, inspection. One category per centre in M0; a centre that does several is listed under the one its own material leads with.
3. **Growth to a hundred is a target, not a claim.** The hundred is the M4 target. Nothing on the site states a count of covered centres until that count is true.
4. **No partnership is implied.** A listed centre is a documented place, not a partner, a sponsor or an authorised dealer. No listing may suggest otherwise, and no paid placement exists.
5. **Every centre is re-checked.** An entry whose `verified_at` is older than the review window is shown as unverified rather than silently trusted. The window is set with ADR-0013's review cadence, not here.

## Consequences

- The directory launches small and honest. Ten entries in Egypt are achievable from published sources; a hundred across three markets is a data effort that has to be scheduled.
- Re-verification is recurring work with no automation behind it yet, so the count of stale entries has to be visible to whoever reviews.
- Because M0 ships no data, this ADR's effect in M0 is the table and the rules, not the directory.
- A centre that changes address is the common failure. The report path in ADR-0010 (`report_incorrect_info`) is what catches it.

## What this ADR does not decide

- Which ten centres, and which city they are in.
- Whether a business may claim or edit its own listing later.
- The review window, and who re-checks.

## Source

Order 005 of 2026-12-12, §3 WP3 row 4 ("مراكز الخدمة: ابدأ بـ10 موثّقين، توسع لـ100") and §4 WP4 table 8 (`service_centers`). The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
