# WP60 - the model gate after the owner's review (17 Dec 2026)

Order 060 Part G asks for up to 500 licensed 3D models. The owner looked at the first
four renders on 17 Dec 2026 and rejected all four, and in doing so set the acceptance
bar himself. This file writes that bar down so a later batch cannot drift back to
"CC0 is enough", and records what the bar actually leaves on Sketchfab and PolyPizza.

## The rule: four criteria, all of them together

A model may be attached to a car only if all four hold. They are the owner's words,
relayed by the main agent on 17 Dec 2026.

1. **Stock.** No race livery, no body kit, no aftermarket wheels, no sponsor marks, no
   "tuned" variant. The point of the studio is that the owner modifies the car himself,
   so a pre-modified model is useless to him.
2. **Realistic.** It has to look like the real car, not a hobby or 3D-print mesh. A model
   that reads as a 1:24 kit is rejected whatever its licence and triangle count.
3. **Interior present.** Seats, dashboard, steering wheel. Modifications come later and
   need interior geometry to work on.
4. **Free, and usable commercially.** No paid assets. Attribution is fine and is kept.
   Nothing that forbids commercial use: no CC BY-NC. CC BY-SA is acceptable if nothing
   better exists, with attribution.

Criteria 1 and 2 are judged by eye from a render of the downloaded file, never from the
provider's listing. Criterion 3 is machine-checked first (`hasInterior` in
`scripts/models/glb.mjs`, from interior mesh names) and confirmed by eye where the render
allows it. Criterion 4 is machine-checked (`licence.mjs`).

## What this does to the catalogue as it stands

The three models accepted on this branch, and the one waiting for review, all fail
criterion 2. They are 1:24 hobby and 3D-print meshes: thick panel gaps, flat paint,
simplified surfaces. The Porsche 992 GT3 R also fails criterion 1 outright, being a
race car with a sponsor livery.

| Model | Licence | Why it fails the new bar |
|---|---|---|
| Renault 12 Toros Sedan (1989) 1:24 | CC0-1.0 | realism: 1:24 print mesh |
| Tofas Sahin (Fiat 131) 1:24 | CC0-1.0 | realism: 1:24 print mesh |
| Renault 5 (1972) 1:24 | CC0-1.0 | realism: 1:24 print mesh |
| 2024 Porsche 992 GT3 R | CC-BY-4.0 | stock: race car, sponsor livery; and not visually reviewed |

Under the owner's rule the honest count on this branch is **0 accepted models**. The
catalogue rows are left exactly as they are for now: this file changes the rule and the
record, not the data. Marking them rejected is a separate change.

## The search under the new bar

Method: Sketchfab Data API, `downloadable=true` (that is the free subset), licence
filtered to `cc0`, `by`, `by-sa` only - never `by-nc`, `by-nd` - sorted by likes.

Queries, each run against all three licences, 24 results per call: `car`, `sedan`, `suv`,
`hatchback`, `pickup truck`, `classic car`, `car interior`, `realistic car`, `coupe`,
`van`. That is 30 searches.

| Stage | Count |
|---|---|
| Unique downloadable results across the 30 searches | 392 |
| Whose name or tags read as a car (after dropping fantasy, cartoon, low-poly and scenery) | 158 |
| Of those, with 60 or more likes | 111 |
| Downloaded and inspected with `scripts/models/glb.mjs` | 24 (2 more hit the download endpoint's 429 and were not retried) |
| Rendered and judged by eye (three-quarter front, neutral background) | 20 |
| **Pass all four criteria** | **9** |
| Of those, inside the existing 250k real-time triangle ceiling | 2 |
| Of those, inside the 500k hard ceiling | 3 |

| Model (as listed) | Licence | Triangles | Realistic | Stock | Interior | Verdict |
|---|---|---|---|---|---|---|
| FREE 1975 Porsche 911 (930) Turbo | CC Attribution | 241,260 | pass | pass | yes - mirror, visor, seat and air freshener visible; dash reads black because the cabin surfaces are single-sided | PASS |
| (FREE) 1972 Datsun 240k GT | CC Attribution-ShareAlike | 1,949,144 | pass | pass | yes - dash gauges, centre console, door cards | PASS |
| BMW M4 f82 | CC Attribution | 506,866 | pass | pass | yes - red leather, steering wheel, dash, shifter | PASS |
| Toyota AE86 Sprinter Trueno Zenki | CC Attribution | 706,212 | pass | check - dark bonnet, may be a carbon panel | yes - dash, cluster, wheel, console, seats | PASS (stock caveat) |
| 2022 Toyota Hilux | CC Attribution | 982,533 | pass | pass | yes - seats, headrests, dash | PASS |
| [FREE] BMW M3 E30 | CC Attribution | 117,261 | pass | pass | partial - red door cards visible, dash unlit | PASS |
| (FREE) Porsche 911 Carrera 4S | CC Attribution-ShareAlike | 652,660 | pass | pass | partial - vents, mirror, seat backs | PASS |
| Honda s800 | CC Attribution | 184,570 | pass | pass | yes - dash, HONDA radio, gear lever, handbrake (open top) | PASS |
| Toyota Corolla Levin AE92 GT APEX Kouki | CC Attribution | 253,556 | pass | pass | named parts only - steer_*, FrontSeat* | PASS |
| Volvo S90 Recharge (Free) | CC Attribution | 3,273,670 | marginal - dull plastic | marginal | named parts only - seats | FAIL (realism) |

Rejected on realism, seen in the render: Audi R8 (wrong proportions, cheap surfacing),
Honda NSX 1990 (flat plastic, bad wheels), 1989 Chevrolet Suburban (semi-transparent,
low detail), Beetle/Fusca (toy), Jaguar XJ 2000 (flat), Fiat Punto GT (washed out), Honda
E (texture blotches across the body). Rejected on stock: Ford Mustang Shelby GT500
(reads as a widebody), and by name before download: Porsche 911 RWB, BMW E34 "stance
style", Lamborghini Huracan Twin Turbo, Brabus 800, Ford GT LM Spec II, Vintage Racing
Car, Hot Rod Pickup, Zombie Pickup. Nissan Skyline C110 rendered empty and was not judged.

**PolyPizza** does not change the answer. Its search page for `car` returns "138 results
for low poly Car", and the paid results at the top are Unity asset packs (Synty and
similar, $24-$74). Low-poly is its catalogue's premise, so it fails criterion 2 at the
source; the free tier cannot supply a photoreal car with an interior.

## The tension this exposes

The realism bar and the real-time triangle budget pull against each other. The nine that
pass are mostly heavy: five of them are between 650k and 3.3M triangles, which is a
download in the tens of megabytes and far past what a browser route should ship. Only the
BMW M3 E30 (117k) and the Honda s800 (185k) sit inside the 250k ceiling, and the Corolla
Levin AE92 (254k) is just over it.

So the honest headline is: free photoreal stock cars with interiors do exist on Sketchfab
- nine of them, all CC BY or CC BY-SA, attribution kept - but they are the exception, and
most of them do not fit the studio's real-time budget as delivered. Serving them needs a
decimated or LOD version, which is a decision about the budget, not about the licence.

## What was not judged

134 of the 158 car-like results were not downloaded or rendered, so they are unjudged,
not rejected. The nine above are what passed in the sample that was actually looked at;
the pool may hold a few more, and it is unlikely to hold many, because likes concentrate
on the models already inspected.

## Reproducing it

The search parameters, the inspection (`inspectGlb`) and the render harness are all in
the repo; the review is keyed by the file's sha256 in `data/models/reviews.json`, so a
re-download cannot inherit an old approval.
