# M1 WP7 — 3D Selection Report (v2)

Status: written by `scripts/3d/select-best.ts` from the candidate files in `data/3d-candidates/`.
No merge, no `main`, no tag. Nothing here downloads, converts or ships a model; it records which
free model would be used for each brand and why.

## Selection Criteria

| Criterion          |  Weight | How it is measured                                                                                                                              |
| ------------------ | ------: | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Interior           |      25 | an interior a visitor can look at: only when the downloaded GLB itself carries interior node or material names; a metadata claim scores nothing |
| Realism (polygons) |      20 | over 100k full, over 50k 70%, over 20k 40%                                                                                                      |
| Licence            |      15 | CC0 full, CC-BY 80% (attribution required), commercial full; NC, ND, SA, unknown and view-only are rejected                                     |
| Free               |      10 | zero price; a price above zero rejects the candidate                                                                                            |
| Materials          |       5 | the model carries materials                                                                                                                     |
| Render quality     |      10 | a studio render full, a clean render half, a watermark or a damaged mesh rejects                                                                |
| Generation match   |      15 | a stated model year: 5 years or newer full, 5-10 years half, older than 10 years rejects, a year that only appears in a tag scores nothing      |
| **Total**          | **100** | the minimum is **70/100** (order 011 §1)                                                                                                        |

## Results

### Accepted (9 models)

| Brand     | Model                               |    Year | Score | Interior              | Licence | Thumbnail                                                                                                                                                      |
| --------- | ----------------------------------- | ------: | ----: | --------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| audi      | Audi A6 2019                        |    2019 |    80 | yes (verified in GLB) | CC-BY   | [thumb](https://media.sketchfab.com/models/45903ad838ec4566be29320df1516ef3/thumbnails/a28ea150ec884b1a9664c490ab9212dc/930b7b26679d4a2da338b7148346ef2c.jpeg) |
| bmw       | BMW 3-series Sedan With HQ Interior | unknown |    72 | yes (verified in GLB) | CC-BY   | [thumb](https://media.sketchfab.com/models/d66ebd8f1a3e4b4f93ce7d6c210c8125/thumbnails/393aa2bb7c7040ad834418ee66884c34/69e19c54d01b4de7a4aaf56c558869d9.jpeg) |
| chevrolet | tahoe, chevrolet                    | unknown |    72 | yes (verified in GLB) | CC-BY   | [thumb](https://media.sketchfab.com/models/1dd78851ba384230a8d21385be473f3b/thumbnails/c4541195ccbb47a6af15d6def8b6ff5b/586f2f7f01dc4f5c87fa51a606187010.jpeg) |
| honda     | 2023 Honda civic type r             |    2023 |    87 | yes (verified in GLB) | CC-BY   | [thumb](https://media.sketchfab.com/models/84a92c8e57344dfc8ac175438267f51c/thumbnails/82290e09215343e6a39dd342b32887dc/f09995f275704ce69e6ffcf84c903a64.jpeg) |
| hyundai   | 2025 Hyundai Tucson Plug- In Hybrid |    2025 |    87 | yes (verified in GLB) | CC-BY   | [thumb](https://media.sketchfab.com/models/d475600c7ede4ff1ad2c2e7315c869b8/thumbnails/01351b0d74c84a928b275574ae9bbfc3/031164eea5c24cd88ec2d5abb0bc07bd.jpeg) |
| kia       | Kia Sportage HQ Interior            | unknown |    72 | yes (verified in GLB) | CC-BY   | [thumb](https://media.sketchfab.com/thumbnails/4c57687b657445e1b46c83b35e494ad4/1024.jpg)                                                                      |
| lexus     | 2023 Lexus RX500h F Sport           |    2023 |    87 | yes (verified in GLB) | CC-BY   | [thumb](https://media.sketchfab.com/models/8a3267c9972e4b638a3d5cc7e049211b/thumbnails/b660bd8e12344e658916f57244fe3714/72a29ba9043d4cd4aaa912aa8d2dc6c7.jpeg) |
| nissan    | Nissan Patrol 2021                  |    2021 |    87 | yes (verified in GLB) | CC-BY   | [thumb](https://media.sketchfab.com/thumbnails/4c57687b657445e1b46c83b35e494ad4/1024.jpg)                                                                      |
| toyota    | 2022_ Toyota_ Land_ Cruiser_300_VX  |    2022 |    97 | yes (verified in GLB) | CC-BY   | [thumb](https://media.sketchfab.com/thumbnails/4c57687b657445e1b46c83b35e494ad4/1024.jpg)                                                                      |

### Rejected (25 recorded, with reasons)

| Brand     | Model                                  | Reason                                                            | Thumbnail                                                                                                                                                      |
| --------- | -------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| audi      | Dodge Ram 1500                         | not a audi: the title and tags never name it                      | [thumb](https://media.sketchfab.com/models/5b3898052ca64641ab1857a638551039/thumbnails/6338137cc717430bb591c3a1ffa739cc/99e476ffc3614a30b30ec4862512ddc4.jpeg) |
| audi      | 2011 Audi A6                           | 15 years old, past the 10-year limit: not a current generation    | [thumb](https://media.sketchfab.com/models/83be21e3c816418bb4f21be68f61c70c/thumbnails/8732501f02aa4b538ba185e68f5b266a/c119d137d0c2429b965e501364062f87.jpeg) |
| audi      | Audi A6 C6 2004-2012                   | 22 years old, past the 10-year limit: not a current generation    | [thumb](https://media.sketchfab.com/models/5203b45dbdb642d7a7e8e184cda5cb43/thumbnails/ad85e3a06b7a49b2a01ae361e3fc7703/03b494b0fb8e49448e1c116fe9bec5bd.jpeg) |
| bmw       | [FREE] BMW M3 E30                      | not a 3-series: the title and tags never name it                  | [thumb](https://media.sketchfab.com/models/ac3c7013434e403e8faff87948caf422/thumbnails/6b70554c8b284da0b8a10fd36f810c75/65175527384045c09edaa186086bba2f.jpeg) |
| bmw       | Low Poly Car - BMW E30 1985 White      | not a 3-series: the title and tags never name it                  | [thumb](https://media.sketchfab.com/models/9dea494b447e442fafbddfc7eccbf158/thumbnails/413f1d1bc7d9401da961f8a1c6e3a388/e5e678a84fec4a8ab8e2a6094394b31e.jpeg) |
| bmw       | BMW 3 Series touring (E46) 2001        | 25 years old, past the 10-year limit: not a current generation    | [thumb](https://media.sketchfab.com/models/478330312c3d46fd94999c3133ce0366/thumbnails/cb05c18aa66b415e8265eb24702e6870/dc92be38ac7e46ed8972e9da17e89f61.jpeg) |
| chevrolet | Chevrolet in the snow                  | mesh defects: the metadata shows the car snow-covered or damaged  | [thumb](https://media.sketchfab.com/models/61befedd07774fb8ada78f6da3733149/thumbnails/69163f443ba144e8a2650c1bc3dc1ed8/af6affb5a8d24665a0c573f4ad654bc7.jpeg) |
| chevrolet | 2021 Chevrolet Tahoe RST-Police        | mesh defects: 32/33 primitives without UVs                        | [thumb](https://media.sketchfab.com/models/c18bbb58fafa41f18b168f3a2d980850/thumbnails/15d81a0c03cd408ea5e37b970a13a4f6/1642b93fd84a47508690b6b424cfc47a.jpeg) |
| chevrolet | Chevrolet Tahoe 2007                   | 19 years old, past the 10-year limit: not a current generation    | [thumb](https://media.sketchfab.com/models/a11d407e141b4a88b2a424060075e357/thumbnails/570fee23ce464b328ba02f79f107c31e/8759dd58a5304a1499c14adef21f15cb.jpeg) |
| honda     | Honda Civic (Free Raw Scan)            | mesh defects: the metadata shows the car rusty-covered or damaged | [thumb](https://media.sketchfab.com/models/f6cc79cd02a34b659c640e96a42f4fe8/thumbnails/0e151bfd6ecd4156b21612463309405c/e8bcea192ef24348a92a5704e1ced7b5.jpeg) |
| honda     | 1991 Honda Civic EG6                   | 35 years old, past the 10-year limit: not a current generation    | [thumb](https://media.sketchfab.com/models/f81da34570b145deb463fa091604d251/thumbnails/0a25308307e3455db1494de90859955b/abc58f29890e4023a46e41f2b85de639.jpeg) |
| honda     | 1993 Honda Civic EJ1 VIS Racing Bomber | 33 years old, past the 10-year limit: not a current generation    | [thumb](https://media.sketchfab.com/models/07444f75a4de4e50a5d66439c0045681/thumbnails/805e671df47344239cd93dc17bbeb9b1/ef67f282dc0446e6bd3610a99b76e392.jpeg) |
| hyundai   | 2015 Hyundai Tucson                    | 11 years old, past the 10-year limit: not a current generation    | [thumb](https://media.sketchfab.com/models/7674a3bd168a451daf73fc0a33d39589/thumbnails/d8c6c1486be846d8a734c82946cf0768/9784c4783d0e49fdab32180ef548ce5e.jpeg) |
| hyundai   | Kia Sportage                           | not a hyundai: the title and tags never name it                   | [thumb](https://media.sketchfab.com/models/98a84407998a4bc6b4dee912b289f15b/thumbnails/ef2f95210e7b4610b6396c27c18750f5/fced7dce46784601a0beda0174eac9ef.jpeg) |
| hyundai   | Hyundai ix35 Tucson 2011               | 15 years old, past the 10-year limit: not a current generation    | [thumb](https://media.sketchfab.com/models/72b04d8695464c159564bf11d152a38a/thumbnails/3ce2d47a5c7d4b699e4814ecb8960170/62d3f6e0f00447d5a3492b01007e7282.jpeg) |
| kia       | Kia Sportage (SL 2011-2014)            | 15 years old, past the 10-year limit: not a current generation    | [thumb](https://media.sketchfab.com/models/f15205a444fb42f7a2ebf6765a36026a/thumbnails/41aa0bfc3522445b8995d11339e5f70a/1024x576.jpeg)                         |
| kia       | Hyundai ix35 (Tucson)                  | not a kia: the title and tags never name it                       | [thumb](https://media.sketchfab.com/models/e239ad27c5854f4189fe467ffb1ec303/thumbnails/513a0c1ad93741b68dace3c077d5b146/b0b14a29d1994c35bb7db655572c5dfc.jpeg) |
| kia       | Kia Optima (K5)                        | not a sportage: the title and tags never name it                  | [thumb](https://media.sketchfab.com/models/a50e6423aa49488bb1e6936979884748/thumbnails/9bf4dc784c9c4a0e9bc051b31e5fad30/2d7304dd30ce4c12ae60df12a0bf80ef.jpeg) |
| lexus     | NFS Prostreet Java Cars Set 2          | not a lexus: the title and tags never name it                     | [thumb](https://media.sketchfab.com/models/22988559e1f94b08a5a71fe1edb5623d/thumbnails/18656403825f4de594986d51f1001163/a3ced93eaa8c4d89a7f3ed3c9e99301b.jpeg) |
| lexus     | 2010 Lexus RX                          | 16 years old, past the 10-year limit: not a current generation    | [thumb](https://media.sketchfab.com/models/5adac240037e4daabfe4145fc034d727/thumbnails/f8b9c2cf6ba94e3d97708c2d74252f3f/032bdf11bac94895ada7deb98423fd96.jpeg) |
| lexus     | Lexus RX 350 MK2 2003-2008             | 23 years old, past the 10-year limit: not a current generation    | [thumb](https://media.sketchfab.com/models/3c232be56b1b44e2aa6000a0f626680c/thumbnails/a3f7f45fd9c04a6d858dcf235e998dcd/ce38108d9ee2437ea82e8a7d79191172.jpeg) |
| nissan    | Nissan Super Safari SDC PERFORMANCE™️  | mesh defects: the metadata shows the car snow-covered or damaged  | [thumb](https://media.sketchfab.com/models/ee30651d805d4327adef9692de98472e/thumbnails/b419a2f4c4b348159e41253cc4d72eb5/53f7aed4b635436ba15478341e388968.jpeg) |
| nissan    | Nissan Patrol (Y60) 5door 1987         | 39 years old, past the 10-year limit: not a current generation    | [thumb](https://media.sketchfab.com/models/4ef6c9e18aae4278badedeeb7a710d95/thumbnails/7b4e89eb4ece4eb3ad6cd9d2a693cb0f/74d9b8e081e848e1b4f7041d638bc97e.jpeg) |
| nissan    | Nissan Patrol (Mk3) 1989               | 37 years old, past the 10-year limit: not a current generation    | [thumb](https://media.sketchfab.com/models/290e9e8d7d154fedaa60dabf4fbb66ab/thumbnails/e494f8b9e64c4ae5a7f828b5129fe481/041c0d8eb1d641e0ad2e93206ddd70b8.jpeg) |
| toyota    | TOYOTA                                 | not a land-cruiser-300: the title and tags never name it          | [thumb](https://media.sketchfab.com/models/b9896db53df445d8a497d1fd296694f3/thumbnails/8b850893453b4e04bc176d79deee5d93/3cc969a0287144b6afae1c29135de4ac.jpeg) |

Every candidate, accepted or rejected, carries its score and its `rejectionReason` in
`data/3d-candidates/<brand>-<model>/all-candidates.json`.

## Gap Analysis

- Target: **9 models from the 9 brands in the database** (BMW, Audi, Toyota, Honda, Nissan, Hyundai, Kia, Chevrolet, Lexus). Mercedes-Benz is excluded: its 3D rights were refused.
- Accepted: **9**
- Brands with nothing selected: **0**

Every brand searched produced a selection.

Where the free ecosystem does not have a model that clears the licence, quality and generation
gates, the gap is recorded here rather than filled with something weaker. Filling it needs either a
paid commercial model (budget, M2) or a brand licence (the outreach in WP10), and both are M2 debt.
The M2 expansion brands are Mazda, Subaru and Volvo.

## What was searched

- **Sketchfab** (`api.sketchfab.com/v3/search`): one search per allowed licence (`cc0`, `by`,
  `by-sa`), downloadable only, then `/v3/models/<uid>` for the licence text, materials, textures
  and price. Anonymous; no token needed.
- **Poly Pizza**: needs `POLY_PIZZA_API_KEY` and answers 401 without one. No key is available, so
  the source returns nothing and says so in every `all-candidates.json`.
- **TurboSquid** and **CGTrader**: searched for registration only. Their APIs need a partner key and
  OAuth credentials, and the order keeps selection on the free sources, so both return an empty list
  with a note. A paid candidate would be kept and recorded as `rejected - price: $X`.

## How the quality signals are detected

- `hasWatermark`: a known stock or preview source in the title, tags, description or author
  (HUMSTER3D, 3DSKY, 3DDD, Evermotion, CGTrader, TurboSquid, DesireFX, and similar).
- `hasMeshDefects`: a car shown snow-covered, damaged, rusted or wrecked in the metadata, or a
  structural defect in the downloaded GLB (a primitive without positions, normals, UVs or indices).
- `isStudioRender`: a metadata heuristic: materials present, four or more textures, no watermark,
  and the wording of a rendered asset (studio, showroom, render, cycles, corona, vray, pbr). No OCR
  and no pixel analysis, because both would mean a new dependency; the report says "clean, not
  studio" where the heuristic does not fire.
- `modelYear`: the newest year the title, tags or description mention.

## Reproduction

```bash
node --experimental-strip-types scripts/3d/search-models.ts --brand bmw --model 3-series --query "bmw 3 series 2023"
node --experimental-strip-types scripts/3d/compare-models.ts --in data/3d-candidates/bmw-3-series/all-candidates.json
# verify an interior and the mesh for real (needs SKETCHFAB_TOKEN, never in a file)
node --experimental-strip-types scripts/3d/search-models.ts --verify-uids <uid> --in data/3d-candidates/bmw-3-series/all-candidates.json
node --experimental-strip-types scripts/3d/select-best.ts
node --experimental-strip-types scripts/3d/licenses-check.ts
```

## What this does not do

- It does not download, convert or ship any model.
- The four studio vehicles in `apps/web/public/models/` (`coupe`, `suv`, `test_sport_001`,
  `test_suv_001`) are untouched. Replacing them would move the LOD budgets and
  `asset_manifest.json`, which is separate work.
