# From a preview placeholder to a realistic model — technical plan

Order 096 follow-up. What it takes to move `test_sport_001` from the preview class to a model
that reads as a car from the inside and the outside, what tools that needs, and how long each
stage is. Nothing here is a publishing permission; it is the plan the reviewer asked for.

## 1. Where the model actually is (measured, 22 Dec 2026)

|           |                                                                                                                                                     |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Geometry  | 21,140 triangles at the high LOD, 2,804 medium, 1,476 low — all parametric, written by `tools/3d/build-test-vehicles.mjs`                           |
| Materials | 6 PBR factor-only materials (body, glass, trim, tire, rim, light). **Zero textures, zero UVs** — `inspection.imageCount` is 0                       |
| Parts     | body shell, greenhouse, two lamp boxes, 4 seat boxes + 1 dash box, 4 wheel cylinders                                                                |
| Missing   | wheel arches, panel gaps, mirrors, door handles, grille, light lenses, exhaust, underbody, any interior detail beyond boxes                         |
| Gate      | `accepted`, score 79/100 (licence 14, interior 20, geometry 20, metadata 15, source trust 0, brand risk 10)                                         |
| Studio    | the normal visitor path renders a **still image**; the live viewer mounts only at `?viewer=1` (`StudioStage` returns `still` unless the query asks) |

The score is not the problem. The silhouette is: the greenhouse reads as a separate wedge, the
body reads as a slab, and the low LOD — the one the studio actually loads — is where that is
most visible.

## 2. What "realistic" means here, in parts

### Outside

1. **Wheel arches** cut into the shell, with a consistent radius and a lip. Without them the
   wheels read as stuck on the side.
2. **Beltline and shoulder**: one continuous surface from the nose over the doors to the boot,
   with the shoulder crease the light catches.
3. **Panel gaps**: doors, bonnet, boot as inset seams (0.8–1.2 cm), not painted lines.
4. **Lamps**: a lens volume, an inner reflector, an emissive element. Front and rear differ.
5. **Grille and lower intake**: a recessed volume with slats, no badge.
6. **Mirrors, door handles, wipers, aerial**: small parts that carry scale.
7. **Wheels**: modelled spokes, tyre sidewall with a shoulder radius, brake disc visible behind.
8. **Underbody and exhaust**: a floor pan and a tip, so the car does not float.

### Inside

1. **Dashboard**: a full-width form with a cluster hood, a centre stack, vents and a screen
   recess. The current single box is not a dashboard.
2. **Steering wheel**: rim torus, two or three spokes, a column, and a hub.
3. **Seats**: cushion, backrest, headrest as separate forms, with rails; the driver's seat is
   what the interior camera sees first.
4. **Centre console, gear lever, pedals, door cards, rear bench, headliner, sun visors,
   interior mirror.**
5. **Materials inside**: leather or fabric roughness, a soft-touch dash, a metal trim strip.

### Materials and UVs (the part that is missing entirely today)

- One UV set per part, non-overlapping, with a 2–4 m texel density for exterior panels.
- PBR set: baseColor, metallicRoughness, normal, ambient occlusion.
- Paint: clearcoat via `KHR_materials_clearcoat`; glass via `KHR_materials_transmission` or a
  baked alpha, whichever the viewer supports — `StudioViewer` today reads factors only, so the
  glass path is a viewer change, not only a model change.
- Textures are project-generated (no third-party imagery), so the licence record stays
  `PROJECT-GENERATED`.

## 3. LOD tiers

| Tier       | Target triangles | What it keeps                                     | What it drops                            |
| ---------- | ---------------- | ------------------------------------------------- | ---------------------------------------- |
| high (0)   | 120,000–180,000  | everything above                                  | nothing                                  |
| medium (1) | 35,000–50,000    | exterior detail, dashboard and front seats        | rear bench detail, small trim, underbody |
| low (2)    | 6,000–10,000     | silhouette, arches, lamps, wheels, seats as forms | panel gaps, interior trim, spokes        |

The low tier is the acceptance gate for shape: if the car does not read at 6–10k triangles it
does not read on the devices that load it first (`chooseInitialLod` starts weak devices at LOD2).

## 4. Toolchain — and what is not installed

| Need                                                                       | Tool                                                                | Status                                                                        |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Boolean cuts (arches, grille recess), UV unwrap, retopology, normal baking | **Blender (bpy, headless)**                                         | **not installed in this environment** (`blender` absent, `bpy` module absent) |
| LOD simplification with a triangle budget                                  | `@gltf-transform/functions` `simplify` (meshoptimizer)              | installed, v4.5.1                                                             |
| Compression, dedup, prune                                                  | `@gltf-transform` + meshopt                                         | installed and already in the generator                                        |
| Inspection, triangle/material facts                                        | `scripts/models/glb.mjs`                                            | installed (and now counts indices correctly)                                  |
| Gate                                                                       | `scripts/models/gate.mjs`                                           | installed                                                                     |
| Visual evidence                                                            | headless Chrome + the studio viewer, or an offline three.js harness | working                                                                       |

**The blocker is Blender.** Steps 2 (outside) and 3 (inside) as described need booleans, UV
unwrapping and normal baking. Both are possible without it — every part can be written as
parametric geometry the way the shell is today — but the cost is roughly three to four times
the effort per part, and normal baking is not possible at all without a DCC.

Two ways forward, both need a decision:

- **Install Blender** (a ~300 MB download into this environment) and author the model properly.
- **Stay parametric** and accept a stylised, low-detail look that never reaches "realistic" in
  the sense the reviewer means.

## 5. Stages and time

Estimates assume one person working on this model alone, and exclude review cycles.

| Stage | Work                                                                                                                                                                                                                 | Estimate |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| S0    | **Preview class**: a separate `kind` in the catalogue and the manifest, its own triangle floor (e.g. 3,000) and its own performance budget, the PLACEHOLDER badge driven by that kind rather than by a licence field | 0.5 day  |
| S1    | **Silhouette**: proportions, cabin joined into the shell, wheel arches, camera preset distance                                                                                                                       | 1–2 days |
| S2    | **Exterior detail**: lamps, grille, mirrors, handles, panel gaps, wheels with spokes                                                                                                                                 | 3–5 days |
| S3    | **Interior**: dashboard, wheel, seats, console, door cards, rear bench                                                                                                                                               | 5–8 days |
| S4    | **UVs and materials**: unwrap, generate the texture set, bake normals, glass and clearcoat                                                                                                                           | 3–5 days |
| S5    | **LOD ladder**: simplify to the three targets, verify the low tier by eye from four angles                                                                                                                           | 1–2 days |
| S6    | **Evidence and review**: contact sheets, gate run, studio capture, credits record                                                                                                                                    | 1 day    |

**To a preview-quality placeholder that reads as a car: S0 + S1 = 2–3 days.**
**To a model that passes the reviewer's "realistic" bar, inside and out: S1–S6 = 3–4 weeks**,
of which the interior and the materials are the two long poles.

## 6. Order of work, if the plan is approved

1. S0 first: the preview class has to exist before more preview models are added, or every one
   of them has to be reclassified later.
2. S1 on this model only, judged from four angles at the **low** LOD.
3. Decide on Blender before S2. Without it, S2 and S3 stay parametric and the realistic bar is
   out of reach; with it, S2–S4 are ordinary modelling work.
4. S5 and S6 last, once the shape is accepted — LODs of a shape nobody accepted are wasted.

## 7. What this plan does not touch

The 72 catalogue models, the catalogue itself, the gate's thresholds, `score.mjs`, and the
database. The preview class is additive: a new kind with its own numbers, beside the existing
rules rather than through them.
