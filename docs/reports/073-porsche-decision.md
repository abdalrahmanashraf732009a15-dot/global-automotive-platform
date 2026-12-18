# Order 073 — Porsche: the marque is allowed, the race car is not

**Porsche is a brand the catalogue may carry. `992 GT3 R` is a model it may not, because it is a
race build and not a showroom car.** The decision is made at the model, not at the marque, and it
does not touch the brand block-list.

## The rule as it stands (orders 080 and 083, 18 Dec 2026)

One Porsche model is refused by name: **`992 GT3 R`**. Every other Porsche passes if it meets the
four conditions the gate already asks of any model. A marque is never the reason.

| Condition     | Question the gate asks                                             | Where                    |
| ------------- | ------------------------------------------------------------------ | ------------------------ |
| **stock**     | is it a showroom car, not a race build, a toy or a modified car?   | `stockVerdict()`         |
| **realistic** | does it look like the car, at the geometry and texture we ship?    | `realismVerdict()`       |
| **interior**  | does the file carry an interior mesh?                              | `inspection.hasInterior` |
| **free**      | is the licence one the 3D policy allows, with a URL on the record? | `licenceVerdict()`       |

`992 GT3 R` fails the first one: a homologation racer with a livery and a cage is not a showroom
car. That is the whole refusal — the badge is not the reason, and no other Porsche inherits it.

## What that means in the code

| Where                                        | What it does                                                                                                                                                                                              |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/models/brand.mjs`                   | `BLOCKED_BRANDS` stays **empty**. No brand is blocked, Porsche included. The list remains as the mechanism a future order would use.                                                                      |
| `scripts/models/gate.mjs` — `stockVerdict()` | decides whether a candidate is a stock car. A race build is refused here, by name and by the tags a race model carries.                                                                                   |
| `scripts/models/gate.test.mjs`               | pins the three cases: `2020 Porsche 718 Cayman GT4` is a factory road car and passes; `2024 Porsche 992 GT3 R` is a race car and is refused; `Porsche 718 GT4 RS Clubsport` is a race car and is refused. |

So the answer to "may the catalogue show a Porsche?" is yes, and the answer to "may it show this
Porsche?" is the four conditions above. A GT3 R fails stock, and it is refused on the same rule that
refuses any other race car — not on the badge. A 718 Cayman GT4, a Cayenne, a Panamera, a 918
Spyder, a Carrera GT: each passes or fails on those four, and on nothing else.

## Why the decision is worth recording

Blocking a marque is a licensing question; refusing a race build is a catalogue question. Order 056
blocked one marque on a licence argument, and decision 064 lifted it in favour of a credit rule.
Order 073 applies the same shape to Porsche: nothing about the marque is refused, and the model gate
does the work. A brand block would have been the cheap answer and the wrong one — it would have
removed every 911 from a catalogue whose visitors read them as road cars.

## What this does not change

- The credit rule (decision 064) still applies to every marque, Porsche included: the marque, the
  model name and the author are published beside the model in the viewer.
- A model of a real marque still carries the trademark question a licence does not settle; the score
  rewards a generic body and the report says so (`scripts/models/brand.mjs` header).
- `data/models/rejections.json` keeps the rejections recorded before 064 with their reason and their
  date. They are history, not a claim about the rule now.
