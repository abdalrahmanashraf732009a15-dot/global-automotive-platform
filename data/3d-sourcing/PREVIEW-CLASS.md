# The preview class

Order 096, decision 1. A separate class for the project's own temporary models, with its own
triangle and performance numbers, and a PLACEHOLDER badge that a visitor can see.

This file sits beside the production threshold, it does not replace it. The rule it sits
beside is `TRIANGLE_FLOOR = 20000` in `scripts/models/score.mjs`: a model offered as a real
production car needs 20,000 triangles at its high LOD before it reads as a car at all, and
nothing here lowers that number.

## What the class is

|                                          | production vehicle               | **preview**                                                |
| ---------------------------------------- | -------------------------------- | ---------------------------------------------------------- |
| `kind` in the manifest and the catalogue | `vehicle`                        | **`preview`**                                              |
| Badge                                    | none (credits panel)             | **PLACEHOLDER**, always, on every surface that shows it    |
| High-LOD triangles                       | 20,000 – 250,000 (score band)    | **3,000 – 60,000**                                         |
| Low-LOD triangles                        | —                                | **≤ 8,000** (the tier the studio loads first)              |
| LOD tiers                                | 3                                | **3, required** — a preview without a low tier cannot ship |
| File size, high LOD                      | —                                | **≤ 6 MB**                                                 |
| Interior                                 | required (20 of the score's 100) | **optional**; `studioTier: 'exterior'` when absent         |
| Texture set                              | required for the realistic bar   | **optional**; factor-only materials are allowed            |
| Licence record                           | CC0 / CC-BY / CC-BY-SA           | **PROJECT-GENERATED only**                                 |
| Review bound to the file's sha256        | required                         | **required**                                               |

## What the class may never skip

The preview class is a different set of numbers, not a shortcut past the rules:

1. **No brand marks and no imitation of a real production car.** The geometry is written for
   this project; no mesh, texture or profile is taken from a real car.
2. **No watermark.** The gate's name scan and a recorded visual review both apply.
3. **A licence record.** `PROJECT-GENERATED`, with the generator named, so a reader can
   reproduce the file.
4. **A recorded review bound to the file's sha256** — `review.watermark`, `review.mesh`,
   `review.stock`, `review.realistic`, plus `reviewer`, `reviewedAt` and `reviewMethod`.
5. **The performance numbers above.** A preview that is heavier than the production band is
   not a preview, it is a problem.
6. **The badge.** A preview that is shown without PLACEHOLDER is a production claim, and the
   class does not permit one.

## Why the class exists

A model that is honest about being temporary is better than no model, and better than a
production-shaped claim the project cannot support. The badge is what makes it honest: the
visitor is told the model is illustrative, and the catalogue is not asked to vouch for it.

## Where the class is expressed

- `apps/web/src/lib/asset-manifest.ts` — `AssetKind` carries `'preview'`, parsed the same way
  as a vehicle's LOD ladder so the studio can load it.
- The studio badge — PLACEHOLDER follows the kind, not the licence field.
- `tools/3d/build-test-vehicles.mjs` — the generator for the project's own vehicles; its
  output is the first member of this class.
