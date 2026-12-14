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

> Mercedes data: allowed — the manager's decision, Orders 010/014 (14 Dec 2026): descriptive data, no licence applies.

The data decision is the project's own, taken in Orders 010/014; it is not a company's grant and not
anything the reply below says. The reply decides the images and the 3D models only.

> Mercedes-Benz images: rejected

> after removing Mercedes-Benz (its 3D rights were refused)

The third sentence is quoted from `docs/reports/m1-wp7-3d-report.md` on branch
`feat/m1-wp7-3d-optimizer`, commit `6235888a`, where the WP7 selection was rebuilt on the nine brands
the database carries. The image and 3D refusals rest on the company's reply: Niklas Fischer, Contract
Manager Licensing at Mercedes-Benz Customer Solutions GmbH, answered the request of 2026-12-08 on
2026-12-09 at 06:26:25 UTC. `docs/reports/RIGHTS_EVIDENCE.md` carries the message and the sentence it
rests on; `docs/reports/contact-log.json` carries the batch it answers.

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

`docs/reports/contact-log.json` is where the messages are: one record per request sent and per answer
received, with the time, the address, the count, and the reply's sender, role, subject, date and full
body. It holds 37 messages — 11 to the ten companies here and 26 to groups outside the registry — and
the one reply.
It records where that comes from too: the reviewer's message on the i2i channel, not independently
verified by this branch, which has no mailbox and no message-id.

## What this file is not

It is not a licence, not a legal opinion, and not evidence that any company has agreed to anything. The
only decided case is Mercedes-Benz, and it is a refusal. The other nine rows are `pending` on the rights
because their one answer, so far, is silence.
