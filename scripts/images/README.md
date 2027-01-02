# Image sourcing pipeline (WP16)

Infrastructure for finding and storing car photographs that the project is allowed to use. Order
016 fixes the licence rule; this directory implements it.

Nothing here writes to the database or to the site. It answers one question for the catalogue: is
there a photograph of this car, under which licence, with which author credit, and are the bytes
real.

## Files

| File                               | What it does                                                                                             |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `license-validator.ts`             | The gate: allowed and rejected licences, `validateImageLicense`, `requireAttribution`, `attributionLine` |
| `wikimedia-client.ts`              | Wikimedia Commons search, licence filter applied before any download                                     |
| `pexels-client.ts`                 | Pexels search (`PEXELS_API_KEY`)                                                                         |
| `unsplash-client.ts`               | Unsplash search (`UNSPLASH_ACCESS_KEY`)                                                                  |
| `downloader.ts`                    | Download and verify: content type, container signature, header dimensions, byte ceiling, SHA-256         |
| `upload-to-r2.ts`                  | Store to Cloudflare R2 when configured, local directory otherwise                                        |
| `batch-image-manifest.ts`          | Validate a proposed Wikimedia attachment + market decision for batch rows; attaches nothing              |
| `validate-batch-image-manifest.ts` | Read-only CLI for the manifest validator (no network, download, database or write)                       |
| `tests/`                           | The gate's tests and the header parsers' tests                                                           |

## Licences

Allowed: CC0, CC-BY (attribution in the footer), Pexels License, Unsplash License.
Refused: CC-BY-SA, CC-BY-NC, CC-BY-ND, CC-BY-NC-SA, CC-BY-NC-ND, unknown, copyright.

The full table and the reasoning are in
[`docs/architecture/image-licensing.md`](../../docs/architecture/image-licensing.md).

## Sources

| Source            | Key required          | Licence served   | Notes                                                              |
| ----------------- | --------------------- | ---------------- | ------------------------------------------------------------------ |
| Wikimedia Commons | none                  | mixed, per file  | Mostly CC BY-SA in practice, so most results are filtered out      |
| Pexels            | `PEXELS_API_KEY`      | Pexels License   | No credit required; the photographer is still recorded             |
| Unsplash          | `UNSPLASH_ACCESS_KEY` | Unsplash License | The API terms ask a client to hit `links.download_location` on use |

Google Images and Pinterest are not sources here. A photograph from either has no licence we can
name, which makes it `unknown`, which the gate refuses.

## Storage

`resolveStorage()` reports which target is live:

- **R2**: set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, and
  optionally `R2_REGION` (default `auto`) and `R2_PUBLIC_BASE_URL`. The PUT is signed with SigV4
  using `node:crypto`, so no SDK is added.
- **Local**: with those four variables absent, objects go to `IMAGE_STORAGE_DIR` (default
  `var/images`). This is the fallback, and a report must say so rather than imply an upload.

The R2 path has not been exercised: no R2 credentials exist for this repository. The local path has
been exercised (WP16 sample, 10 files).

## Commands

```bash
pnpm test:images                     # the gate and the header parsers, no network
pnpm typecheck                       # includes scripts/images/tsconfig.json
```

The clients are libraries, not CLIs. A caller supplies the query, runs the results through the gate
(already done by the clients) and hands an accepted URL to `downloadImage`.

## Constraints this pipeline keeps

- No invented images, no generated car photographs passed off as a model's photo, no placeholder
  file that claims to be a car.
- No format conversion: the stored bytes are the downloaded bytes.
- No new dependency: `fetch` and `node:crypto` cover the HTTP, the hashing and the signing.
- Refusals are recorded with their reason, not silently dropped.
