# Egypt demand ranking for the 3D catalogue (WP60)

Status: first pass, 17 Dec 2026. Two grounded signals, two documented gaps. The list exists
so the owner can approve names to source 3D models for, not so a score can be admired.

## Why this exists

The owner's instruction (17 Dec 2026, relayed by the main agent): before adding cars nobody
uses, work out which models matter in Egypt and are loved by young people, and source 3D
models for those. The ranking is the gate in front of sourcing, so it has to be evidence,
not a global best-seller list borrowed from another market.

## Scope

- Market: Egypt only.
- Model years: 2010 to 2027 inclusive; 2015 and later preferred, 2010 is the floor. No
  classics in this list.
- One row per nameplate, not per trim or model year.

## Signals, weights, and what each one is

| Signal | Weight | What it is | Source | Read on |
|---|---|---|---|---|
| New-car sales rank 2025 | 0.40 | Ordinal rank of the model in Egyptian new light-vehicle sales for calendar 2025 | BestSellingCarsBlog, "Egypt Full Year 2025", 26 Feb 2026 | 17 Dec 2026 |
| Used-marketplace listing volume | 0.60 | Number of live used listings for that model on Hatla2ee Egypt | eg.hatla2ee.com model page, "N Results" | 17 Dec 2026 |
| Google Trends, Egypt | 0.00 (missing) | Search interest per model | none available | - |
| Social and video reach, Egypt | 0.00 (missing) | TikTok/YouTube/Instagram reach per model | none available | - |
| Dealer catalogue (WP58) | 0.00 (missing) | Presence in the current Egyptian dealer catalogue | PR #245, branch feat/m2-wp58-catalog-300 | 17 Dec 2026 |

Weights are renormalised per row over the signals that row actually has, so a row with one
signal is not silently scored as if it had two. Every row carries `signals_used`, and the
report names the rows that rest on one signal.

## What the sources actually give, and what they refuse to give

- **Per-model sales units are not public.** The 2025 Egyptian article publishes the model
  top ten in prose and says the full top-156 table is below, but that table is an image, so
  there are no units per model. The sales signal is therefore an ordinal rank for ten models
  and nothing for the rest. Anything that looks like units would be invented.
- **OLX Egypt** returns 403 to every automated read.
- **Contactcars** renders client-side; its HTML carries no listings.
- **Hatla2ee** states a real count per model ("309 Results" for the Toyota Corolla on
  17 Dec 2026) and paginates. It is the only marketplace that could be read, and it is the
  spine of this ranking.
- **Google Trends** has no accessible API from this environment, and a browser pass is one
  model at a time. Left null rather than guessed.
- **Social reach** has no accessible API (TikTok, YouTube, Instagram). Left null.
- **The WP58 dealer catalogue** is on PR #245 (feat/m2-wp58-catalog-300, head 6bd563b2).
  The file on that branch, `apps/web/src/data/cars-pass.json`, holds 152 cars across six
  markets, of which 26 are Egypt. That is not the 301-model Egyptian catalogue the brief
  described, but it is most likely not a contradiction either: 301 is plausibly the
  ingestion catalogue under `data/egypt` with its importer and migration, while
  `cars-pass.json` is the legacy static snapshot that WP50 exists to stop reading. Open
  question for the package owner to confirm with paths and counts. It is recorded here as
  an open question and is not scored.

## The top-50 enrichment, and the rule that goes with it

The owner's ask is what young Egyptians love and modify, which volume does not measure. For
ranks 1-50 only, three passes, in this order, and no re-rank until all three are done:

1. **Google Trends, Egypt.** Per model, both the Arabic name and the English name, recorded
   separately with the date. The report states which of the two would be used and why,
   because the choice changes the number and hiding it would be the dishonest part.
2. **Video.** Named Egyptian YouTube and TikTok channels with a video building that model,
   with URL and date. Names, not counts.
3. **Community and trade.** Egyptian Facebook groups for that model with their size where
   it is visible, and tuning shops that list the model, each with URL and date.

Evidence is recorded as names and links, in words: "three Egyptian channels build the
Corolla" is the signal the owner asked for, and it survives scrutiny better than a
synthetic index. Where a number is unavailable the qualitative evidence is recorded with its
link rather than a null.

## Method

1. Read Hatla2ee's used-price index to get its brand list, then each brand's model list, so
   the model universe is the site's own, not a list assembled by hand.
2. Read each model page and record the "N Results" count with the date.
3. Score the listing volume on a log scale (log1p) so the difference between 20 and 200
   listings counts, and the difference between 2,000 and 5,000 does not dominate.
4. Add the 2025 sales rank where it exists, as a linear 100-to-10 score over ranks 1 to 10.
5. Renormalise the weights per row, sort, and cut at 500.
6. Mark every row with the signals it has, and list the one-signal rows separately.

## The ranking

See `data/models/egypt-demand-500.json`. Each row carries the model, the make, the listing
count and its date, the 2025 sales rank where it exists, the score, and `signals_used`.

## The rows that rest on one signal

All rows except the ten 2025 sales-rank models rest on the marketplace count alone. That is
the honest state of a two-signal list: the second signal only covers the top ten. The list is
still usable for its purpose - it tells the owner which nameplates have real volume in Egypt
- but it is a volume ranking, not a desire ranking. Nothing here measures what young buyers
want, because that signal is the one that is missing.

## What would move it to three signals

- Google Trends per model through the browser, one query per model, for the top ~100 names.
  That is a bounded job, unlike 500.
- A licensed Egyptian sales dataset with per-model units (AMIC or a reseller), which would
  turn the sales signal from ten rows into all of them.
