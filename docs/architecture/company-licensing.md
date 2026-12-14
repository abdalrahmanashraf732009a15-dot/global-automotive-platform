# Company licensing — what each company has granted, and why

This is the record behind `scripts/company/company-registry.ts`. The registry is the machine-readable
copy; this file is where the decisions are written down in words, with the order that made them. If
the two disagree, this file is wrong and the registry is right — the tests check the registry against
this file's own sentences, so a drift fails the build rather than being noticed later.

## Strategy (Order 011 §WP9)

1. The catalogue uses descriptive data: model names, engines, dimensions and the rest, as the
   manufacturer publishes them.
2. A brand name is used to refer to that brand's own product. `docs/legal/nominative-use.md` says
   what that does and does not cover.
3. Images, 3D models and logos need explicit permission from the company.
4. If a company refuses: remove the images and the 3D model, keep the descriptive data.
5. Outreach runs in one order: presentation, demo, request, then approval or removal.

## The four classes

The rest of the documentation refers to four rights classes. They are the three rights below plus the
name and the mark: data, images, 3D models, and names and logos. The first three are the registry's
three fields; the fourth is the use `docs/legal/nominative-use.md` records.

## The three rights, tracked apart

A company can grant one right and refuse another, so the registry carries three: `data_rights`,
`image_rights` and `model_3d_rights`. A single status column cannot hold a refusal of images beside a
kept data set, and a reader would take it as one claim.

Four states, plus one that exists because of the Mercedes-Benz case:

- `pending` — nothing has been asked or answered.
- `allowed` — the use is permitted without a licence because there is nothing to license: facts
  published by the manufacturer, which no copyright covers. This is not a permission granted by the
  company, and it is not a substitute for one.
- `approved` — the company granted the right. Needs a record naming who granted it.
- `rejected` — the company refused.
- `removed` — the right was granted and then withdrawn.

`allowed` is deliberately separate from `approved`. An internal decision that descriptive data may be
used is not a company's grant, and treating the two as one value is how an approval that never
happened ends up in front of a legal team.

## Mercedes-Benz — the one decided case

The whole case, in the words the registry quotes:

> Mercedes data: allowed (descriptive data, no license applies). Owner decision 2026-12-09.

> Mercedes-Benz images: rejected on 2026-12-09

> after removing Mercedes-Benz (its 3D rights were refused)

The third sentence is quoted from `docs/reports/m1-wp7-3d-report.md` on branch
`feat/m1-wp7-3d-optimizer`, commit `6235888a`, where the WP7 selection was rebuilt on the nine brands
the database carries. That branch is not merged into the one this file lives on, so the sentence is
reproduced here rather than cited by path.

Order 011 §WP10 recorded this row as `data approved`. Order 013 §C.5 replaces that word with
`allowed`, for the reason in the section above: the data is descriptive, nothing was licensed, and
the owner's 2026-12-09 decision covered the images and the 3D model, not a grant of data rights from
the company. The order's original row, kept so the change is visible:

> | Mercedes | approved | rejected | rejected | Refused 2026-12-09 |

## Status matrix

| Company       | Data    | Images   | 3D       |
| ------------- | ------- | -------- | -------- |
| BMW           | pending | pending  | pending  |
| Mercedes-Benz | allowed | rejected | rejected |
| Audi          | pending | pending  | pending  |
| Toyota        | pending | pending  | pending  |
| Honda         | pending | pending  | pending  |
| Nissan        | pending | pending  | pending  |
| Hyundai       | pending | pending  | pending  |
| Kia           | pending | pending  | pending  |
| Chevrolet     | pending | pending  | pending  |
| Lexus         | pending | pending  | pending  |

## What this file is not

It is not a licence, not a legal opinion, and not evidence that any company has agreed to anything.
The only decided case is Mercedes-Benz, and it is a refusal. The other nine rows are `pending`
because nobody has written to them.
