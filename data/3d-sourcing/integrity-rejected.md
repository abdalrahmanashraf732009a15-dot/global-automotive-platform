# Rejected on mesh integrity

8 of the 111 accepted models failed the automated geometry check
(`tools/integrity.mjs`, full numbers in `integrity.json`). Every one of them was
also looked at: the first three are visibly broken, the other five render clean
from the hero angle but carry geometry outside the car body, which shows as a
floating shell or z-fighting as soon as the model is orbited.

The check reads each GLB after meshopt decoding and measures:

- **width/length** — a car is ~0.40-0.45 of its length wide; anything over 0.62
  means a second body, an exploded mesh or stray geometry
- **spike edges** — edges longer than a quarter of the model's diagonal
- **degenerate triangles** — zero-area faces
- **stray fragments** — triangles whose centroid sits far outside the body

| model | width/length | height/length | spike edges | reason |
|---|---|---|---|---|
| `audi-a3--new` | 0.73 | 0.68 | 0.000 | shattered mesh on all three LODs — confirmed by render |
| `audi-a4--new` | 0.95 | 0.80 | 0.000 | three A4 bodies side by side in one file — confirmed by render |
| `renault-duster--single` | 0.74 | 0.59 | 0.000 | exploded mesh, the render is empty — confirmed by render |
| `lamborghini-diablo--single` | 0.75 | 0.22 | 0.001 | extra body standing beside the car (3.36 m wide against ~2.0 m) |
| `seat-leon--single-a` | 0.65 | 0.35 | 0.001 | extra geometry outside the body (2.90 m wide) |
| `audi-a4--old` | 0.63 | 0.32 | 0.000 | extra geometry outside the body (2.81 m wide) |
| `lamborghini-gallardo--old` | 0.49 | 0.27 | 0.018 | spike edges: 1.8% of edges are longer than a quarter of the diagonal |
| `wuling-hongguang-mini-ev--single` | 0.61 | 0.53 | 0.013 | spike edges plus an inflated bounding box |

Run on the low LOD of all 111: 103 pass, 8 fail. The same check was then run on
the medium and high LOD of the 103 that remained: 103 pass, 0 fail, so no model
is good at low and broken at high.
