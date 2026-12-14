# M1 WP7 — 3D model selection report (v3)

Written by `scripts/3d/selection_report.py` from `data/3d-candidates/` and
`data/recheck-report.json`. No merge, no `main`, no tag. Nothing here downloads,
converts or ships a model: it records which free model is used for each brand, and why
the others are not.

## Accepted (3)

| Brand  | Model                     | Year | Score | Grade             | Use                          | Reason                                                                                     | Image                                                               |
| ------ | ------------------------- | ---: | ----: | ----------------- | ---------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| Honda  | 2023 Honda civic type r   | 2023 |    92 | **catalog-grade** | published                    | a real studio render of the car, an interior in the GLB, a stated 2023 model year, CC-BY,… | ![honda](evidence/wp7/thumbs/84a92c8e57344dfc8ac175438267f51c.jpg)  |
| Lexus  | 2023 Lexus RX500h F Sport | 2023 |    92 | **demo-grade**    | internal demo only, not pub… | a real render with an interior in the GLB and a stated 2023 model year; the render is ser… | ![lexus](evidence/wp7/thumbs/8a3267c9972e4b638a3d5cc7e049211b.jpg)  |
| Nissan | Nissan Patrol VTC 2019    | 2019 |    85 | **demo-grade**    | internal demo only, not pub… | a real render with an interior in the GLB and a stated 2019 model year; flat shading and … | ![nissan](evidence/wp7/thumbs/d36a29d57bba4eb1a09077030e7dafa3.jpg) |

Only Honda Civic Type R 2023 is catalog-grade: a real studio render, an interior in the GLB,
a stated 2023 model year, CC-BY, free and mesh-clean. The other two are demo-grade: real
renders with real interiors, but their shading is flat enough that they belong in an internal
demo and not on the site.

## Rejected by decision (2)

| Brand     | Model                              | Score | Reason                                                                                                                             | Image                                                                  |
| --------- | ---------------------------------- | ----: | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Hyundai   | 2025 Hyundai Tucson Plug- In Hybr… |     0 | placeholder: the supervisor's review of the preview found Sketchfab's default frame - flat grey, no ground plane, no reflections … | ![hyundai](evidence/wp7/thumbs/d475600c7ede4ff1ad2c2e7315c869b8.jpg)   |
| Chevrolet | Chevrolet Tahoe Police Patrol Car  |    77 | police vehicle: a Chevrolet Tahoe Police Patrol is not appropriate for a consumer catalog (supervisor decision, order 014). The p… | ![chevrolet](evidence/wp7/thumbs/eb9942834dae45a6a80bb35f1643f1ff.jpg) |

## Recheck over all candidates (order 014)

`scripts/3d/recheck.py` re-runs the filter over every candidate and writes
`data/recheck-report.json`. These counts are printed by that program, not counted by hand.

| Bucket                                         |   Count |
| ---------------------------------------------- | ------: |
| Accepted                                       |       3 |
| Rejected by decision                           |       2 |
| Accepted by the pipeline, excluded by decision |       0 |
| Rejected by the filter                         |     135 |
| Below 70                                       |      44 |
| Eligible and above 70, not chosen              |       3 |
| **Total candidates examined**                  | **187** |

| Brand     | Candidates | Rejected by filter | Below 70 | Eligible (incl. accepted) | Decision | Final              |
| --------- | ---------: | -----------------: | -------: | ------------------------: | -------- | ------------------ |
| BMW       |         29 |                 29 |        0 |                         0 | -        | no valid candidate |
| Audi      |         24 |                 22 |        2 |                         0 | -        | no valid candidate |
| Toyota    |          6 |                  6 |        0 |                         0 | -        | no valid candidate |
| Honda     |         25 |                 10 |       13 |                         2 | -        | accepted           |
| Nissan    |         25 |                 14 |        9 |                         2 | -        | accepted           |
| Hyundai   |         22 |                 15 |        7 |                         0 | rejected | rejected           |
| Kia       |         25 |                 22 |        3 |                         0 | -        | no valid candidate |
| Chevrolet |         19 |                 14 |        5 |                         0 | rejected | rejected           |
| Lexus     |         12 |                  5 |        5 |                         2 | -        | accepted           |

## Gap analysis

- Target: **9 catalog-grade models**, one per brand in the database.
- Catalog-grade delivered: **1** (Honda Civic Type R 2023).
- Demo-grade delivered: **2**, usable in an internal demo only.
- **Gap: 8 of 9 need M2** — a paid commercial model (budget) or a brand licence
  from the outreach in WP10. No free model for those brands clears every gate with a real,
  watermark-free, catalog-quality preview.

| Brand     | Why it has no catalog-grade model                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------ |
| BMW       | every 3-series preview is a clay frame, a watermarked vendor plate (the HUM3D plate OCRs as `um3d`) or an old generation |
| Audi      | the A6 previews are flat clay frames; the one current-generation model has no interior node in the GLB                   |
| Toyota    | the Land Cruiser 300 previews are Sketchfab's default placeholder or clay                                                |
| Hyundai   | the 2025 Tucson preview is a placeholder frame (flat grey, no ground, no reflections)                                    |
| Kia       | the Sportage previews are placeholders or clay, and the 2026 model has no interior node                                  |
| Chevrolet | the Tahoe that clears the filter (77) is held back by the three-model cap, not by quality                                |
| Lexus     | the RX500h clears the filter at 92 but its render is demo-grade                                                          |
| Nissan    | the Patrol VTC 2019 clears the filter at 85 but its render is demo-grade                                                 |

M2 expansion brands: **Mazda, Subaru, Volvo**, on the same rules.

## Reproduction

- `python3 scripts/3d/recheck.py` — prints the counts and the per-brand table, writes `data/recheck-report.json` (run `npx prettier --write data/recheck-report.json` after it: the CI dataset job compares against the JSON that tools/dataset/export.py normalises).
- `python3 scripts/3d/check_thumbnails.py` — downloads every preview, measures it, OCRs it, writes `thumbnailCheck`.
- `data/3d-candidates/decisions.json` — the supervisor's decisions on top of the pipeline result.
- `data/3d-candidates/<brand>-<model>/selected.json` and `rejected.json` — the chosen model and every refusal with its reason.
- `docs/reports/evidence/wp7/thumbs/<uid>.jpg` — the preview image of every candidate above.

## How the signals are detected

- **Image** — downloaded, opened with PIL, measured, and OCR'd (whole frame at 1600 px, the bottom band, and the number-plate crop). Placeholder, watermark, clay, too dark and no-image all refuse the model. OCR is mandatory: `require_ocr()` stops the run when tesseract is missing.
- **Interior** — the GLB is downloaded and its node and material names are read; a metadata claim scores nothing.
- **Mesh defects** — missing positions or broken indices always refuse; more than a quarter of primitives without normals or more than half without UVs refuse.
- **Generation** — a year stated in the model's own name, or else in its tags: five years or newer full, five to ten half, older than ten refuses.
- **Clay** — saturation under 2.0, or saturation under 3.0 with a colour spread under 5.0. `verdictStrictClay` is the final verdict.

### Clay rule: verdictStrictClay is the final verdict

The saturation threshold is **2.0 and it stays there**. No threshold was moved to change
a model's verdict: the images are measured first and the rule is applied to the
measurements afterwards.

`verdictStrictClay` is what the pipeline acts on, not a note next to it. A preview with
saturation under **2.0**, or saturation under **3.0** with a colour spread under **5.0**,
is **rejected strictly** as clay (`rejected:clay`) even when the looser image check called
it a studio render, and nothing in that band is left for the reviewer to decide. The
Hyundai Tucson preview sits at 1.92, below the fixed threshold; the Lexus RX500h at 26.94
and the Honda at 71.79 are nowhere near it.
