# ADR-S06: drawn illustrations in the 57-model catalogue (ACCEPTED)

Status: ACCEPTED by the owner. Date: 2026-12-11, 01:44 Cairo.

## Decision

The 57-model research catalogue (`/[locale]/catalogue`, branch
`feat/vision-catalogue-preview`, commit `1a72e71`) keeps its 57 drawn
illustrations. Each card carries the badge "رسم توضيحي مولّد" / "Generated
illustration", and the page carries a note saying the pictures are drawn
illustrations and not the site's licensed photography.

This is the owner's explicit decision, and it covers this catalogue only.

## What it changes, and what it does not

The reviewer's decision of 2026-12-10 15:56 stands everywhere else: a
project-generated picture of a real manufacturer's model is not served on the
site's own catalogue cards, even labelled illustrative. Those cards stay
placeholders, and nothing here re-serves a picture on `/[locale]/cars`.

It does not cover:

- publishing, pushing, merging or deploying the preview branch;
- any other picture in the project, including the 24 catalogue pictures that
  stay withheld under the 2026-12-10 decision;
- a licence record for these illustrations. They are project-generated, and a
  licence position for external use is still a separate review. This decision
  says what the owner wants shown, not what may be licensed out.

## The owner's words

The question put to him (WhatsApp, 2026-12-11 01:43:41 Cairo,
`wamid.HBgMMjAxMTE3OTY4NzY1FQIAERgSNzlCODc0NDcyQ0Q4MjQ5MzkwAA==`) was whether
the illustrations stay, or become placeholders.

His answer (2026-12-11 01:44:55 Cairo,
`wamid.HBgMMjAxMTE3OTY4NzY1FQIAEhggQUMxRDRENzJBNjIzNzcxNTc0RDk3ODhCNURBNkNFREEA`):
"سيبها زي ماهي مولده" — leave them as they are, generated.

## Where it is applied

`apps/web/src/app/[locale]/catalogue/page.tsx` draws the badge and the note.
Nothing else in the repository changes because of this decision.
