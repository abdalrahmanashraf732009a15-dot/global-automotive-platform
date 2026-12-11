# ADR-0001: Display status is a separate axis from licence status

**Status:** DRAFT - pending Owner decision.
**Date:** 2026-12-11 (last updated)
**Blocks:** Phase A merge and public-site image display.
**Pending owner decisions:** Eight image decisions remain open: image path, Arabic badge text, display 24 or 20 images, C180 and Sunny (regenerate or exclude), market scope (Egypt only or Egypt plus Gulf), workshops/dealers (publish marked unverified or hold), site logo (replace YOUR CAR now or defer), and Facebook (personal account, dealer setup, or defer). No choice is made here.
**Deciders:** the owner (عبدالرحمن اشرف). Not decided by the reviewer, the manager or this agent.
**Related:** ADR-S06 (licence and provenance of vehicle pictures) stays the reference for what a licence means and which licence may be used. This ADR does not replace it, amend it or reinterpret it.

## Context

Until migration 0009 one pair of values decided whether a car picture reached the page: the row's `status` (published or not) and its licence (`license_is_approved()`). The licence record was answering two different questions at once:

1. What is this file, where did it come from, and what may be done with it? That is a licensing question, and ADR-S06 governs it.
2. May the catalogue show this file today? That is a product decision, taken by the owner, and it changes for reasons that have nothing to do with the licence: a render that does not match the car, a photograph withdrawn at a manufacturer's request, a picture held back until the owner has looked at it.

Because one pair of values answered both, the only ways to keep a picture off the page were to unpublish its row or to withdraw its licence record. Both lie: the file is still published and the licence may still be valid. And the only way to show a picture was to publish it, which is a statement about the record, not about the page.

Migration 0009 adds the missing axis. `vehicle_images.display_status` is an enum of `not_displayed` (the default), `displayed` and `withheld`; `display_status_reason` says why, and the database refuses `displayed` with no reason. The licence columns are untouched.

## The two decisions that disagree

The owner has given two answers about generated pictures, four weeks apart, and they cannot both be the serving rule:

- **2026-12-10, 15:56 (via the reviewer channel).** A picture generated inside this project may not stand in for a real manufacturer's model, whatever its licence record allows. This is the rule `FICTIONAL_BRAND_IDS` in `apps/api/src/vehicles/vehicles.service.ts` implements: no generated picture is served at all, because the catalogue holds no fictional car.
- **2026-12-11 (order 004).** The same pictures may be shown, provided they carry an AI badge, and the display decision that shows them must name generation in its reason.

The second is later, but the order also says that ADR-S06 stays the reference and that the choice belongs to the owner. A later order does not settle which of the owner's two answers is the rule for the catalogue, so this ADR records both and decides neither.

## Decision (proposed, for the owner to accept or reject)

The structural split is safe whichever answer the owner gives, so this ADR proposes it and leaves the picture policy open:

1. **Display and licence are separate.** A picture is served only when its display status is `displayed`. The licence gate (`license_is_approved()`, and `MediaService` re-checking it in the API) keeps deciding whether the file may be used at all. Neither gate replaces the other.
2. **Nothing is displayed by default.** Every existing row took `not_displayed` in migration 0009, so the catalogue serves no picture through this column until someone decides. All 24 catalogue pictures are `not_displayed` today.
3. **`displayed` carries its reason.** The database refuses the state without a non-empty reason; `vehicle_images_display_audit` records old state, new state, reason, actor and time for every decision.
4. **A generated picture is displayed only when the reason names generation.** `resolveServableImage` returns nothing for a displayed generated picture whose reason does not contain the word "ai" or "generated", and returns the picture with the badge `AI-generated` when it does. A display row that says `displayed` for a generated picture without saying why is treated as a mistake and serves nothing.
5. **The licence value for a generated picture is read two ways.** The licence rows the importer writes say `project_generated`; order 004 calls the same thing `generated-image`. Both are recognised, so neither spelling escapes rule 4.

`apps/api/src/vehicles/vehicle-images.service.ts` exposes the rule as `findServableByVehicle`. Nothing in the serving path uses it yet: the catalogue still reads its pictures exactly as it did before, so this change moves no pixel.

## Consequences

- A picture can be withheld without touching its licence, and the reason is on the record.
- A picture can be displayed without being published, which the schema now allows and the product may not want. Publishing stays a separate, unchanged gate; whether a displayed picture also has to be published is a product question, answered for now by `findServableByVehicle` asking for both.
- Two independent gates have to pass before a picture appears. That is the cost of the split and it is the point of it.
- The audit table is written by whatever changes the status. Migration 0009 does not install a trigger, because the writing path is the next phase's work.

## What this ADR does not decide

- Whether the 24 catalogue pictures are displayed at all, and if so which ones.
- Whether the 2026-12-10 answer or the 2026-12-11 answer is the rule for generated pictures. Both stand until the owner says which one governs.
- Whether the AI badge is the whole remedy for a generated picture, or whether the owner wants an additional label on the card, the detail page, or both.
- Whether `withheld` and `not_displayed` need different behaviour on the page. Today both serve nothing.

## Notes

- ADR-S06 is cited by name. No copy of it exists in this branch, so nothing here can contradict a clause this document cannot read; the reference is deliberate and unresolved.
- Migration 0009 changes no row, no licence and no file. It adds columns, a CHECK, two indexes and an audit table, and its down migration removes exactly those.
