# Order 083 — `state.json` says 109 accepted, the catalogue publishes 101

The sourcing state and the published catalogue disagree by eight models. This records the
difference, what the files say about it, and the decision that is still open.

## The numbers, measured

| Source                                                            | What it holds                                                      |
| ----------------------------------------------------------------- | ------------------------------------------------------------------ |
| `data/3d-sourcing/state.json` → `models`                          | **536** entries: **109 `accepted`**, 148 `rejected`, 279 `pending` |
| `apps/web/src/data/catalogue-3d.json` → `assets` (kind `vehicle`) | **101**                                                            |
| In the catalogue but not in the state                             | **0**                                                              |
| **Accepted in the state but not published**                       | **8**                                                              |

## The eight

| id                                 | car                      | tier | rank | full GLB                                                 | renders | `lodsError` |
| ---------------------------------- | ------------------------ | ---- | ---: | -------------------------------------------------------- | ------- | ----------- |
| `audi-a3--new`                     | Audi A3                  | main |  382 | `audi-a3--new.full.glb`, 3,174,920 B                     | yes     | none        |
| `audi-a4--new`                     | Audi A4                  | main |   45 | `audi-a4--new.full.glb`, 30,508,424 B                    | yes     | none        |
| `audi-a4--old`                     | Audi A4                  | main |   45 | `audi-a4--old.full.glb`, 29,673,664 B                    | yes     | none        |
| `lamborghini-diablo--single`       | Lamborghini Diablo       | main |  143 | `lamborghini-diablo--single.full.glb`, 16,537,032 B      | yes     | none        |
| `lamborghini-gallardo--old`        | Lamborghini Gallardo     | main |  140 | `lamborghini-gallardo--old.full.glb`, 6,665,604 B        | yes     | none        |
| `renault-duster--single`           | Renault Duster           | main |  442 | `renault-duster--single.full.glb`, 10,757,384 B          | yes     | none        |
| `seat-leon--single-a`              | Seat Leon                | main |  461 | `seat-leon--single-a.full.glb`, 14,286,420 B             | yes     | none        |
| `wuling-hongguang-mini-ev--single` | Wuling Hongguang Mini EV | main |   21 | `wuling-hongguang-mini-ev--single.full.glb`, 6,274,028 B | yes     | none        |

**Three Audis, not four.** Order 083 says four; the state holds three accepted Audi entries
(`audi-a3--new`, `audi-a4--new`, `audi-a4--old`). The other two Audis in the state —
`audi-a1--new` and `audi-a1--old` — are `rejected`. So "no Audi in the catalogue" is true, and the
count behind it is three accepted, not four.

## What the files say about why

Each of the eight is `status: accepted`, has a `chosen` candidate with an author, a licence and a
source URL, has a `full` GLB with a `sha256`, and has renders. None carries a `lodsError`. Nothing
in the state marks them as withdrawn, failed or held.

So the difference is not a rejection and not a build failure. It is a **publish step that ran before
these eight were accepted**, or a publish step that filters on something the state does not record.
`catalogue-3d.json` is not produced by anything in this repository — the only generators here read
it (`gen-asset-manifest.mjs`, `gen-model-credits.mjs`) — so the filter that dropped them lives in
the catalogue owner's tooling. **That is an inference from the files, not a fact I can prove from
them**, and it is the one thing this report cannot settle.

## The decision that is open

Three ways forward, and the owner picks:

1. **Publish them.** They pass the gate, they have licences and renders; the catalogue goes to 109.
2. **Withdraw them.** If the eight were accepted and then found wanting for a reason the state does
   not record (the Audi A4 at 30 MB is the largest model in the set, and `lamborghini-gallardo--old`
   duplicates a published generation), the state should say so, and `accepted` should stop meaning
   "should be published".
3. **Record the rule.** If the catalogue is a subset by design — a per-car cap, a size cap, an Egypt
   rank cut — then that rule belongs in the state or in the catalogue generator, so the next reader
   does not have to rediscover it from a count.

Until one of those happens, the two numbers stay different, and any report that quotes one of them
is quoting half the picture.

## Resolved: the state now says what it means (18 Dec 2026)

The owner took the second option. `data/3d-sourcing/reconcile-status.mjs` defines `accepted`
as a claim that a file exists, takes the published set from the two files a user can load
(`apps/web/public/models/asset_manifest.json` and `apps/web/src/data/catalogue-3d.json`), and
flips any accepted row in neither to `rejected` with a reason and the date it was reconciled.

Applied to the eight rows this report named, so the numbers now agree:

|                     | before | after |
| ------------------- | ------ | ----- |
| accepted            | 109    | 101   |
| rejected            | 148    | 156   |
| published catalogue | 101    | 101   |

`--check` exits non-zero while a row is out of step, so a pipeline can fail on the drift
instead of a reader finding it. `--write` applies the flip. The script's formatter reproduces
the committed `state.json` byte for byte, so the diff is the eight rows and nothing else
(`44af9051`).
