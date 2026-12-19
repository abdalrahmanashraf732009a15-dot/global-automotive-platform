# 3D-sourcing scripts

These are the repository-side helpers for the model-sourcing pipeline. They exist because
the pipeline's state file was being written by a local script that lived outside the
repository, and that script stored the provider's **pre-signed download URL** in the file.
A pre-signed URL is a credential: an access-key id, a signature and a temporary session
token, valid for under an hour. Committed to git, it outlives its session by months and
sits in the history of a public repository for good.

## The rule

**The state file keeps the provider's asset id, never the link.**

- `cars.<carId>.sizes.<uid>` — the key **is** the model uid; the value is measurements
  (`size`, `triangles`), numbers only.
- `cars.<carId>.candidates[].url` — the public model page (`https://sketchfab.com/models/<uid>`).
  That is an attribution link, not a credential, and it is allowed.
- A download URL is requested when the bytes are needed, used once, and never written down.

## Files

| File | What it is for |
| --- | --- |
| `state.mjs` | `findSignedUrls`, `assertNoSignedUrls`, `stripQuery`, `recordSize`, `saveState`. The sanctioned way to write the state. |
| `sanitise-state.mjs` | One-shot repair for a state file that already carries URLs. Drops `url` from `sizes` entries, canonicalises any other signed URL, refuses to write while one survives. |

## Using it

```bash
# report what a state file is carrying, without changing it
node scripts/3d-sourcing/sanitise-state.mjs path/to/state.json

# apply the repair
node scripts/3d-sourcing/sanitise-state.mjs path/to/state.json --write
```

In the sourcing code:

```js
import { recordSize, saveState } from '../../scripts/3d-sourcing/state.mjs';

// after downloading and measuring, keep the uid and the numbers — not the URL
recordSize(state, carId, uid, { size: bytes, triangles });
saveState(STATE_PATH, state); // throws if anything credential-shaped is still in there
```

## What this does not do

Deleting a `url` from a file does not remove the copies already in git history. That is a
separate containment decision (branch deletion, repository visibility), and it is the
owner's. The scan in `.github/workflows/secret-scan.yml` stops the next one from being
committed; this directory stops the pipeline from producing one.
