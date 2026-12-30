# R2: the object store the media layer can move to

Nothing here is wired. The API writes media to local disk today: `LocalDiskDriver` in
`apps/api/src/media/storage.ts`, whose own comment says an S3-compatible driver is an owner
decision, and no R2 or S3 code or credential exists in the application. This folder prepares that
step: the limits, the bucket layout, the rules an upload has to follow, and one script that copies
what the API already wrote.

## What the free tier gives (checked 2026-12-12)

Source: <https://developers.cloudflare.com/r2/pricing/>, read on 2026-12-12. These are
Cloudflare's numbers, not ours, and they can change.

| Item               | Free tier                 |
| ------------------ | ------------------------- |
| Storage            | 10 GB-month per month     |
| Class A operations | 1 million requests/month  |
| Class B operations | 10 million requests/month |
| Egress             | free                      |

Two details from the same page that matter before anyone plans around it:

- The free tier applies to **Standard** storage only. Infrequent Access has no free allowance and
  charges for retrieval.
- The pay-as-you-go Standard rate is changing from $0.015 to $0.0185 per GB-month on 2027-01-01.
  That does not change the free allowance, and it is the number to look at if the programme ever
  considers paying for storage. Today's rule is $0, so the plan is to stay inside the allowance.

What the allowance means in practice, in arithmetic rather than measurement: the API turns one
uploaded picture into four objects (the WebP original plus the 320, 768 and 1280 widths, from
`apps/api/src/media/image-processing.ts`), so at roughly 150 kB per object an uploaded picture is
about 600 kB, and 10 GB holds on the order of 16,000 of them. Writes are Class A (one per object),
reads are Class B. A preview does not come near either ceiling; a launch that serves pictures from
the bucket directly is the case worth measuring, and nothing here measures it.

## Bucket layout

One private bucket, `vision-media`. The keys are exactly the storage keys the API writes, so a
driver can `put(key, bytes)` without inventing a second scheme:

| Key                                     | What it holds                                                                     |
| --------------------------------------- | --------------------------------------------------------------------------------- |
| `media/<sha8>-<uuid>/original.webp`     | the re-encoded upload                                                             |
| `media/<sha8>-<uuid>/w320.webp`         | the 320 px width                                                                  |
| `media/<sha8>-<uuid>/w768.webp`         | the 768 px width                                                                  |
| `media/<sha8>-<uuid>/w1280.webp`        | the 1280 px width                                                                 |
| `evidence/<sha8>-<uuid>.pdf` or `.webp` | the licence proof a moderator uploaded                                            |
| `models/`                               | reserved, not written today: GLB and KTX2 if 3D assets leave the web app's folder |

Source: `apps/api/src/media/media-upload.service.ts:101-118` builds the keys, and `:146` and
`:182-185` write them. The `<sha8>-<uuid>` prefix is deliberate: identical bytes uploaded twice get
distinct rows and distinct keys, because `media_assets.storage_key` is unique, and the content hash
stays in the path and in `checksum_sha256` for provenance. Do not "deduplicate" by rewriting keys.

Access: the bucket stays private. Objects become readable only after a licence record exists and
the asset is published, which is what the licence gate in the repository enforces. `signedUrl` is
already part of the `StorageDriver` interface for anything that must be served before that. A
public base URL (`R2_PUBLIC_BASE_URL`) is for published assets only.

## Rules the upload script follows

- **No re-encoding.** The API already decoded, stripped metadata, re-encoded to WebP and produced
  the three widths. The script uploads the bytes it finds.
- **Content type from a fixed map.** An unknown extension is refused rather than guessed, so a
  file cannot land with the wrong type.
- **Cache control.** `public, max-age=31536000, immutable` under `media/`, because those keys never
  change; `private, no-store` under `evidence/`, because a licence proof is not public.
- **A sha256 on every object** (`x-amz-meta-sha256`). A re-run HEADs the object and skips it when
  the hash matches, so a second run costs Class B reads instead of Class A writes.
- **One PUT per object, no multipart.** Files above 100 MB are refused. Nothing the API writes
  comes near that: the upload limit is `MEDIA_MAX_BYTES`, 10 MB by default
  (`apps/api/src/config/env.ts`).
- **Dry run by default.** `--apply` is the only way to write. The script never prints a secret,
  and it refuses to start without the names it needs.

## Running it

```bash
# what would be uploaded, without touching the network or needing a credential
node --experimental-strip-types scripts/upload-to-r2.ts .media --offline

# what would change: HEADs each object, needs the four values below
node --experimental-strip-types scripts/upload-to-r2.ts .media

# upload
node --experimental-strip-types scripts/upload-to-r2.ts .media --apply
```

Node prints a `MODULE_TYPELESS_PACKAGE_JSON` warning on each run, because the root `package.json` has no `"type"` field and the script is written in ES module syntax. Node reparses the file and runs it; the warning is noise, and adding a `type` field to the root package to silence it would change how every package resolves.

Names it reads, all four required for anything but `--offline`: `R2_ACCOUNT_ID`,
`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`. Optional: `R2_PREFIX` (default empty,
because the keys already start with `media/` or `evidence/`), `R2_PUBLIC_BASE_URL` (printed in the
summary only, for a spot check in a browser). `.env.example` lists the names with placeholder
values; no application code reads them yet.

Exit codes: `0` everything uploaded or already there, `1` a failure (a refused file, a non-2xx
response, a missing name), `2` a usage error.

### Why there is no `@aws-sdk/client-s3`

It is not in the dependency tree (`pnpm-lock.yaml` has no `aws-sdk` entry). Adding a dependency so
that one script can run is a bigger decision than this branch should take on its own, and the S3
API over `fetch` needs about eighty lines of request signing. If the driver is ever wired into the
API, that is the moment to revisit it: the SDK would also bring retries, multipart upload and
credential refresh, and the script here is deliberately none of those.

### What the signing is, and what was not verified

The script signs each request with AWS Signature Version 4 against R2's S3 endpoint
(`https://<account-id>.r2.cloudflarestorage.com/<bucket>/<key>`, region `auto`, service `s3`), which
is the shape R2 documents for its S3 API.

**Not verified:** no request was signed against a live bucket, because this change creates no
account and holds no credential. `--self-test` prints the canonical request, the string to sign and
the signature for one fixed input, so the signing can be read against the specification by hand. If
the first real run answers `403` with `<Code>SignatureDoesNotMatch</Code>`, the response body is
printed in full: S3-compatible services echo the string to sign they computed, and the difference
between that and the printed one is the bug. Run `--offline`, then a dry run, then `--apply` on one
small object before running it over a whole directory.

## Owner steps

1. Create the Cloudflare account on the free plan, with the project's official Google account
   (`abdalrahmanashraf732009a15@gmail.com`). No agent creates an account.
2. Create the bucket `vision-media`, Standard storage class. Leave it private.
3. Create an API token limited to that bucket with Object Read and Write. Not a global key, and no
   token that can reach other buckets.
4. Put the four values in the environment. The secret goes through the vault link, never a file in
   the repository and never a chat message.
5. Run `--offline`, then a dry run, then `--apply`.
6. Wiring the driver into `apps/api` is a separate change and a separate decision: it changes where
   uploads are written, so it needs the owner's word and its own pull request.

## What is deliberately absent

- No account, bucket, token, credential or connection.
- No change to `apps/api`: the storage driver is still local disk.
- No CI job. Uploading from CI would need a stored secret, and there is none.
- No multipart upload, no object deletion, no lifecycle rules.

## Undoing this

Delete the objects or the bucket in the Cloudflare dashboard. Nothing in the repository changed, so
there is nothing to revert beyond this folder.
