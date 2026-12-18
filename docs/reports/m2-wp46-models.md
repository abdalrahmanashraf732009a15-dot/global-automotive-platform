# WP46 — the 3D model sourcing pipeline and its licence gate (order 056, part 2)

Branch `feat/m2-wp46-3d`, same PR as the studio features. This is the pipeline and the
first batch, not the 500: the order makes scaling a separate decision.

## The pipeline

| File                                     | What it does                                                                                                                                                                             |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/models/providers/sketchfab.mjs` | search, model detail, signed download URLs, and the mapping into one flat candidate                                                                                                      |
| `scripts/models/licence.mjs`             | maps a provider licence into a policy type and asks `tools/licenses/license-policy.mjs`; CC0 and CC-BY pass, SA/NC/ND are refused by the project's existing policy, not by a second rule |
| `scripts/models/brand.mjs`               | the order's brand exclusion (Mercedes, and AMG/Maybach with it) over title, tags and description                                                                                         |
| `scripts/models/glb.mjs`                 | reads the GLB itself: triangles, meshes, materials, images, node names, interior nodes, watermark hints, empty primitives, sha256                                                        |
| `scripts/models/score.mjs`               | the 0–100 score and its six weights, written down                                                                                                                                        |
| `scripts/models/gate.mjs`                | the decision: `accepted`, `pending-review`, `rejected`, with a reason per rule                                                                                                           |
| `scripts/models/run-batch.mjs`           | one batch: search, cheap refusals, download, inspect, gate, write the catalogue and the rejection log                                                                                    |
| `scripts/models/validate-catalogue.mjs`  | the committed rows still obey the order (CI gate)                                                                                                                                        |
| `scripts/models/gate.test.mjs`           | 14 tests: every rule with a case that must pass and one that must fail                                                                                                                   |
| `scripts/models/review.html`             | the render harness the visual review is done in                                                                                                                                          |

Two properties are worth stating because they are the difference between a gate and a
formality:

1. **Nothing is accepted on metadata.** A model that was not downloaded is rejected with
   `unverified-file`, because watermark, mesh defects and interior are properties of the
   file. 24 of the 25 rejections in this batch were for exactly that.
2. **A visual review is bound to the file's hash.** The review is keyed by the sha256 the
   reader computed, so a re-download cannot inherit an approval given to a different file.

## The first batch

Query set: `car interior`, `car`, `sedan`, `sports car`, `supercar`, `suv`; licence filter
`cc0` and `by`; two pages each.

| Step                                             | Count              |
| ------------------------------------------------ | ------------------ |
| downloadable candidates returned                 | 171                |
| refused before a download (licence class, brand) | 1 brand, 1 licence |
| downloaded and inspected                         | 27 (600.5 MB)      |
| **accepted**                                     | **3 (5.3 MB)**     |
| rejected                                         | 25                 |

### Accepted (all CC0, all with an interior, all visually reviewed)

| Model                              | Licence | Source                                                             | Year | Triangles | Bytes     | Score |
| ---------------------------------- | ------- | ------------------------------------------------------------------ | ---- | --------- | --------- | ----- |
| Renault 12 Toros Sedan (1989) 1:24 | CC0-1.0 | sketchfab.com/3d-models/… (uid `aff16ccc5954483784224bc4d776eccf`) | 1989 | 73,016    | 2,245,508 | 75    |
| Tofaş Şahin (Fiat 131) 1:24        | CC0-1.0 | uid `b659e65f80bb4cf38c6756b7cc9ee244`                             | 1988 | 61,322    | 1,936,860 | 75    |
| Renault 5 (1972) 1:24              | CC0-1.0 | uid `04355f610a4f4d01a0c85773c6018ab4`                             | 1972 | 49,676    | 1,395,440 | 75    |

Every row in `data/models/catalogue.json` carries `license_type`, `license_url`,
`source_url`, the file hash, the triangle count, the score and its breakdown. The
`sketchfab:uid` id resolves to the model page; the full URL is in the row's `source_url`.

### What the gate rejected, and why

| Reason                                                                     | Rows |
| -------------------------------------------------------------------------- | ---- |
| no visual review recorded                                                  | 24   |
| no interior mesh in the file                                               | 21   |
| generation unverifiable (the model states no year)                         | 22   |
| score below 70                                                             | 20   |
| mesh defects (empty primitives, no triangles, above the real-time ceiling) | 6    |
| names suggesting a watermark                                               | 2    |
| blocked brand (Mercedes)                                                   | 1    |
| licence class refused                                                      | 1    |
| file not downloaded, so nothing could be checked                           | 1    |

The pattern is the finding: **the binding constraint is the interior, not the licence.**
Plenty of CC0 cars exist; very few of them model a cabin, and a car with a dark shell
fails the order's interior rule before any judgement about its looks.

Two more facts a reviewer should have:

- **Trademark is not settled by the licence.** All three accepted models are of real
  marques and carry badges (and the Renault 5 a period plate reading its own name). The
  licence permits the file; it says nothing about the mark. That is the supervisor's call,
  and it is recorded in `data/models/reviews.json` rather than buried.
- **The API rate-limits.** In an earlier run of the same batch, 87 of 111 rejections were
  `429 Too Many Requests` from the detail/download endpoints. A 500-model run needs pacing
  and backoff, which this pipeline does not have yet; without it a large run fails on
  transport, not on judgement.

## What 500 would cost, honestly

Measured here, not guessed:

- **Acceptance rate: 3 of 27 downloaded (11%)**, and 3 of 171 candidates (1.8%).
- **Bytes:** downloaded 600.5 MB for 27 models (22 MB each); accepted 5.3 MB (1.8 MB each).
- **Time:** the 27 downloads and inspections took about two minutes of wall clock at this
  size, but that is with rate limiting cutting the queue short.

Extrapolated to 500 accepted models at the same rates:

| Cost                                                 | Estimate                                                                       |
| ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| Models to download                                   | ~4,500 (at 11%)                                                                |
| Download traffic                                     | ~100 GB                                                                        |
| Stored accepted models                               | ~0.9 GB (before LODs and WebP texture conversion, which roughly triple it)     |
| API calls                                            | ~13,500 (search + detail + download), so ~7–8 hours at a paced 30 calls/minute |
| Visual review, at 3–4 minutes a model                | 25–33 hours of a person looking at renders                                     |
| Licence and trademark review, at 2–4 minutes a model | 17–33 hours                                                                    |
| LOD and texture pipeline                             | ~15–20 hours of compute                                                        |

So: **roughly 40–65 hours of human review plus a day of machine time**, and the catalogue
would still be a mix of marques, each carrying a trademark question the licence does not
answer. The acceptance rate is the number that decides this: at 11%, 500 models is not a
sourcing exercise, it is a review programme with a sourcing step attached.

If the supervisor wants 500, the cheaper path is not more Sketchfab pages: it is a small
number of licensed model packs (a studio's car pack) where the interior is guaranteed and
one licence covers many models. This pipeline can ingest those the same way — the provider
adapter is the only part that would change.

## Not done, deliberately

- The 500 themselves. That number is the supervisor's decision and this batch is the
  evidence for it.
- Pacing and backoff for the API rate limit (named above, not hidden).
- Attaching a model to a `vehicle_model` row: the generation window stays `unlinked` until
  there is a row to match, and the gate refuses a mismatch the moment there is one.
- Any part geometry (bumpers, grilles, spoilers, body kits, tyres, seats). The sourcing
  pipeline finds whole cars; parts need a different source and a fitment table.
