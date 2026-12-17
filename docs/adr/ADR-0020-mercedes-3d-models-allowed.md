# ADR-0020: Mercedes-Benz 3D models may ship — the order 058 prohibition is superseded

**Deciders:** the owner, 17 Dec 2026 (relayed by the assistant's main agent the same night, and going to the reviewer).
**Related:** ADR-0017 (the 3D studio ships Three.js over licensed GLB models; this ADR amends its model policy for one marque), ADR-0003 (vehicle pictures), ADR-0018/ADR-0019 (licence policy for images and 3D).

## Status

ACCEPTED — owner decision of 2026-12-17. Supersedes the Mercedes-Benz prohibition in order 058.

## Context

Order 058 excluded Mercedes-Benz from the 3D catalogue. That prohibition is now withdrawn by the owner. No other marque was ever excluded, and the four rules that decide whether a model ships were never marque-specific.

The four rules a model must pass, in the owner's words and unchanged by this ADR:

1. **Stock** — no livery, no body kit, no aftermarket wheels, no sponsor marks.
2. **Realistic** — it must look like the real car, not a hobby or 3D-print mesh; judged from a render, never from metadata.
3. **Interior present** — seats, dashboard and steering wheel.
4. **Free** — no paid asset; attribution allowed and recorded; nothing that forbids commercial use.

## Decision

1. **Mercedes-Benz models are allowed** on the same terms as every other marque. A Mercedes-Benz model that passes the four rules ships; one that fails them is rejected for the reason it fails, not for the badge.
2. **No Mercedes-Benz generation is skipped because of the brand.** If a generation has a compliant free model, it enters the catalogue.
3. **The licence is the author's, not the marque's.** Every model carries its own licence (CC0, CC BY or CC BY-SA), its author, its source URL and the attribution text required by that licence, recorded per file in the catalogue manifest.
4. **The marque appears because the car is the car.** The name and shape are used to describe the vehicle the visitor is building, not to claim endorsement, sponsorship or affiliation with Mercedes-Benz or any other manufacturer.

## Consequences

- Mercedes-Benz entries in the catalogue carry the same licence record, attribution and four-rule evidence as any other model; nothing about them is treated as exceptional.
- A reviewer reading order 058 will find a prohibition that no longer applies. This ADR is the record that it was withdrawn, and it is dated to the owner's decision.
- The same four rules continue to govern every marque, so nothing in this ADR widens what a model may look like, only which badges may appear.
- If a manufacturer's marks inside a model's textures are later found to be the issue (as ADR-0017's licence checks already handle for the two spike models), that is a per-model texture finding, not a marque ban.

## Source

The owner's decision, relayed 17 Dec 2026: Mercedes 3D models are allowed, the "no Mercedes" prohibition in order 058 is superseded, and the four criteria above are the basis. Repository facts: `docs/adr/ADR-0017-3d-studio.md` (the studio's model policy), `docs/licenses/3d-models.json` (per-model licence records), `data/3d-sourcing/` (the catalogue state and manifest this applies to).

## Date

2026-12-17
