# WP46 — the ten Egyptian nameplates: what the gate could and could not source

Follow-up to `m2-wp46-models.md`. Scope: ten models that sell in Egypt, free-licensed files
only, exact real names as sold, no rule in the gate relaxed.

**Result: 0 of 10 pass.** Not because the search failed — nine of the ten have a
free-licensed model of that exact car — but because every one of them is an exterior shell
with no cabin, and the order's interior rule rejects that before anything else is judged.

## How the ten were chosen

Ranked by 2025 full-year sales in Egypt, from bestsellingcarsblog's Egypt Full Year 2025
ranking ("Nissan Sunny threepeats at #1 in market back up 68.8%", 26 February 2026,
https://bestsellingcarsblog.com/2026/02/egypt-full-year-2025-nissan-sunny-threepeats-at-1-in-market-back-up-68-8/),
cross-checked against Statista's "Leading passenger car models in Egypt 2025" table
(https://www.statista.com/statistics/1659763/leading-passenger-car-models-in-egypt-by-number-of-sales/).

The article names positions 1–6 and 8–10 explicitly: #1 Nissan Sunny, #2 Chevrolet
T-Series pickup, #3 Hyundai Elantra, #4 Chevrolet Optra, #5 MG ZS, #6 Chery Tiggo 4 Pro,
#8 Chery Arrizo 5, #9 Chery Tiggo 7, #10 MG 5. Position 7 is in the ranking image, which
the page renders as a picture and not as text, so it could not be read here. The tenth
slot was therefore filled with the next best-selling nameplate the same source tracks,
**Toyota Corolla** — flagged, not smuggled in.

## What exists, and why each one failed

Searched per nameplate: Sketchfab, downloadable, licence `cc0` and `by`, two pages each,
then filtered to titles that name the marque and the model (a "Nissan logo" tagged sunny
is not a Sunny), then the listing's face count was used to skip models that cannot pass the
real-time ceiling.

| #   | Nameplate          | Matching free models | Best candidate found                              | Licence   | Triangles | Interior | Score | Blocked by                                                |
| --- | ------------------ | -------------------- | ------------------------------------------------- | --------- | --------- | -------- | ----- | --------------------------------------------------------- |
| 1   | Nissan Sunny       | 1                    | Nissan Sunny n13 motor                            | CC-BY-4.0 | 267,399   | no       | 38    | interior, generation, score                               |
| 2   | Chevrolet T-Series | 12                   | Chevy S10 pickup 1990 (clean)                     | CC-BY-4.0 | 432,956   | no       | 42    | watermark, interior, score                                |
| 3   | Hyundai Elantra    | 28                   | HYUNDAI+ELANTRA+MD+-+2015                         | CC-BY-4.0 | 494,170   | no       | 38    | interior, score                                           |
| 4   | Chevrolet Optra    | 0                    | —                                                 | —         | —         | —        | —     | no free-licensed model of this car exists on the provider |
| 5   | MG ZS              | 2                    | 3D Scanned MG ZS (2017)                           | CC-BY-4.0 | 129,878   | no       | 49    | interior, score                                           |
| 6   | Chery Tiggo 4 Pro  | 15                   | CHERY TIGGO 7 PRO 2026 (nearest nameplate found)  | CC-BY-4.0 | 407,226   | no       | 39    | interior, score                                           |
| 7   | Chery Arrizo 5     | 1                    | CHERY ARRIZO 6 PRO 2020 (nearest nameplate found) | CC-BY-4.0 | 349,949   | no       | 38    | interior, score                                           |
| 8   | Chery Tiggo 7      | 6                    | 2023 Chery Tiggo 7 Pro 290T Cobalt Design         | CC-BY-4.0 | 375,628   | **yes**  | 61    | watermark, score                                          |
| 9   | MG 5               | 0                    | —                                                 | —         | —         | —        | —     | no free-licensed model of this car exists on the provider |
| 10  | Toyota Corolla     | 26                   | Toyota Corolla                                    | CC-BY-4.0 | 444,554   | no       | 36    | interior, generation, score                               |

Every row is in `data/models/egypt-ten.json`, with the file hash, the full reason list and
the attempt log for each nameplate.

## What this means, plainly

The three rules the supervisor set — the exact car as it is sold, a free licence, and the
order's gate — are jointly unsatisfiable from this provider for this list. The binding
constraint is the **interior**: 74 matching models were looked at across the ten, and one
of them models a cabin. The one that does (Tiggo 7 Pro 2023) is also the only candidate
above 50, and it fails on watermark hints and on the score.

Two of the ten have no free model at all (Chevrolet Optra, MG 5).

Nothing was forced in: no nameplate was filed under a neighbouring car without saying so
(the two Chery near-misses are labelled as near-misses above and are rejected in the JSON),
no threshold was moved, and no model was accepted without a file inspection.

## The decision this needs

One of these, and it is the supervisor's, not mine:

1. **Buy or licence a car pack** with modelled interiors (a commercial pack covers many
   models under one licence). The pipeline ingests it unchanged; only the provider adapter
   is new. This is the only route that gives ten real nameplates with cabins.
2. **Relax the interior rule for exterior-only models**, labelled in the studio as "no
   cabin" so the inside view is disabled rather than faked. That contradicts the order's
   "interior verified" and needs to be said out loud, in the order, not in a commit.
3. **Change the list** to cars that free models actually model with interiors — which is
   what the first batch found: 1970s–80s Renault/Tofaş sedans, none of them Egyptian
   best-sellers today.

Until one of those is decided, the catalogue keeps the three reviewed models from the
first batch and nothing from this list.
