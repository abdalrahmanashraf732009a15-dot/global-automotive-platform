# Order 088 — the catalogue holds 81

**The arithmetic is settled: 101 models, 20 refused, 81 in the catalogue.** The figure of 73 came
from counting eight rows twice, and this note is the record of the correction so the number is not
reopened from a summary.

## Where 73 came from

The refusal list was reported as "17 flat rows" plus "8 low-texture rows" plus "3 render defects" —
17 + 8 + 3 = 28 refused, 101 − 28 = 73. The eight are a subset of the seventeen: the seventeen carry
a texture share, and eight of them sit between 0.14 and 0.24 while nine sit at or below 0.10.

## The arithmetic that holds

| Group                                | Rows | Refused under |
| ------------------------------------ | ---- | ------------- |
| Texture share `≤ 0.10`               | 9    | decision 3    |
| Texture share `0.14 – 0.24`          | 8    | decision 3    |
| The seventeen together               | 17   | decision 3    |
| Render defects, not in the seventeen | 3    | decision 3    |
| **Refused**                          | 20   |               |
| **In the catalogue** (101 − 20)      | 81   |               |

The three render defects are `kia-picanto--new`, `kia-sorento--new` and `byd-dolphin--single`. None
of them appears in the seventeen.

The eight rows the dispute turned on are the 0.14 – 0.24 band: `peugeot-5008--single`,
`renault-austral--single`, `toyota-corolla--single`, `mitsubishi-eclipse-cross--single`,
`ford-ranger--new`, `gmc-hummer-ev--single`, `citroen-c4--new`, `peugeot-206--single`. Refusing them
twice does not make the catalogue smaller; it makes the count wrong.

## What the catalogue is made of

Of the 81, ten are `studioTier: full` — the file carries an interior a camera can look into — and
the rest are `exterior`. The tier is read from the file's own node roles in the manifest, so a model
cannot claim an interior the geometry does not have, and the catalogue shows both kinds with the
tier marked rather than refusing the exterior ones.

The reason a 0.14 – 0.24 share is refused, and why that is realism rather than taste, is in
`084-texture-threshold.md`.

## What this note does not do

It does not restate the per-row texture shares, which come from the catalogue owner's inspection run
over the 101 renders. The list of seventeen is the owner's, and the three render defects were
confirmed absent from it.
