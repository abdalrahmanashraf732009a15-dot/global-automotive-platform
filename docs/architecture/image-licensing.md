# Image licensing

Order 016 (14 December 2026) fixes which licences an image may be stored under. This page is the
rule the pipeline enforces; the code that enforces it is `scripts/images/license-validator.ts` and
its tests are `scripts/images/tests/license-validator.test.ts`.

## Allowed Licenses (Images)

| License          | Commercial | Modification | Attribution      |
| ---------------- | ---------- | ------------ | ---------------- |
| CC0              | ✅         | ✅           | ❌               |
| CC-BY            | ✅         | ✅           | ✅ (footer)      |
| Pexels License   | ✅         | ✅           | ❌ (recommended) |
| Unsplash License | ✅         | ✅           | ❌ (recommended) |

## Rejected Licenses (Images)

| License   | Reason                                              |
| --------- | --------------------------------------------------- |
| CC-BY-SA  | Crop/resize/compress = derivative = SA (impossible) |
| CC-BY-NC  | Non-commercial only                                 |
| CC-BY-ND  | No derivatives                                      |
| unknown   | Unknown terms                                       |
| copyright | Protected                                           |

`CC-BY-NC-SA` and `CC-BY-NC-ND` are refused as well, on the two grounds their names state.

## Why CC-BY-SA is rejected

Any modification (crop, resize, compression) creates a derivative.
CC-BY-SA requires derivatives to be licensed under SA.
This forces the entire site to be SA, which is impossible for a commercial project.

The rule is stronger for images than it is for 3D models, not weaker: a car photo on a listing page
is served at several widths and in more than one container, and every one of those is a derivative.
A licence that reaches the whole site through one cropped thumbnail cannot be accepted at all.

## What the gate does, in order

1. The source's licence name is resolved to a key (`CC BY 4.0` → `cc-by`, `CC BY-SA 4.0` →
   `cc-by-sa`). Anything it cannot resolve is `unknown`, and `unknown` is refused: an unrecognised
   licence is not a permissive one.
2. A licence on the rejected list is refused with a reason that names the licence.
3. A licence not on the allowed list is refused as unknown.
4. Search results are filtered on the metadata the source already returned, before any file is
   fetched, so a refused image is never downloaded.
5. A stored image keeps its source page URL, the author as the source reports it, the licence name,
   the pixel size and the SHA-256 of the exact bytes. `attributionLine()` produces the footer line
   for a CC-BY image and returns null for the licences that ask for no credit.

## Rules that sit next to the licence gate

- No format conversion. The bytes that arrive are the bytes that are stored, because converting a
  file makes a derivative and the licence decides what may be derived. `downloader.ts` verifies the
  container instead of converting it.
- No Google Images, no Pinterest, no screenshot of another site's photo. Those have no licence we
  can name, so they are `unknown` and refused.
- Public domain is not on the allow-list. It is a copyright status rather than a licence, and
  widening the allow-list is the owner's decision, not the pipeline's. Commons results marked
  "Public domain" are refused today (11 of them in the WP16 sample).
- One image, one record. The same photograph found twice is one row with two source references, not
  two rows.

## Where it is enforced

| Place                                            | What it checks                                         |
| ------------------------------------------------ | ------------------------------------------------------ |
| `scripts/images/license-validator.ts`            | The allowed and rejected lists above                   |
| `scripts/images/wikimedia-client.ts`             | Filters Commons results before download                |
| `scripts/images/pexels-client.ts`                | Every result is Pexels License                         |
| `scripts/images/unsplash-client.ts`              | Every result is Unsplash License                       |
| `scripts/images/tests/license-validator.test.ts` | The gate, the refusal reasons, the attribution answers |
| CI `quality` job, step `pnpm test:images`        | The tests above run on every pull request              |

## Not covered by this page

The licence gate says whether an image may be stored. It does not say whether a given photograph is
the right car, the right generation or the right market, and it does not replace the per-row source
record the catalogue requires.
