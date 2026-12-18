# Order 069 — the page snapshots live outside the repository

**The snapshots are out of the tree, for good.** The repository carries the catalogue, the
manifest that names each page and the line every fact came from, and nothing else. The page
text itself is held by the owner, outside the repository, addressed by its hash.

## What the manifest keeps

`data/egypt/sources.json` has one record per page read, and it keeps exactly what makes a row
checkable without the page:

| Field                              | What it is                                                          |
| ---------------------------------- | ------------------------------------------------------------------- |
| `url`                              | the address the page was read from                                  |
| `retrieved_at`                     | the day it was read (`YYYY-MM-DD`)                                  |
| `snapshot_sha256`                  | the hash of the page text that was read — the identity of the bytes |
| `snapshot_bytes`, `snapshot_lines` | its size, so a line number can be proved in range                   |
| `archive`                          | where that text is kept, outside the tree                           |
| `terms`                            | the licence reading for the page, with the day it was checked       |

`data/egypt/models/<brand>.json` keeps the facts and nothing else: `name`, `slug`,
`body_style`, `source_id`, `evidence_kind` and `evidence_line` — the line of the archived page
the name was read from. No text, no image, no logo, no price.

## Where the snapshots are

They are held by the owner outside the repository, one file per source, named in the manifest's
`archive` field (`egypt-snapshots-<date>/<source_id>.txt`). Each file is identified by the
`snapshot_sha256` in the manifest, so a copy can be checked against the record that cites it:
hash the file, compare, and the evidence line means what it says. Nothing in the build, the
tests or the site reads them; they are re-check evidence, not runtime data.

## What that did to the tree

`data/` in #255 went from **61 MB to 8.9 MB** (9,372,701 bytes across 147 files as the branch
stands) after **480 renders** were removed. The removed copies were verified against the archive
on HF before they left the branch: every one of them was matched to its `sha256`, so what was
deleted is what the archive holds. The catalogue branch's own `data/` is **2.4 MB** (86 files),
all of it manifest, model files and 3D candidate metadata.

## Known limitation

```
known limitation: closed PR diffs retain historical content
```

A closed or merged pull request keeps its diff, and that diff still contains whatever the branch
carried at the time — including page text that has since left the tree. This is a GitHub
limitation, not a decision of ours: the repository's current tree is clean, and the history of
another branch is not ours to rewrite.

Order 069 also rules out the only thing that could reach those diffs: **`git filter-branch` and
any other history rewrite are banned**, and so is a force push to `main` or to
`feat/vision-phase-a`. So the closed diffs stay as they are, and this note is the record of it
rather than a promise to clean them up.

## What this does not change

- The dataset: 301 models, 47 brands, 79 sources, each row citing a page and a line.
- The validator: `pnpm validate:catalog` still reads the manifest and the model files, still
  refuses a line past the end of the page, and still passes with the text out of the tree.
- The evidence standard: a row is checkable because the manifest names the page, the day, the
  hash and the line — not because the page text sits in the repository.
