# Order 084 — the texture threshold, and what the catalogue holds after it

**Seventeen models are refused for their texture, three for their render, and the catalogue holds
81 of the 101 it started with.** This note records the arithmetic and the reason, because the two
numbers were once added twice and the total was reported as 28 refused and 73 held.

## The arithmetic

The seventeen are one list, not two. Inside it, the measured texture share splits:

| Texture share on the model | Rows | Why they are refused                                          |
| -------------------------- | ---- | ------------------------------------------------------------- |
| `≤ 0.10`                   | 9    | a flat body: the surface carries no material variation at all |
| `0.14 – 0.24`              | 8    | a surface that reads as painted plastic, not as paint         |

`9 + 8 = 17`, and all seventeen are refused under decision 3. The eight are a subset of the
seventeen, not a second group: adding them again gives 25, which is how the total was first
reported as 28 refused and the catalogue as 73.

Three models are refused for the render itself, and none of them appears in the seventeen:

- `kia-picanto--new`
- `kia-sorento--new`
- `byd-dolphin--single`

So: **17 + 3 = 20 refused**, and **101 − 20 = 81 in the catalogue.**

| Measure          | Value |
| ---------------- | ----- |
| Started with     | 101   |
| Refused, texture | 17    |
| Refused, render  | 3     |
| Refused, total   | 20    |
| In the catalogue | 81    |

## Why 0.14 – 0.24 is refused, and why that is realism rather than taste

A share between 0.14 and 0.24 is not a stylistic preference. At that level the model's maps cover
too little of the surface it presents: the body reads as a single colour with a highlight, and the
details that make a car recognisable at the distance a catalogue card shows it — panel edges, lamp
housings, grille texture, tyre sidewall — are carried by geometry the file does not have or by
texture that is not mapped onto it.

The threshold is a floor for what a render has to show, not a ranking of models. A row below it is
not a worse car than a row above it; it is a row whose file cannot show the car at the size the
catalogue shows cars. The two bands differ only in how far below the floor they sit: `≤ 0.10` is a
flat body, and `0.14 – 0.24` is a surface that reads as painted plastic.

## What this does not decide

- The per-row shares come from the catalogue owner's inspection run over the 101 renders. They are
  not re-measured in this repository, and this note does not restate them row by row.
- The 81 that remain are the catalogue as it stands, not a claim that the other 20 are unavailable
  to the studio: an exterior-tier model, a flat body, is still a model.
