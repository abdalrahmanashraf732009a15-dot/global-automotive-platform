# ADR-0021: the studio stays out of the index, with an explicit gate exception

Status: ACCEPTED. Date: 2026-12-14.

## Context

`/ar/studio` and `/en/studio` carry `<meta name="robots" content="noindex">`. The
directive is the owner's: the studio is experimental and stays out of the index until it
passes the launch conditions stated in
`apps/web/src/app/[locale]/studio/page.tsx`.

The Lighthouse gate reads SEO as a gated category with a threshold of 1. A noindex page
scores 0.69 on that category, so the a11y/Lighthouse job can never go green while the
studio is noindex. That is a real conflict between an approved product decision and a
gate with no way to record it.

Two wrong answers were available and rejected: remove the noindex to please the gate, or
add a general skip that would also hide a noindex nobody approved.

## Decision

Keep the noindex. Record the approval in `.gate-config/indexability-exceptions.yaml`, one
entry per path, each carrying `reason`, `review_when`, `approved_by` and `approved_at`.
`apps/web/scripts/lighthouse-ci.mjs` reads that file and judges indexability per path
before it reads the category verdicts:

- listed path, noindex in every reading: the exception applies, the SEO category is
  recorded as excepted with the approval attached, and only `is-crawlable` is covered;
- listed path, indexable: the gate fails, the exception is stale;
- noindex path not listed: the gate fails, as before;
- listed path that also fails another SEO audit: the gate fails.

## Consequences

The gate can go green on the studio URLs without the studio becoming indexable, and the
approval is auditable in one file with the condition that ends it.

The exception is not a general skip: it names paths, and it can only ever excuse one
audit. A reviewer sees the excepted verdict with the approver and date next to the
unexcepted score.

An entry for a path the config does not measure cannot be checked, so none is listed.

## Source

Owner order 025, 2026-12-14, recorded in `docs/architecture/studio-noindex.md`. The
noindex itself: `apps/web/src/app/[locale]/studio/page.tsx`, introduced by commit
`4a719ec7` (studio: the stage is the generated Aero-GT hero, and the launch control is
gone), merged in PR #184.
