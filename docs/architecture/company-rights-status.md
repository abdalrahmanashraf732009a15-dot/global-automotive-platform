# Company rights — the state model and the one decided case

`docs/architecture/company-licensing.md` (WP9) holds the four rights classes and the general policy:
what data, images, 3D models, names and logos each need, and how the catalogue sources them. This file
is the other half: the five states the registry records, why `allowed` is one of them, and the single
company whose rights are decided.

The machine-readable copy is `scripts/company/company-registry.ts`. If the two disagree, the registry is
right and this file is stale — the tests check the registry against this file's own sentences.

## The five states

| State      | What it means                                                                                                                             |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `pending`  | Nothing has been asked or answered.                                                                                                       |
| `allowed`  | The use is permitted without a licence because there is nothing to license: facts the manufacturer publishes. Not a grant by the company. |
| `approved` | The company granted the right. Needs a record naming who granted it.                                                                      |
| `rejected` | The company refused.                                                                                                                      |
| `removed`  | The right was granted and then withdrawn.                                                                                                 |

`allowed` is deliberately separate from `approved`. An internal decision that descriptive data may be
used is not a company's grant, and treating the two as one value is how an approval that never happened
ends up in front of a legal team. The state was added by Order 013 §C.5, after the earlier revision of
the WP10 report recorded the data right as `approved` with nothing but the project order behind it.

## Mercedes-Benz — the one decided case

The whole case, in the words the registry quotes:

> Mercedes data: allowed (descriptive data, no license applies). Owner decision 2026-12-09.

> Mercedes-Benz images: rejected

> after removing Mercedes-Benz (its 3D rights were refused)

The third sentence is quoted from `docs/reports/m1-wp7-3d-report.md` on branch
`feat/m1-wp7-3d-optimizer`, commit `6235888a`, where the WP7 selection was rebuilt on the nine brands
the database carries. The image and 3D refusals are recorded as the company's state, and the message
they rest on has not been supplied: `docs/reports/RIGHTS_EVIDENCE.md` marks both `awaiting_source` and
`docs/reports/contact-log.json` holds the empty slot for it. Nothing about that message is written
down anywhere in this repository until it arrives.

Order 011 §WP10 recorded this row with the data position as `approved`. Order 013 §C.5 replaced that
word with `allowed`, for the reason above: the data is descriptive, nothing was licensed, and the
decision behind the refusals covered the images and the 3D model, not a grant of data rights from the
company.

### The wording differs from `company-licensing.md`, and this is why

WP9's `company-licensing.md` §5 records the same case with the same three outcomes and calls the data
position **approved**. That file was written before Order 013 §C.5 drew the distinction, and Order 017
keeps it as WP9 wrote it. The two documents agree on the decision and differ on one word: the registry,
this file and the WP10 report say `allowed`, because no one granted anything; `approved` is the word for
a company's grant, and using it here is what the distinction exists to prevent.

## Status matrix

| Company       | Data    | Images   | 3D       | Outreach  |
| ------------- | ------- | -------- | -------- | --------- |
| BMW           | pending | pending  | pending  | contacted |
| Mercedes-Benz | allowed | rejected | rejected | rejected  |
| Audi          | pending | pending  | pending  | contacted |
| Toyota        | pending | pending  | pending  | contacted |
| Honda         | pending | pending  | pending  | contacted |
| Nissan        | pending | pending  | pending  | contacted |
| Hyundai       | pending | pending  | pending  | contacted |
| Kia           | pending | pending  | pending  | contacted |
| Chevrolet     | pending | pending  | pending  | contacted |
| Lexus         | pending | pending  | pending  | contacted |

The dates, the senders and the one reply are in `docs/reports/contact-log.json`; the report's own matrix
carries the dates column.

## The contact log

`docs/reports/contact-log.json` is where the messages go: one record per request sent and per answer
received, with the sender, the date and the message id. It is empty today, and it says so — `status:
awaiting-reviewer-source`, with a `pending_source` block naming exactly what has to arrive. It is empty
because the messages themselves have not been supplied, not because nothing was sent.
`scripts/company/company-registry.ts` records the outreach state each company is in, and the registry
is the only place that state lives until the messages land.

## What this file is not

It is not a licence, not a legal opinion, and not evidence that any company has agreed to anything. The
only decided case is Mercedes-Benz, and it is a refusal. The other nine rows are `pending` on the rights
because their one answer, so far, is silence.
