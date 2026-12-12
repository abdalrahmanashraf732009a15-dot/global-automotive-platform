# ADR-0008: Images and 3D models are stored in Cloudflare R2, free tier

**Deciders:** the supervisor (storage choice); the owner creates the account and holds the credentials.
**Related:** ADR-0009 (the database stays on Neon; files do not go in it), ADR-0003 and ADR-0017 (what may be stored is decided by licence), ADR-0012 (the privacy policy has to name this processor).

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 7), on the owner's 15 decisions. The conversion rule in the order is excluded; see Consequences.

## Context

Pictures and `.glb` models cannot live in PostgreSQL on a 1 GB free tier, and they cannot stay in the git repository: `apps/web/public/models` already carries three LODs per model plus posters, and a catalogue of hundreds of vehicles with three pictures each would bloat every clone and every build.

R2's free tier is the reason it wins on the numbers: 10 GB of storage per month, 1,000,000 Class A operations, 10,000,000 Class B operations, and no egress fee. Egress is what makes image hosting expensive elsewhere; on the other candidates a picture-heavy catalogue would either exceed a free tier or start billing the owner, which the zero-budget rule forbids.

## Decision

1. **Cloudflare R2, one bucket `vision-assets`,** on the free tier. No paid plan, and no feature that requires one.
2. **A fixed key layout:** `cars/<variant-id>/{hero,interior,rear}`, `models-3d/<model-id>/{model.glb,thumbnail}`, `service-centers/<id>/{logo,cover}`. Keys are derived from the record id, so an upload is idempotent and a missing file is obvious.
3. **Uploads go through `scripts/upload-to-r2.ts`,** which reads the bucket and endpoint from the environment and sets a long cache lifetime on immutable objects.
4. **Credentials never enter the repository.** `R2_ACCOUNT_ID`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, `R2_BUCKET` and `R2_PUBLIC_URL` are environment names only; `.env.example` carries placeholders. This is order 005 §0.5 applied to this service.
5. **The bucket token is scoped to the bucket,** read and write, nothing account-wide.
6. **The file keeps its licence record in the database** (ADR-0003 for pictures, ADR-0017 for models). Storage does not decide what may be served.

## Consequences

- Storage cost stays at zero for the data the project actually has, and the no-egress property means serving more pictures does not create a bill.
- The bucket becomes a second thing to back up and to keep in sync with the database. A row that points at a missing key is a broken card, so an upload has to be able to fail visibly.
- **The order's optimisation rules say "Convert to WebP on upload (AVIF later)". That is not part of this decision.** The owner's constraint, restated in the annex to order 005, forbids converting any image to AVIF or WebP, and WP1.2 was cancelled for the same reason. Uploads therefore keep the format the source provided until the owner settles the image pipeline; a WebP step would contradict a standing owner constraint.
- Nothing moves in M0. This ADR records the destination and the utility; the existing repository-hosted pictures stay where they are until a migration is approved.
- The public URL is a project domain, not a Cloudflare one, and connecting it is owner work.

## What this ADR does not decide

- When existing pictures move from the repository to the bucket.
- Whether the bucket also holds the offsite database backup that the 2026-12-08 scope mentions (it names R2 or Backblaze B2; that choice is open).
- The image format policy, which is the owner's constraint and is unresolved.

## Source

Order 005 of 2026-12-12, §2 WP2.3 (bucket layout, free-tier limits, upload utility) and §3 WP3 row 7; the annex's restatement of the owner's constraint on image conversion. The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
