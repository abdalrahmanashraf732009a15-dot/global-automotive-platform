# 3D model selection (M1 WP7)

Status: written by `scripts/3d/select-best.ts` from the candidate files in `data/3d-candidates/`.
No merge, no `main`, no tag. Nothing here downloads or ships a model; it records which free model
would be used for each brand and why.

## What was searched

- **Sketchfab** (`api.sketchfab.com/v3/search`): one search per allowed licence (`cc0`, `by`,
  `by-sa`), downloadable only, then `/v3/models/<uid>` for the licence text, materials, textures
  and price. Anonymous; no token needed.
- **Poly Pizza** (`api.poly.pizza/v1.1`): needs an API key and answers 401 without one. No key is
  available, so that source returned nothing in every search and its note is recorded in each
  `all-candidates.json`. Nothing was invented for it.

## Scoring

| criterion | weight | how it is measured                                                                                                                                  |
| --------- | -----: | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| interior  |     30 | an interior a visitor can look at: verified in the downloaded GLB's node and material names, or, when not downloaded, named in the model's metadata |
| realism   |     25 | polygon bands: 500k+ 25, 250k+ 23, 120k+ 20, 60k+ 16, 25k+ 11, 10k+ 6, below 2                                                                      |
| licence   |     20 | inside the allowed list (CC0, CC-BY, CC-BY-SA, commercial)                                                                                          |
| price     |     15 | free; a price above zero refuses the candidate outright                                                                                             |
| materials |     10 | the model carries materials, not a bare mesh                                                                                                        |

A candidate is **refused**, not scored, when its licence is unknown, view-only, ND or any NC
variant, or when it costs anything. A model is only selected at **70 or above**.

## The ten models

| brand         | model            | chosen model                               | licence |  polygons | score | meets 70 | interior                                   | thumbnail                                                                                                                                                      |
| ------------- | ---------------- | ------------------------------------------ | ------- | --------: | ----: | :------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| audi          | a6               | Audi A6 Avant                              | CC-BY   | 1,361,798 |   100 | yes      | verified in GLB (interior.070)             | [thumb](https://media.sketchfab.com/models/0c543362fef5438bbbf7b3d9c1743e73/thumbnails/1eac2840fa4d48f490077c925460dd9c/26bbbe17b15e4b29b5dcb2746194620d.jpeg) |
| bmw           | 3-series         | BMW 3 Series touring (E46) 2001            | CC-BY   | 1,194,461 |   100 | yes      | verified in GLB (desirefx.me_005_interio…) | [thumb](https://media.sketchfab.com/models/478330312c3d46fd94999c3133ce0366/thumbnails/cb05c18aa66b415e8265eb24702e6870/dc92be38ac7e46ed8972e9da17e89f61.jpeg) |
| chery         | tiggo-7-pro      | Chery Tiggo in snow                        | CC-BY   | 1,781,730 |    70 | yes      | no evidence                                | [thumb](https://media.sketchfab.com/models/646178bea58d4cc5ba258f1c4ae540b4/thumbnails/ea4e0d4f78ee47859eb9c60c40bd30da/364a184741e647c7b4cf5888e3a8bfe2.jpeg) |
| chevrolet     | tahoe            | 2021 Unmarked Chevrolet Tahoe Z71 Premier… | CC-BY   |   746,426 |   100 | yes      | verified in GLB (Interior)                 | [thumb](https://media.sketchfab.com/models/298b079768eb47948421a40a3311868b/thumbnails/9b47fd8e03064b42aba9d4e801626aaf/7533a78d1ba44633a3fdc797b1a78eb2.jpeg) |
| lexus         | rx               | 2023 Lexus RX500h F Sport                  | CC-BY   |   598,789 |   100 | yes      | verified in GLB (M_2023_Lexus_RX500h_F_S…) | [thumb](https://media.sketchfab.com/models/8a3267c9972e4b638a3d5cc7e049211b/thumbnails/b660bd8e12344e658916f57244fe3714/72a29ba9043d4cd4aaa912aa8d2dc6c7.jpeg) |
| mercedes-benz | c-class          | 1997 Mercedes C-class W202                 | CC-BY   | 1,222,429 |   100 | yes      | verified in GLB (interior)                 | [thumb](https://media.sketchfab.com/models/d367d28eee22450da57ab4b7a2f0c56d/thumbnails/006601bf256643ad99f02d871d409d98/fa715b200c2e4e2da15182a3c745f2a5.jpeg) |
| mg            | zs               | Mg Astor Zs                                | CC-BY   |   587,084 |   100 | yes      | verified in GLB (astor_seats_R_86)         | [thumb](https://media.sketchfab.com/models/373b2ab7a9ae421a8ff6844b989683f1/thumbnails/86a90ecb89ff4f13b72b280a29e7edc1/ffcee31b382f43318db52c88c448de8c.jpeg) |
| mitsubishi    | outlander        | 2026 Mitsubishi Outlander ES               | CC-BY   |   964,944 |   100 | yes      | verified in GLB (int_1st row seat R_382)   | [thumb](https://media.sketchfab.com/models/6347047d7187409aa85df73559f5298e/thumbnails/29917fcc632d4dc6ab3fcb32bd777646/f731b16c6415458fb1f8fdd205b31942.jpeg) |
| nissan        | patrol           | Nissan Patrol (Y60) 5door 1987             | CC-BY   | 1,187,593 |   100 | yes      | verified in GLB (interior)                 | [thumb](https://media.sketchfab.com/models/4ef6c9e18aae4278badedeeb7a710d95/thumbnails/7b4e89eb4ece4eb3ad6cd9d2a693cb0f/74d9b8e081e848e1b4f7041d638bc97e.jpeg) |
| toyota        | land-cruiser-300 | Toyota Land Cruiser 300                    | CC-BY   |   689,713 |   100 | yes      | verified in GLB (mesh.025_lc300ken_inter…) | [thumb](https://media.sketchfab.com/models/30b7566b8752430a97c770df0744f82c/thumbnails/dc54eeb69ab84c6ca997158df0075ff5/be55c10e61fc42289540b5aa46d1280a.jpeg) |

10 of 10 brands have a selected model.

## Brands with nothing selected

Every brand searched produced a selected model.

## How to reproduce

```bash
# per brand: search (anonymous) and score
node --experimental-strip-types scripts/3d/search-models.ts --brand bmw --model m3
node --experimental-strip-types scripts/3d/compare-models.ts --in data/3d-candidates/bmw-m3/all-candidates.json

# verify the interior of a chosen model for real (needs SKETCHFAB_TOKEN, never in a file)
node --experimental-strip-types scripts/3d/search-models.ts \
  --verify-uids <uid> --in data/3d-candidates/bmw-m3/all-candidates.json

# choose, write selected.json for every brand, and rewrite this report
node --experimental-strip-types scripts/3d/select-best.ts
node --experimental-strip-types scripts/3d/licenses-check.ts
```

## What this does not do

- It does not download, convert or ship any model. A selected model is a decision, not an asset in
  the repository.
- The four studio vehicles already in `apps/web/public/models/` (`coupe`, `suv`,
  `test_sport_001`, `test_suv_001`) are untouched. Replacing them would move the LOD budgets and
  `asset_manifest.json`, which is separate work.
- `interior` rests on evidence the platforms expose. Where a model was downloaded, the evidence is
  the node and material names inside the GLB; where it was not, the column says "metadata only".
