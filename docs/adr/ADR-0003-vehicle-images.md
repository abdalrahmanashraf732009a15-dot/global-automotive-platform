# ADR-0003: Where vehicle pictures may come from, and which may be shown

**Deciders:** the owner. This ADR is DRAFT because the picture policy is his and is still open.
**Related:** ADR-S06 (drawn illustrations in the 57-model research catalogue, ACCEPTED, untouched by this ADR), ADR-0001 (display status as a separate axis from licence status, DRAFT), ADR-0018 (image licence policy, accepted in WP6 and also unmerged).

## Status

DRAFT - blocked on an owner decision. Recorded here, not settled here.

## Context

Three separate rules about pictures are in force at once, and they do not agree:

1. **Order 005 §0.6:** `display_status` is not to be touched; every image stays `not_displayed` until the owner decides. Migration 0009 added the column with `not_displayed` as the default, and all 24 catalogue pictures are `not_displayed` today.
2. **The owner's current rule, 2026-12-08 (pasted decisions 14:25 and 17:08):** no CC BY-SA photographs in the published version; only images with clear commercial-use rights, with source, licence and attribution recorded; an AI-generated image is never shown as the actual car; no logo or trademark without permission. The AI Patrol image and six CC BY-SA records were removed from the preview on his explicit approval.
3. **WP6's ADR-0018 (this M0, unmerged):** accepts `wikimedia` (CC0, CC-BY, CC-BY-SA), `manufacturer-authorized`, `generated` and `placeholder`, and says generated images are "NOT for real brands".

The 2026-12-11 order (004) said a generated picture may be shown with an AI badge. ADR-0001 already records that answer against the 2026-12-10 answer (no generated picture stands in for a real model) and decides neither, because a later order does not settle which of the owner's two answers governs.

This ADR adds the question the order asked it to record: where a picture may come from at all. It does not re-open the display question, which belongs to ADR-0001.

## Decision (proposed, for the owner)

Four source classes, in this order of preference:

1. **Wikimedia** - CC0 or CC-BY, attribution recorded, the licence URL kept with the file. CC-BY-SA is listed by ADR-0018 but conflicts with the owner's 2026-12-08 rule that no CC BY-SA photograph is published; until he says which governs, a CC-BY-SA file is treated as not publishable.
2. **Manufacturer-authorised** - explicit written permission on file (the written message or e-mail kept as evidence), not a picture taken from a manufacturer's website without one.
3. **Generated** - an illustration produced inside the project, labelled as an illustration. Whether it may stand in for a real manufacturer's model is exactly the open question of ADR-0001; this ADR does not answer it.
4. **Placeholder** - a solid surface with the brand name, no photograph. Always allowed, and the default while the classes above are unresolved.

Rejected as a licence: `unknown`, a Google Images result, a Pinterest pin, and a manufacturer website picture without permission. A screenshot is not a licence.

## Consequences

- The catalogue can be built today without a single unresolved picture: placeholders are always available, and they are what the cards show while `display_status` stays `not_displayed`.
- The preference order and the rejected classes are safe whichever way the owner settles the generated-image question, so they can be implemented now.
- The project keeps two lists of accepted licence types until WP6 merges: this one and ADR-0018's. The difference is CC-BY-SA and the generated class, and it is the same disagreement the owner has to settle.
- Attribution obligations are per file, not per site: a CC-BY picture with no recorded attribution cannot be shown even where the licence type is accepted.

## What this ADR does not decide

- Whether any picture is displayed, which one, and in what order. That is ADR-0001 and the eight open image decisions it lists.
- Whether a generated picture may represent a real manufacturer's model, with or without a badge.
- Whether CC-BY-SA is acceptable for the published site. ADR-0018 says yes, the owner's 2026-12-08 rule says no.
- The Arabic wording of any badge.

## Source

Order 005 of 2026-12-12, §3 WP3 row 2 ("صور السيارات: Wikimedia + أذونات + صور بديلة + صور مولدة بشارة") and §0.6 (display_status untouched); the owner's 2026-12-08 image rule as recorded in `docs/reports/VISION-REVIEW.md` §ح; `docs/adr/ADR-0001-display-status-vs-license.md`; WP6's ADR-0018 in order 005 §6. The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
