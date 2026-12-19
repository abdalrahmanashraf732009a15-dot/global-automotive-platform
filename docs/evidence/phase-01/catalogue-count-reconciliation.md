# Which catalogue number is the true one

Order 097, section 8. Five numbers were in circulation: 72, 78, 81, 101, 113. Each came from a
different file, and each was true of that file. None of them was the number of models the
catalogue publishes, and nothing in the repository said so.

## The numbers, with the file each came from

| Number | File | What it counts | Still true? |
|---|---|---|---|
| **113** | `data/3d-sourcing/catalogue-manifest.json` at `2c1ad68f` / `91d4dc4d` (17 Dec) | the manifest as it stood before the hull and flat-body refusals | **No.** Historical. It became 111 at `eb1eaf79` and 101 at `bc704ad1`. |
| **101** | `data/3d-sourcing/catalogue-manifest.json` (today) | every model the pipeline measured and kept: 81 gate rows + 20 dropped | Yes — this is the measured set. |
| **81** | `data/3d-sourcing/gate-rows.json` → `counts.catalogue` | the rows that survived the texture and render refusals and were sent to the gate | Yes, but it is not a publish count: the recorded verdict rejects all 81. |
| **78** | `apps/web/public/models/asset_manifest.json` | the studio manifest = published catalogue **+ 6 local demo assets** (`coupe`, `suv`, `test_sport_001`, `test_suv_001`, `wheel-aero`, `wheel-spoke`) | Yes — and the 6 are now named in `publish-set.json`. |
| **72** | `apps/web/src/data/catalogue-3d.json` (as committed) | the published catalogue | It was 72; the corrected measurement moved it to 70, and the gate run on the unified rule to **15**. |

The 32 ids the review could not find in `gate-rows.json` are 113 − 81: they belong to the
17 December manifest, which still held the two hull models and a dozen rows that later failed
the texture rule. No id in the committed `catalogue-3d.json` is missing from `gate-rows.json`;
the direction is the other way round (9 gate rows are not published).

The 9 records missing from the manifest are those same 9 gate rows:

`chevrolet-onix--new`, `citroen-c3--new`, `dacia-duster--new`, `ferrari-458-italia--single`,
`lamborghini-revuelto--single`, `skoda-superb--new`, `tesla-model-3--single`,
`toyota-fortuner--old`, `toyota-hilux--single`.

Each was rejected with `interior: no interior mesh found in the file` and a score of 41. Under
`scripts/models/score.mjs` as it stands, an interior is scored but **not required** (order 084,
decision 2) — a row with none scores 41 of 49, which is 84% and a pass. The two files disagree
about the same question, and that disagreement, not a sourcing decision, is what kept the 9 out.
They are listed as `excluded` in `publish-set.json` with the verdict that excludes them, and
they are the first thing a corrected gate run should settle.

## The one list

`data/3d-sourcing/publish-set.json` is now the only place that says what is published. Every
row in the manifest appears there exactly once:

| List | Count | Meaning |
|---|---|---|
| `published` | **15** | accepted by the gate run on the unified rule, and not flat |
| `flat` | **17** | measured base-colour texture share at or below 0.24 — flat body, order 084 |
| `excluded` | **64** | rejected by the gate, 66 rows less the 2 that are also flat |
| `readmittedPendingGate` | **5** | dropped on a share that was never measured; no visual review, so no verdict is possible |
| | **101** | |

`scripts/models/build-catalogue-3d.mjs` refuses to build when an id is missing from that list,
appears twice, or is published while flat. `apply-scenario.mjs`, which could rewrite the count
by recomputing acceptance inside itself, is deleted.

## Why 72 became 70

The committed catalogue was built from a texture share that was wrong. Two published rows are
below the flat threshold when the share is measured inside the file:

| id | recorded share | measured share |
|---|---|---|
| `jeep-cherokee--new` | 0.25 | **0.2439** |
| `haval-h6--single` | 0.25 | **0.2222** |

Both sat exactly on the line: 0.25 is above the 0.24 threshold, so the recorded number kept them
in. Measured inside the file, with the material count the file actually has (41 and 18, against
40 and 16 recorded), both fall under it.

Both were already flagged `textured: false` in the manifest, which says such a model is "kept in
the catalogue, ordered last, never featured" — while the drop list applied the opposite policy
and removed 20 others for the same property. One of the two policies had to go. The drop list
is the later one and the one the order names, so it is the one applied: 17 rows are flat, and
none of them is published.

Two published models fewer, and five waiting to be published, is the whole movement:
72 − 2 + 0 = 70.

## Then the gate ran

`f4f75345` (P0) made the interior a hard requirement again: order 084's classification is not
adopted without an owner decision, so an exterior model is refused. `run-gate-rows.mjs` ran
that gate over the 81 measured rows: **15 accepted, 66 rejected**, every rejection on
`interior`. So the published catalogue is **15**, and the partition is
15 + 64 + 17 + 5 = 101. The 9 rows that were excluded before this branch did not enter — they
are refused by the same rule, now written down in the gate instead of implied by a scoring
path.
