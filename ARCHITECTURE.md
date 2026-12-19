# Architecture

How the platform is put together, where each piece lives, and which rules hold it together. The
decisions behind the rules are in [docs/architecture/decisions.md](docs/architecture/decisions.md)
and [docs/adr/](docs/adr/README.md); this file is the map, not the argument.

## In one paragraph

A pnpm monorepo. `apps/web` is a Next.js 15 app that renders Arabic first (RTL) and English from
`next-intl` messages; its server components read the catalogue from the NestJS API in `apps/api`,
and read one thing directly from PostgreSQL: which pictures a page may show. The API is a set of
NestJS modules over `pg` with typed raw SQL, and PostgreSQL 16 is the only source of catalogue facts.
`packages/db` owns the schema (raw-SQL migrations with Up and Down blocks: 0001–0016, 0018, 0019 and 0022–0025;
0017, 0020 and 0021 are reserved and not written), the seed, and
the tests that keep the schema's guards honest. Data enters through two paths, both of which refuse a
value without a citable source: the committed dataset under `data/` (Python gates) and the ingestion
pipeline from NHTSA vPIC (TypeScript gates). Every asset carries a licence record, and the database
refuses to display a picture on a licence the platform cannot honour. Both apps refuse to run in
public mode until an explicit flag says the licensed assets are in place.

## The pieces

```mermaid
flowchart LR
  subgraph sources["Sources (cited, never guessed)"]
    V["NHTSA vPIC API<br/>public domain"]
    B["Official brand pages<br/>per market"]
    W["Wikimedia Commons<br/>licence metadata only"]
  end

  subgraph datawork["Data work (CI-gated)"]
    ING["scripts/ingestion<br/>ingest-nhtsa.ts"]
    DS["data/vehicles/*.json<br/>tools/dataset export + gates"]
    MIG["packages/db/migrations<br/>0001-0016, 0018, 0019, 0022-0025 raw SQL"]
    SEED["packages/db/seed<br/>5 vehicles + image registry"]
  end

  DB[("PostgreSQL 16<br/>only read source for facts")]
  API["apps/api (NestJS 11)<br/>raw SQL over pg"]
  WEB["apps/web (Next.js 15)<br/>AR/EN server components"]
  SNAP["apps/web/src/data/cars-pass.json<br/>committed catalogue snapshot"]
  ASSETS["apps/web/public/models<br/>GLB + KTX2, LOD policy"]
  BROWSER["Browser<br/>AR RTL default, EN mirror"]

  V --> ING
  B --> DS
  W -.->|licence check only| DS
  ING -->|unverified rows| DB
  DS -->|import-cars-pass.mjs| DB
  DS --> SNAP
  MIG --> DB
  SEED --> DB
  DB --> API
  DB -->|image display state, order 027| WEB
  SNAP --> WEB
  API -->|HTTP, API_URL| WEB
  ASSETS --> WEB
  WEB --> BROWSER
```

The dotted edge is deliberate: Wikimedia Commons is read for licence metadata, and no image is
copied from it, because an image needs an `asset_licenses` row a person verified.

## Data flow

### 1. Facts enter (write paths)

- **The committed dataset.** One JSON per model under `data/vehicles/<make>/<model>.json`, each field
  carrying its own `source_url`, `retrieved_at` and `evidence`. `tools/dataset/` exports it
  (`export.py` → `data/export/*.json` and `*.csv`), and gates it: `validate.py` (schema and
  baseline), `invariants.py` (every value has a source, totals match), `quality.py` (provable
  contradictions), `rowcounts.py` (counts add up), `dedupe.py` (provenance). The `dataset` CI job runs
  all of them, and fails if `export.py` does not reproduce the committed files byte for byte.
- **The ingestion pipeline.** `scripts/ingestion/ingest-nhtsa.ts` reads NHTSA vPIC and writes
  `unverified` rows through a source registry, so every row resolves to a `data_sources` row with a
  non-null URL. It never writes `verification_status`, never invents a column the source does not
  carry, and never publishes a model. `validate-data.ts` fails a row that claims to be verified
  without a `verified_by` user id and a `verified_at`.
- **The schema.** `packages/db/migrations` holds the schema as raw SQL. A new number comes from the
  register in [docs/migrations-numbering.md](docs/migrations-numbering.md), the migration has an Up
  and a Down block, and `pnpm db:rollback:test` proves the pair returns the same schema fingerprint.
- **The seed.** `packages/db/seed` loads five vehicles with their manufacturer source links, and
  reconciles the picture registry (`apps/web/src/data/image-display.json`) into `media_assets`.
  `pnpm validate:image-registry` fails when the registry and the database disagree.

### 2. Facts become verified

A record becomes `verified` only through `fn_approve_verified`, with a reviewer, a date, a reason
and a confidence of 90–100. `verification_audit` is append-only: a correction is a new row, and
`UPDATE`, `DELETE` and `TRUNCATE` are refused by triggers. `app.actor` is an annotation, never an
identity. See decisions D3 and D4.

### 3. A page reads

- **Through the API.** `apps/web/src/lib/api.ts` calls the API over HTTP (`API_URL`, 5 s timeout, `API_TIMEOUT_MS = 5000`):
  vehicle list and detail, search, currency, contact, auth, builds, studio presets. The API's services
  run typed raw SQL over `pg`; there is no ORM and no second datastore.
- **Through the database, once.** `apps/web/src/lib/image-display-db.ts` reads `media_assets`
  directly in a server component, because the database is the source of truth for what a page may
  display (order 027). It fails closed: no `DATABASE_URL`, or an unreachable database, means an empty
  state and a placeholder picture, never an unverified one.
- **Through the committed snapshot.** `apps/web/src/lib/catalogue.ts` reads
  `apps/web/src/data/cars-pass.json` and drops the records the file marks `catalogue_eligible:
false`. The car detail page resolves an id through the snapshot first and the API second, because
  the catalogue band links the snapshot's ids while older links point at API records.

### 4. Media and licences

An upload is re-encoded by the API (`sharp`: WebP at 320, 768 and 1280, metadata stripped), which is
a derivative, which is why ShareAlike is refused outright. `trg_media_display_guard` and
`license_is_approved()` refuse `display_status = 'displayed'` without an approved licence and a named
verifier; the licence types themselves are enforced by migration 0018's check constraint and
`tools/licenses/license-policy-2d.json` and `tools/licenses/license-policy-3d.json` (order 068 §4: CC-BY-SA allowed for 3D, refused for 2D). `pnpm check:licenses`, `pnpm audit:licenses`,
`pnpm validate:licenses` and the licence sweep against the migrated database are the four
enforcement places.

### 5. The 3D studio

GLB and KTX2 assets live in `apps/web/public/models` with a manifest
(`apps/web/public/models/asset_manifest.json`) that CI regenerates and diffs, so a model on disk
without a manifest entry fails the build. three.js loads them client-side; the LOD policy
(`apps/web/src/lib/lod-policy.ts`) decides which level a device gets. A demo-grade model may not be
published (`scripts/lint-demo-grade.sh` plus a test), and a placeholder is labelled PLACEHOLDER.

## Phase boundary

Two phases, enforced in both apps: `apps/api/src/config/phase.ts` and
`apps/web/scripts/check-phase.mjs`. In `private` the apps run only on localhost origins. Moving to
`public` requires `GAP_LICENSED_ASSETS_CONFIRMED=true` and https, non-localhost origins, and the
gate refuses the build or the start with a message naming what is missing. The web gate runs before
`next build` and before `next start`, so a public deploy cannot happen by forgetting a flag.

## Runtime

| Process    | Port | Started by                        | Notes                                                                                    |
| ---------- | ---- | --------------------------------- | ---------------------------------------------------------------------------------------- |
| Web        | 3000 | `pnpm --filter @gap/web dev`      | `/ar` (default, RTL) and `/en`                                                           |
| API        | 4000 | `pnpm --filter @gap/api dev`      | `/health`, `/api/docs` (Swagger UI), `/api/docs-json`, `/vehicles`, …                    |
| PostgreSQL | 5432 | `docker compose up -d`            | PostgreSQL 16; any PG 16 server works                                                    |
| Redis      | 6379 | `docker compose up -d`            | optional for browsing: store errors are open on public routes, closed (503) on `/auth/*` |
| Storybook  | 6006 | `pnpm --filter @gap/ui storybook` | AR and EN stories                                                                        |

## What fails closed, and what does not

| Behaviour                                       | Direction                                                                       | Where                                                                   |
| ----------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| A picture without an approved licence           | refused                                                                         | `trg_media_display_guard`, `license_is_approved()`                      |
| A page whose database is unreachable            | placeholder, not the picture                                                    | `image-display-db.ts`                                                   |
| A public build without the licensed-assets flag | build/start refused                                                             | `check-phase.mjs`, `phase.ts`                                           |
| A verified row without a reviewer               | refused                                                                         | `vdv_require_approval`, `fn_approve_verified`                           |
| A row with no source                            | refused                                                                         | `data_sources.url NOT NULL`, the ingestion registry, `validate-data.ts` |
| The rate-limit store (Redis) down               | route-aware: public routes keep serving (`open`, logged), `/auth/*` answers 503 | `store-error.ts`, `throttle.guard.ts`                                   |

That row is a deliberate trade: availability wins on public pages, brute-force protection wins on
credentials. Do not copy either half into a new subsystem without deciding it again.

## Where to go next

- The decisions and their evidence: [docs/architecture/decisions.md](docs/architecture/decisions.md).
- Every decision record in the repository: [docs/adr/README.md](docs/adr/README.md).
- The schema: [docs/architecture/data-dictionary.md](docs/architecture/data-dictionary.md) and
  `docs/erd/`.
- The data rules: [data/README.md](data/README.md), [scripts/ingestion/README.md](scripts/ingestion/README.md).
- The gates: [.github/workflows/ci.yml](.github/workflows/ci.yml) and
  [.gate-config/merge-ready-criteria.yaml](.gate-config/merge-ready-criteria.yaml).
- Getting a machine to run it: [docs/ONBOARDING.md](docs/ONBOARDING.md).
