# Rejected on mesh integrity

10 of the 111 accepted models failed the automated geometry check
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
- **block-out hull** — a connected component whose faces are all axis-aligned
  (a box, not curved bodywork), that encloses more than 8% of the car and carries
  fewer than 500 triangles. This is a crude block-out shape welded into the scene:
  it has a normal width/length ratio and no spikes, so the first four checks let it
  through, and it renders as slabs standing on the roof and hood

| model                              | width/length | height/length | spike edges | reason                                                                                                                                               |
| ---------------------------------- | ------------ | ------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `audi-a3--new`                     | 0.73         | 0.68          | 0.000       | shattered mesh on all three LODs — confirmed by render                                                                                               |
| `audi-a4--new`                     | 0.95         | 0.80          | 0.000       | three A4 bodies side by side in one file — confirmed by render                                                                                       |
| `renault-duster--single`           | 0.74         | 0.59          | 0.000       | exploded mesh, the render is empty — confirmed by render                                                                                             |
| `lamborghini-diablo--single`       | 0.75         | 0.22          | 0.001       | extra body standing beside the car (3.36 m wide against ~2.0 m)                                                                                      |
| `seat-leon--single-a`              | 0.65         | 0.35          | 0.001       | extra geometry outside the body (2.90 m wide)                                                                                                        |
| `audi-a4--old`                     | 0.63         | 0.32          | 0.000       | extra geometry outside the body (2.81 m wide)                                                                                                        |
| `lamborghini-gallardo--old`        | 0.49         | 0.27          | 0.018       | spike edges: 1.8% of edges are longer than a quarter of the diagonal                                                                                 |
| `wuling-hongguang-mini-ev--single` | 0.61         | 0.53          | 0.013       | spike edges plus an inflated bounding box                                                                                                            |
| `hyundai-accent--single`           | 0.46         | 0.32          | 0.001       | block-out hull: a 12-triangle box enclosing 37% of the car volume, plus a second at 18% — renders as slabs on the roof and hood, confirmed by render |
| `kia-rio--old-a`                   | 0.46         | 0.34          | 0.005       | block-out hull: two 12-triangle boxes at 25% and 14% of the car volume — same slabs over the roof and hood, confirmed by render                      |

Run on the low LOD of all 111 with the first four checks: 103 pass, 8 fail. The
block-out hull check was added after `hyundai-accent--single` and `kia-rio--old-a`
both passed the first four and then rendered as slabs; re-run on the 102 that
remained, it failed exactly one of them (`kia-rio--old-a`) and nothing else.

Final state: 101 models accepted. Low, medium and high LOD of all 101 pass every
check, so no model is good at one LOD and broken at another.
