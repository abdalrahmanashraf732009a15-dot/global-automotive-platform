# Brand scope: the launch list and the deferred list

Status: **owner decision, 2026-12-09.** Two lists, one place, so nobody has to guess why a brand
is refused.

## Approved for the Egypt and Gulf launch (ten)

`audi`, `bmw`, `chery`, `chevrolet`, `lexus`, `mercedes-benz`, `mg`, `mitsubishi`, `nissan`,
`toyota` (owner decision, 2026-12-08).

## Deferred for future expansion (seven)

| Brand   | Slug      | Deferred   | What the dataset held                     |
| ------- | --------- | ---------- | ----------------------------------------- |
| SEAT    | `seat`    | 2026-12-09 | nothing: no dataset files, no source rows |
| Citroen | `citroen` | 2026-12-09 | nothing                                   |
| Opel    | `opel`    | 2026-12-09 | nothing                                   |
| Skoda   | `skoda`   | 2026-12-09 | nothing                                   |
| JAC     | `jac`     | 2026-12-09 | nothing                                   |
| Isuzu   | `isuzu`   | 2026-12-09 | nothing                                   |
| Subaru  | `subaru`  | 2026-12-09 | nothing                                   |

Deferring is a scope decision about the launch, not a judgement about the data. Nothing was
deleted, moved out of the repository or hidden: the dataset simply holds no files for these seven
brands yet, and a file that arrives for one of them is read, refused for the deferral, and left on
disk untouched.

## Where it is enforced

`packages/db/src/dataset/brand-scope.ts` holds both lists and `brandScope(slug)`, which answers
`approved`, `deferred` (with the brand's reason and what the dataset holds) or `not_approved`.

`packages/db/src/dataset/row-plan.ts` calls it in `planRow()`, the one place a row is accepted or
refused, so the importer cannot import a deferred brand by any route:

- a deferred brand is refused with reason code **`brand_deferred`**, and the reason names the
  brand, the decision date, and says that what was collected stays in the dataset, readable;
- a brand that was never approved is refused with **`brand_not_approved`**, as before.

Both refusals are written to `dataset_import_rejections` with the reason, so the reason a row did
not land is a query, not a conversation.

## What the tests check

`packages/db/src/dataset/row-plan.test.ts`:

- each of the seven is refused with `brand_deferred` and a reason that names it;
- a deferred brand is not confused with a brand that was never approved;
- the two lists do not overlap, and the approved ten are unchanged;
- the repository's dataset directory holds no deferred-brand data, and if that changes the
  deferred list's `collected` sentence must change with it (the test fails otherwise);
- a deferred brand's file that does exist is read, refused, and left byte-for-byte unchanged.

## Un-deferring a brand

Move the slug from `DEFERRED_BRANDS` to `APPROVED_BRANDS` in `brand-scope.ts`, with the owner's
approval and a date, and add the dataset files in their own reviewed batch. The importer needs no
other change; the two tests above then assert the opposite direction, which is the point of having
them.
