# The studio is out of the index, on purpose

## Decision

`/ar/studio` and `/en/studio` answer with `<meta name="robots" content="noindex">`. The
line lives in `apps/web/src/app/[locale]/studio/page.tsx` and stays there until the
condition below is met. The Lighthouse gate stops treating that noindex as an SEO defect
through `.gate-config/indexability-exceptions.yaml`, and nowhere else.

## Reason

The studio is experimental. Its own code carries the owner's rule: the studio is
experimental and stays out of the index until it passes the owner's launch conditions.

The owner confirmed the decision on 2026-12-14, after the SEO category in the Lighthouse
gate came back at 0.69 on both studio URLs, which is what an indexable page's SEO score
looks like when it carries a noindex. Indexing an unfinished page would put a
half-finished surface in front of search traffic; that is the cost the owner chose to
avoid.

## Exception

The gate fails on any page that is noindex without an approved entry in
`.gate-config/indexability-exceptions.yaml`. The two studio paths are listed there with a
reason, a review condition, who approved them and when. The exception covers exactly one
audit, `is-crawlable`: every other SEO audit must still score 1 in every reading, so an
approved noindex cannot hide a second SEO defect.

The exception fails the gate in the other direction too. If a listed page becomes
indexable, the entry is stale and the gate refuses it until the entry is removed.

## What is not excepted

`/ar/studio/compare` and `/en/studio/compare` are **not** in the file: they carry no
robots directive and they pass the SEO category. An entry for them would be an exception
for a page that is excepted from nothing.

`/ar/garage`, `/en/garage`, `/ar/cars/compare` and `/en/cars/compare` are noindex today,
but the Lighthouse config does not measure them, so an entry for them could never be
checked. If they are added to `lighthouse.config.json`, they need their own entries.

## Review condition

The owner declares the studio's launch conditions met and removes the noindex from the
studio page. At that moment the entry is stale, the gate fails, and the entry is deleted
in the same commit that removes the noindex.

## Approved by

Supervisor, 2026-12-14 (owner order 025).
