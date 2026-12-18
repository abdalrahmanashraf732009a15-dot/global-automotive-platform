# M2 WP16: Image Sourcing Pipeline

**Base:** `c55ecc51dd0afc9e4bd9bc9a8cad1c01f17b7521` on `feat/vision-phase-a`. The branch
`feat/m2-wp16-image-pipeline` started there. No merge to `main`, no push to `main`, no force push, no
tag.

**Base moved while this branch was open.** WP9 was merged into `feat/vision-phase-a` at 10:19 EET
(commit `578468a5`), and it created `docs/architecture/image-licensing.md` and
`docs/architecture/3d-pipeline.md`. This branch was updated by merging `578468a5` in, and those two
files are now WP9's pages with Order 016's sections appended, not the shorter pages this branch
first carried. Nothing else in the merge touched the pipeline code.

**Order:** 016, Part B (WP16 changes) and Part C (licensing documents).

**Head:** the commit that carries this report. The SHA is the head of the pull request and is
quoted in the report to the reviewer.

## What changed

| Path                                             | Change                                                                                                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `scripts/images/license-validator.ts`            | Order 016's gate: allowed and rejected sets, `validateImageLicense`, `requireAttribution`, plus `canonicalizeImageLicense` and `attributionLine` |
| `scripts/images/wikimedia-client.ts`             | Commons search, refuses CC-BY-SA/NC/ND/unknown before any download                                                                               |
| `scripts/images/pexels-client.ts`                | Pexels search, every result Pexels License                                                                                                       |
| `scripts/images/unsplash-client.ts`              | Unsplash search, every result Unsplash License                                                                                                   |
| `scripts/images/downloader.ts`                   | Download and verify: content type, container signature, header dimensions, byte ceiling, SHA-256                                                 |
| `scripts/images/upload-to-r2.ts`                 | R2 (SigV4, no SDK) or local directory, with `resolveStorage()` saying which                                                                      |
| `scripts/images/tests/license-validator.test.ts` | The gate's tests                                                                                                                                 |
| `scripts/images/tests/downloader.test.ts`        | The header parsers' tests                                                                                                                        |
| `scripts/images/README.md`                       | Sources, keys, storage, constraints                                                                                                              |
| `docs/architecture/image-licensing.md`           | Allowed and rejected tables, "Why CC-BY-SA is rejected"                                                                                          |
| `docs/architecture/3d-pipeline.md`               | The same note for 3D models                                                                                                                      |
| `docs/reports/evidence/wp16/sample.json`         | The 10 sample rows with hashes and the rejection tally                                                                                           |
| `package.json`, `.github/workflows/ci.yml`       | `test:images` wired into `typecheck`, `test` and the `quality` job                                                                               |

No dependency was added. `fetch` and `node:crypto` cover the HTTP, the hashing and the AWS
signature.

## The gate

| Licence                            | Verdict | Why                                                       |
| ---------------------------------- | ------- | --------------------------------------------------------- |
| CC0                                | allowed | no conditions                                             |
| CC-BY                              | allowed | attribution in the footer, produced by `attributionLine`  |
| Pexels License                     | allowed | commercial use and modification allowed                   |
| Unsplash License                   | allowed | commercial use and modification allowed                   |
| CC-BY-SA, CC-BY-NC-SA, CC-BY-NC-ND | refused | crop/resize/compress is a derivative, SA or NC reaches it |
| CC-BY-NC                           | refused | non-commercial only                                       |
| CC-BY-ND                           | refused | no derivatives                                            |
| unknown, copyright                 | refused | terms unknown or protected                                |

One deviation from the snippet in Order 016, and only one: `validateImageLicense` resolves the
source's display name to a key before the set lookup, because the sources report `CC BY 4.0` and
`CC BY-SA 4.0` rather than `cc-by` and `cc-by-sa`. The two sets, the two functions and every
outcome are exactly the order's. Without the resolution, `CC BY 4.0` would be refused as unknown
and the pipeline would reject almost everything it is allowed to use.

## Tests

`pnpm test:images`, run on the head of this branch: **32 tests, 32 pass, 0 fail.**

| Group                          | Tests | What it proves                                                      |
| ------------------------------ | ----- | ------------------------------------------------------------------- |
| `validateImageLicense` accepts | 6     | The order's six accepted forms                                      |
| `validateImageLicense` rejects | 6     | The order's six refused forms, each with a reason                   |
| Rejected list walked           | 1     | All seven refused keys, not only the six in the test list           |
| Allowed list pinned            | 1     | Exactly five licences are allowed                                   |
| Refusal reason, empty licence  | 2     | ShareAlike is refused by name; an empty licence is not permissive   |
| `requireAttribution`           | 3     | CC-BY yes; CC0 no; Pexels and Unsplash no                           |
| `canonicalizeImageLicense`     | 4     | Versioned names, ported names, public domain, ShareAlike spellings  |
| `attributionLine`              | 2     | The footer line, and null when no credit is asked                   |
| `sniffImageFormat`             | 5     | Five containers, HTML, SVG, PDF, truncated buffer                   |
| `readImageDimensions`          | 2     | Dimensions from PNG/JPEG/GIF/WebP/AVIF headers; null when truncated |

The order's test file uses `jest`'s `describe/it/expect`. The repository has no test runner
dependency for scripts, and Order 016 forbids an unjustified dependency, so the same cases run on
`node:test` with `node:assert`. The cases are the order's; the runner is the repository's.

## Real sample: 10 images

Method: 18 Commons searches (Toyota Corolla E210, BMW 3 Series G20, Mercedes C-Class W206, Honda
Civic, Nissan Patrol Y62, Hyundai Elantra CN7, Kia Sportage NQ5, Ford Mustang S550, VW Golf Mk8,
Peugeot 3008, Renault Duster, Chevrolet Tahoe, Audi A4 B9, Lexus RX, Land Cruiser J300, Skoda
Octavia IV, Mazda CX-5, MG ZS), 40 results each, raster photos only, at least 1200x800, licence gate
applied to the metadata before any download.

| Stage                   | Count                                    |
| ----------------------- | ---------------------------------------- |
| Results seen            | 675                                      |
| Refused by the gate     | 558                                      |
| Accepted                | 117                                      |
| Downloaded and verified | 10                                       |
| Download failures       | 2 (HTTP 429 from `upload.wikimedia.org`) |

What the gate refused, by licence as Commons reported it:

| Licence as reported | Count | Why refused                                       |
| ------------------- | ----- | ------------------------------------------------- |
| CC BY-SA 4.0        | 524   | ShareAlike                                        |
| CC BY-SA 2.0        | 12    | ShareAlike                                        |
| CC BY-SA 3.0        | 9     | ShareAlike                                        |
| Public domain       | 11    | not on the allow-list (see the open question)     |
| CC BY 4.0           | 2     | accepted licence, refused for size below 1200x800 |

The ten that passed, all real photographs from Commons, all verified as JPEG by their own header,
their dimensions read from that header and their SHA-256 recorded:

| #   | Subject                         | File                                                      | Licence   | Size      | Bytes     | SHA-256 (first 16) | Source                                                                                                       |
| --- | ------------------------------- | --------------------------------------------------------- | --------- | --------- | --------- | ------------------ | ------------------------------------------------------------------------------------------------------------ |
| 1   | Toyota Corolla E210 sedan       | `Toyota Corolla sedan E210 hydrid.jpg`                    | CC BY 4.0 | 3617x2464 | 4,197,539 | `57f3c99bffe11f3b` | [Commons](https://commons.wikimedia.org/wiki/File:Toyota_Corolla_sedan_E210_hydrid.jpg)                      |
| 2   | Toyota Corolla E210 sedan       | `Toyota Corolla E210 sedan hybrid rear.jpg`               | CC BY 4.0 | 3565x2335 | 3,475,769 | `a003fb14196eeee9` | [Commons](https://commons.wikimedia.org/wiki/File:Toyota_Corolla_E210_sedan_hybrid_rear.jpg)                 |
| 3   | Honda Civic eleventh generation | `Honda Civic Sport (2024) (53624139102).jpg`              | CC BY 2.0 | 4896x3399 | 2,969,284 | `5bf88c3430081e0f` | [Commons](<https://commons.wikimedia.org/wiki/File:Honda_Civic_Sport_(2024)_(53624139102).jpg>)              |
| 4   | Honda Civic eleventh generation | `Honda Civic Type R (2024) (53625033361).jpg`             | CC BY 2.0 | 4896x3410 | 2,826,412 | `fed56c977543ab36` | [Commons](<https://commons.wikimedia.org/wiki/File:Honda_Civic_Type_R_(2024)_(53625033361).jpg>)             |
| 5   | Mercedes-Benz C-Class W206      | `Mercedes-Benz C-Class (W206, rear).jpg`                  | CC BY 4.0 | 1280x960  | 288,137   | `a7eb92a604bea035` | [Commons](<https://commons.wikimedia.org/wiki/File:Mercedes-Benz_C-Class_(W206,_rear).jpg>)                  |
| 6   | Hyundai Elantra CN7             | `Hyundai Elantra (CN7) Washington DC Metro Area, USA.jpg` | CC BY 4.0 | 1280x1024 | 287,554   | `a904b5b21afed926` | [Commons](<https://commons.wikimedia.org/wiki/File:Hyundai_Elantra_(CN7)_Washington_DC_Metro_Area,_USA.jpg>) |
| 7   | Hyundai Elantra CN7             | `Hyundai Elantra 2023 (CN7) China.jpg`                    | CC0       | 1280x960  | 431,512   | `64c569456d2a200a` | [Commons](<https://commons.wikimedia.org/wiki/File:Hyundai_Elantra_2023_(CN7)_China.jpg>)                    |
| 8   | Kia Sportage NQ5                | `Kia Sportage (NQ5; 2021).jpg`                            | CC BY 4.0 | 1280x960  | 551,290   | `963f7d94ec9a7ad9` | [Commons](<https://commons.wikimedia.org/wiki/File:Kia_Sportage_(NQ5;_2021).jpg>)                            |
| 9   | Kia Sportage NQ5                | `Kia Sportage (NQ5) Washington DC Metro Area, USA.jpg`    | CC BY 4.0 | 1280x1024 | 375,054   | `08f74b0039737a26` | [Commons](<https://commons.wikimedia.org/wiki/File:Kia_Sportage_(NQ5)_Washington_DC_Metro_Area,_USA.jpg>)    |
| 10  | Ford Mustang S550               | `Ford Shelby Mustang Super Snake (43087387155).jpg`       | CC BY 2.0 | 1280x1933 | 402,796   | `a810aa9e9b286dd8` | [Commons](<https://commons.wikimedia.org/wiki/File:Ford_Shelby_Mustang_Super_Snake_(43087387155).jpg>)       |

Full SHA-256, author as the source reports it, licence URL and the footer line for each row are in
[`evidence/wp16/sample.json`](evidence/wp16/sample.json). The image bytes are not committed: they
are third-party files, and the repository's licence table (`pnpm check:licenses`) would have to
claim them. They sit in the working directory for the sample run only.

What the run shows beyond the licences:

- ShareAlike is the norm on Commons, not the exception: 545 of 675 results. A pipeline that allowed
  it would have had its pick of the catalogue; this one keeps 17% of what it sees.
- Six of the ten are the 1280 px rendition Wikimedia serves for the file, four are the original
  upload. Both are the source's own bytes, not our conversion, but a catalogue needs one rule.
- Three of the ten show a readable or partly readable number plate (`wp16-07` clearly). That is a
  question for the owner, not for the pipeline.

## Storage

`resolveStorage()` reports `local directory "var/images" (R2 credentials absent)`. The R2 PUT is
implemented and signed, but it has not been exercised: there are no R2 credentials for this
repository. The local path stored the ten sample files. No report may claim an upload that did not
happen, so this section says local.

## Pexels and Unsplash

Both clients are written and tested for the licence they stamp on every result. Neither has been
exercised against the live API: there is no `PEXELS_API_KEY` and no `UNSPLASH_ACCESS_KEY` for this
repository. They fail loudly when the key is missing rather than returning an empty list that would
read like "no results".

## What this work package does not do

- No database rows, no `asset_licenses` write, no model-to-image link. The catalogue still has no
  image column populated by this pipeline.
- No site integration and no UI. Nothing is served.
- No image selection: the gate says an image may be stored, not that it is the right car.

## Five required checks

| Check                         | Result                                                                                                                                             |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| quality (lint, format, types) | green locally: `pnpm lint`, `pnpm format:check`, `pnpm typecheck` (now covering `scripts/images`), `pnpm check:licenses`, `pnpm test:images` 32/32 |
| dataset                       | untouched: no file under `data/` and no `tools/dataset` input changed                                                                              |
| database                      | untouched: no migration in this branch                                                                                                             |
| api                           | untouched: no file under `apps/api` changed                                                                                                        |
| compose                       | untouched: no service definition changed                                                                                                           |

The hosted run on the pull request is the record for the four checks that need services; the pull
request's check table carries its run id.

## Open questions for the owner

1. Public domain is refused today because it is not on Order 016's allow-list. 11 of 675 Commons
   results were public domain. Treat it as CC0-equivalent, or keep refusing it?
2. Number plates are visible in real photographs. Blurring one is a modification, which CC-BY and
   CC0 allow, but it also makes every image a derivative we produced. Do we blur, or do we choose
   photographs without a readable plate?
3. The 1280 px rendition or the original upload? Wikimedia serves both; the sample mixes them.
4. Pexels and Unsplash keys, if those two sources are wanted. Without them the pipeline has one
   working source.
