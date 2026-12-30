# ADR-0017: The 3D studio is Three.js over licensed GLB models, seven features in M0 and thirteen in M8

**Deciders:** the owner (what the studio offers, and that no unlicensed model ships); the supervisor for the build order.
**Related:** ADR-0018/ADR-0019 (licence policy for images and 3D, WP6), ADR-0003 (pictures), ADR-0014 (a saved design belongs to an account), ADR-0008 (where the `.glb` files are stored).

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 16), on the owner's 15 decisions and the 3D Studio specification.

## Context

The owner's product promise is that a visitor builds his own car. The tools are free (Three.js, Blender, GLB), and the models are the bottleneck: a car model takes 40 to 80 hours in Blender, and the free models that exist are mostly view-only, which cannot be shipped.

The repository today has two models, not four: a generic coupe ("Azura") and a generic SUV body extracted from a passenger-car pack, both CC-BY-4.0, both recorded in `docs/licenses/3d-models.json`, and both marked "spike only, NOT approved for production use". The studio routes exist (`/studio`, `/studio/compare`, `/studio/measure`) and a WebGL fallback is tested.

The owner's rule is explicit: do not publish an unlicensed model, and do not claim a specific car is supported in 3D before its model exists.

## Decision

1. **Stack:** Three.js in the browser, GLB assets, materials applied by mesh name, a design configuration object, and components for the parts a design can change.
2. **Twenty features, split:** seven work in M0 (exterior, interior, wheels, colours, spoiler, body kit, and saving a design); thirteen are M8. Nothing claims 20/20.
3. **Every model carries its licence in the data:** `models.json` entries have `license` (`cc0`, `cc-by`, `cc-by-sa`, `commercial`, `in-house`) and `licenseUrl`, and `assets_3d` in the database holds the same record with `attribution` and `is_production_ready`.
4. **A model without a licence record does not ship.** No "we'll fix the licence later", no "it's just a test model" on a public page.
5. **No car is claimed as supported before its model exists.** The studio shows the models it has and says so; it does not list a catalogue of cars that cannot be opened.
6. **A design is data:** `designs_3d` stores the configuration as JSON with an owner and a public flag, so a saved design survives a model update that does not break its ids.
7. **Dependencies are a decision, not a convenience.** `@react-three/fiber`, `@react-three/drei` and `three` enter only after a bundle-size and licence check, because the bundle budget is already tight.

## Consequences

- The studio can ship in M0 on the two models that exist, if their licence records are upgraded from spike to production, which is the owner's decision and has not been taken.
- **The order's assumption of "4 in-house models" is not true in the repository.** There are two models, neither in-house: both are CC-BY-4.0 by outside authors, requiring attribution. WP7 has to either build the missing models (40 to 80 hours each) or present the two.
- Seven of twenty features is a foundation, not a product. The gap is visible to anyone who reads the milestone, which is why it is stated in the ADR.
- Saving a design needs an account (ADR-0014) and a table (WP4's `designs_3d`), so the studio's last M0 feature depends on both.
- A model update that renames meshes breaks material application; the mesh-name convention is therefore part of the contract, not an implementation detail.

## What this ADR does not decide

- Which car models are built next, and whether any are bought or commissioned (the owner's budget rule says no purchases).
- Whether the studio is on the main navigation. It is off it for now, by the 2026-12-08 decision.
- The full list of the twenty features beyond the seven named for M0.

## Source

Order 005 of 2026-12-12, §3 WP3 row 16 ("3D Studio: Three.js + Blender + GLB + Materials + Components + Config، 20 خاصية، مفيش نموذج غير مرخص") and the annex §ثالثاً WP7 (the seven M0 features, `DesignConfig`, `models.json`); WP6's ADR-0019. Repository facts: `docs/licenses/3d-models.json` (two CC-BY-4.0 models, "spike only, NOT approved for production use"), `apps/web/public/models/`, `apps/web/src/app/[locale]/studio/`. The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
