# Order 073 — Porsche: the marque is allowed, the race car is not

**Porsche is a brand the catalogue may carry. `992 GT3 R` is a model it may not, because it is a
race build and not a showroom car.** The decision is made at the model, not at the marque, and it
does not touch the brand block-list.

## What that means in the code

| Where                                        | What it does                                                                                                                                                                                              |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/models/brand.mjs`                   | `BLOCKED_BRANDS` stays **empty**. No brand is blocked, Porsche included. The list remains as the mechanism a future order would use.                                                                      |
| `scripts/models/gate.mjs` — `stockVerdict()` | decides whether a candidate is a stock car. A race build is refused here, by name and by the tags a race model carries.                                                                                   |
| `scripts/models/gate.test.mjs`               | pins the three cases: `2020 Porsche 718 Cayman GT4` is a factory road car and passes; `2024 Porsche 992 GT3 R` is a race car and is refused; `Porsche 718 GT4 RS Clubsport` is a race car and is refused. |

So the answer to "may the catalogue show a Porsche?" is yes, and the answer to "may it show this
Porsche?" is decided by what the model is: a GT3 R is a homologation racer with a livery and a cage,
and it is refused on the same rule that refuses any other race car — not on the badge.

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
