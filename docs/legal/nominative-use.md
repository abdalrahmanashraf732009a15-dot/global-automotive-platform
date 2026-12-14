# Nominative use of marque names and marks

The site names the cars it lists, so it prints their makers' names. This file records how far that
goes and where it stops. It is a policy, not a legal opinion, and it does not replace the permission a
company has to grant for anything beyond it.

## What nominative use means here

A marque's name and mark are used to refer to that marque's own products, never to suggest a
partnership, sponsorship or endorsement.

That is the whole of it. The name appears as the maker of a car the catalogue lists. The mark appears
in the brand row, drawn in one ink from the vector art in
`apps/web/src/components/brand-marks.ts`, so a visitor can find a marque's cars. The marks are not
stored in `docs/licenses/images.json`: that file holds 16 records and none of them is a brand mark,
so the licence table neither covers them nor licenses them. Nothing is presented as coming from the
company, and nothing implies the company has approved the site.

## What the site does

- Brand names are printed as text wherever a car is named: the catalogue, the car page, the market
  rows.
- A marque's mark is drawn in the brand band and nowhere else, monochrome, at one size, in one ink.
- Every mark in `apps/web/src/components/brand-marks.ts` carries
  `usage_type: 'nominative_reference'`, which is this policy's name for the use described above. A
  mark whose use is not that one does not belong in that file.
- No manufacturer photography is shown on the site. The pictures of cars are the project's own
  illustrative renders, and a car without one shows a missing-photo panel rather than a borrowed
  photograph.

## What the site never does

- No marque's logo in marketing material, a deck, an advertisement or a social post without written
  permission from the company.
- No mark altered, recoloured into a brand's own colours, or combined with another mark in a way that
  reads as a joint product.
- No wording that suggests a partnership, an endorsement, an official dealership or a sponsorship.
- No image, 3D model or logo of a company that has refused those rights. `scripts/company/company-registry.ts`
  holds the refusals, and `refusedRights()` returns them.

## Where this meets a refusal

A company that refuses its images and its 3D model keeps its descriptive data, and its name stays as
the maker of the cars the catalogue lists. Its mark stays only while the use is the one described
above; if the company asks for it to come out, it comes out, and that request is recorded in the
registry as `removed`.

## Limits

Trademark law differs across the markets the site serves — Egypt, the UAE and Saudi Arabia at launch —
and this file does not claim to settle any of them. It records the policy the project follows so that
a reviewer can see the reasoning, and so that a change to it is a visible edit rather than a quiet
one.
