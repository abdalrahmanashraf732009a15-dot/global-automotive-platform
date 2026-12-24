# Onboarding: day one

From an empty machine to a running site, a green check set, and a first pull request. Every command
below was run on a clean clone of `feat/vision-phase-a` (`22e8f110`) on 2026-12-15; the output quoted
is what that run printed. Where a step was verified in CI instead of on that machine, it says so.

Half a day, in this order:

| Step                                     | Time     |
| ---------------------------------------- | -------- |
| 1. Install the tools                     | 15 min   |
| 2. Clone and install the workspace       | 5 min    |
| 3. Write `.env`                          | 5 min    |
| 4. Create the database, migrate and seed | 10 min   |
| 5. Run both apps                         | 10 min   |
| 6. Create an account and sign in         | 5 min    |
| 7. Run the checks                        | 20 min   |
| 8. Read before you write                 | 45 min   |
| 9. Your first change                     | the rest |

## 1. Install the tools

You need:

- **Node 22** (`node --version` → `v22.x`). The repository pins `>=22` in `package.json`.
- **pnpm 10.9.0**, through corepack. Do not install pnpm globally; the version comes from the
  repository.
- **Git**.
- **PostgreSQL 16**, one of: Docker (`docker compose up -d`, the documented path) or any PostgreSQL
  16 server you already run. PostgreSQL 14 or 15 is not supported: the schema and the migration
  chain are tested against 16, and the backup test compares against `pg_dump` 16.
- Optional: **Redis 7** (`docker compose up -d` starts it). Redis is optional for browsing and required
  for signing in: while the rate-limit store is unreachable the API keeps serving public routes and logs
  `rate_limit_store_error` with policy `open`, but it closes `/auth/*` with
  `503 RATE_LIMIT_STORE_UNAVAILABLE` (`apps/api/src/common/throttle/store-error.ts`). Start Redis
  before step 6, or leave `REDIS_URL` unset so there is no store to fail.
- Optional: **Docker**, only for the database.

```bash
corepack enable
node --version        # v22.x
pnpm --version        # 10.9.0
```

The first `corepack enable` may download pnpm once; after that the repository's pinned version is
used inside the repository.

## 2. Clone and install

```bash
git clone https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform.git
cd global-automotive-platform
pnpm install --frozen-lockfile
```

Expected, on a warm pnpm store: `Progress: resolved 966, …` then `Done in 9.4s using pnpm v10.9.0`. A
cold store downloads about 966 packages and takes longer.

You will see this warning:

```
Ignored build scripts: @parcel/watcher, @scarf/scarf, @swc/core, argon2, esbuild.
Run "pnpm approve-builds" to pick which dependencies should be allowed to run scripts.
```

That is pnpm 10's default: dependency build scripts do not run unless approved. Leave it alone. The
native modules ship prebuilt binaries, the whole check set passes without those scripts, and
`pnpm approve-builds` is interactive and writes to your machine's pnpm config, not to the repository.
Only if a specific command fails on a native module should you revisit it.

## 3. Write `.env`

```bash
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Paste the printed value as `JWT_ACCESS_SECRET` in `.env`. The API refuses to start with a secret
shorter than 32 characters, and says so: `JWT_ACCESS_SECRET must be set to a random value of at
least 32 characters`. The command above prints 64. The other names in `.env.example`:

| Name                  | What it does                                                     |
| --------------------- | ---------------------------------------------------------------- |
| `DATABASE_URL`        | the database the API and the migrations use                      |
| `REDIS_URL`           | the rate-limit store; optional locally                           |
| `API_PORT`            | 4000                                                             |
| `WEB_ORIGIN`          | the web origin the API accepts (CORS and the refresh cookie)     |
| `NEXT_PUBLIC_API_URL` | the API base URL the browser sees                                |
| `JWT_ACCESS_SECRET`   | signs access tokens; at least 32 random characters               |
| `COOKIE_SECURE`       | `false` locally, because localhost is http                       |
| `TRUST_PROXY_HOPS`    | `0` locally; set it to the number of proxies in front of the API |

Load it into every shell that runs a command against the database or the apps:

```bash
set -a; . ./.env; set +a
```

## 4. Create the database, migrate and seed

With Docker:

```bash
docker compose up -d
docker compose ps        # postgres and redis, both healthy
```

Without Docker: point `DATABASE_URL` in `.env` at a PostgreSQL 16 server you already run, and create
the `gap_dev` database and the role the URL names.

Then:

```bash
set -a; . ./.env; set +a
pnpm db:migrate:deploy
```

Expected: the migrations print their SQL and end with `Migrations complete!`. That applies the 23
migration files on this branch: 0001–0016, 0018, 0019 and 0022–0026. (0017, 0020 and 0021 are
reserved and not written, so they stay gaps: the register working, not missing files. 0022 and 0023
came with WP21, 0024 with order 046 §6, 0025 with WP28 push notifications, 0026 with order 048.)

```bash
pnpm db:seed
```

Expected:

```
seeded vehicles: 5
reconciled pictures: 16
```

A second run says `seed skipped: vehicle_configurations is not empty` and then reports the same
counts. That is correct: the seed does not duplicate rows.

Check the machine before going further:

```bash
pnpm run doctor
```

Expected: `OK` for Node and pnpm, `WARN` for docker if you did not install it, `MISS` for `.env` only
if you skipped step 3, `UP` for PostgreSQL, and `DOWN` for Redis, API and Web until you start them.
The command exits 1 while anything is down; it is a checklist, not a gate.

Use `pnpm run doctor`, not `pnpm doctor`: pnpm has its own `doctor` command, which prints nothing
here and checks nothing in this repository.

## 5. Run both apps

Two terminals, both with `.env` loaded (`set -a; . ./.env; set +a`).

```bash
pnpm --filter @gap/api dev
```

Expected: the API logs a startup line, and:

```bash
curl -s localhost:4000/health
# {"status":"ok","database":"up","build":"dev","uptimeSeconds":6}
curl -s -o /dev/null -w '%{http_code}\n' localhost:4000/api/docs  # 200, Swagger UI
curl -s -o /dev/null -w '%{http_code}\n' localhost:4000/api/v1/vehicles  # 200
```

Without Redis the first public request logs `rate_limit_store_error` with `"policy":"open"` (sign-in
is the exception, see step 6). That is the
documented behaviour, not a failure.

```bash
pnpm --filter @gap/web dev
```

Expected: `next dev -p 3000`, then `GET /ar 200` on the first request. Check:

```bash
curl -s -o /dev/null -w '%{http_code}\n' localhost:3000/ar        # 200
curl -s -o /dev/null -w '%{http_code}\n' localhost:3000/en        # 200
curl -s -o /dev/null -w '%{http_code}\n' localhost:3000/ar/cars   # 200
```

Open `http://localhost:3000/ar` (Arabic, RTL, the default locale) and `/en`. If the pages render but
the car lists are empty, the web app cannot reach the API: check `API_URL` and `curl
localhost:4000/health`.

## 6. Create an account and sign in

Redis must be running for this step: sign-in is on `/auth/*`, which the rate limiter closes with a 503
when its store is unreachable (step 4 says how). Accounts are created by an admin command:

```bash
CREATE_USER_PASSWORD='choose-12-or-more-chars' \
  pnpm --filter @gap/api create-user -- you@example.com admin
```

Expected: `created user <uuid> with role admin`.

Sign in at `http://localhost:3000/ar/login` (the admin console's sign-in, not indexed and not linked
from the public navigation) and open `http://localhost:3000/ar/admin`.

On a throwaway database you can seed test users instead: `node apps/api/scripts/seed-test-users.mjs`
creates `admin@example.test`, `moderator@example.test` and two plain users, and prints their
passwords once. The script refuses a URL that does not look like a dev or test database. More detail:
[docs/ops/create-admin-user.md](ops/create-admin-user.md).

## 7. Run the checks

The gate you must pass before pushing:

```bash
pnpm verify
```

That is `lint`, `format:check`, `typecheck`, `test`, `check:contrast` (25 pairings), `check:licenses`
and `check:legal`. Measured on the clone: 69 seconds, all green.

The database and API suites need the database from step 4:

```bash
set -a; . ./.env; set +a
pnpm test:db                                   # constraint tests: 156/156 passed
pnpm --filter @gap/db test:mutations           # every disabled guard caught
pnpm db:rollback:test                          # up, down to 0 tables, up again: same fingerprint
pnpm --filter @gap/db test:seed                # 21 PASS lines
pnpm --filter @gap/api test                    # 29 suites, 284 passed, 1 skipped, 80% gate met
```

Two more that need a database and, for the second, `pg_dump` 16 on the machine:

```bash
pnpm validate:image-registry                   # the database and the picture registry agree
PG_DUMP=/path/to/pg16/bin/pg_dump PG_RESTORE=/path/to/pg16/bin/pg_restore \
  pnpm --filter @gap/db test:backup-restore    # dump, restore, identical fingerprint and content
```

`pg_dump` must be the same major version as the server. A `pg_dump` 14 against a PostgreSQL 16 server
refuses to run; that is the tool's rule, not this repository's.

What you do not need to run locally: the Playwright `Admin console e2e` job and the production web and
Storybook builds. They need a browser stack and a served build that CI provides; the local gate is
`pnpm verify` plus the database and API suites above.

## 8. Read before you write

In this order:

1. [ARCHITECTURE.md](../ARCHITECTURE.md): the pieces, the data flow, what fails closed.
2. [docs/architecture/decisions.md](architecture/decisions.md): D1–D13, with what enforces each one.
3. [docs/adr/README.md](adr/README.md): every decision record and where it lives.
4. [data/README.md](../data/README.md): the dataset's rules. "Every value has a source; `NULL` beats a
   guess" is the rule you will be judged on.
5. [docs/migrations-numbering.md](migrations-numbering.md): before you touch the schema.
6. [CONTRIBUTING.md](../CONTRIBUTING.md): branches, commits, the pull-request shape.

## 9. Your first change

```bash
git switch -c docs/your-name-first-fix feat/vision-phase-a
# change something small and real, then:
pnpm verify
git commit -m "docs: fix the command that no longer runs"
git push -u origin docs/your-name-first-fix
```

Then open a pull request against `feat/vision-phase-a` with the template in
[CONTRIBUTING.md](../CONTRIBUTING.md). Do not push to `main`, do not merge without `merge-approved`
on the exact head SHA, and do not change `.github/workflows/ci.yml`,
`apps/web/bundle-budget.json`, `.gate-config/bundle-budget-exceptions.yaml` or
`apps/web/scripts/axe.mjs` unless the work package is about them.

## Troubleshooting

| Symptom                                                       | Cause                                                 | Fix                                                                            |
| ------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------ |
| `ECONNREFUSED 127.0.0.1:5432`                                 | no database listening                                 | `docker compose up -d`, then `docker compose ps` shows healthy                 |
| `JWT_ACCESS_SECRET` validation error at start                 | `.env` not loaded, or the secret is short             | `set -a; . ./.env; set +a` in the same shell; at least 32 characters           |
| `pnpm doctor` prints nothing                                  | pnpm's own `doctor`, not this repository's            | `pnpm run doctor`                                                              |
| `pnpm run doctor` exits 1                                     | something it checks is down (often Redis, API or Web) | expected until those run; read the lines it prints                             |
| Web renders but lists are empty                               | the web app cannot reach the API                      | `curl localhost:4000/health`; check `API_URL` and `NEXT_PUBLIC_API_URL`        |
| `rate_limit_store_error … "policy":"open"` in the API log     | Redis is not running                                  | expected locally; start Redis if you are testing rate limits                   |
| Sign-in answers `503 RATE_LIMIT_STORE_UNAVAILABLE`            | `REDIS_URL` is set and Redis is not running           | `docker compose up -d` (starts Redis), or unset `REDIS_URL`                    |
| `pg_dump: error: server version: 16.x; pg_dump version: 14.x` | client and server majors differ                       | use `pg_dump` 16, or the Docker image's client                                 |
| `Ignored build scripts: … argon2 …`                           | pnpm 10 does not run dependency scripts by default    | expected; the checks pass without it                                           |
| Port already in use on 3000 or 4000                           | another process holds it                              | stop it, or change `API_PORT` and the web port together                        |
| A migration fails half way                                    | the database is in a partial state                    | `pnpm db:rollback:test` on a scratch database; never edit an applied migration |

## How this page was verified

- 2026-12-15, clean clone of `feat/vision-phase-a` at `22e8f110`, Node 22.24.0, pnpm 10.9.0,
  PostgreSQL 16.4 (a local server, not the Docker image), Linux.
- Verified on that machine: install, `.env`, migrate, seed, `pnpm run doctor`, both dev servers with
  the HTTP checks above, `create-user`, `pnpm verify`, the database suites, the API suite, the image
  registry validation, and the backup and restore test with `pg_dump` 16.16.
- Verified in CI, not on that machine: the Docker Compose path (`docker compose` job), the production
  web build and Storybook build (`Web build + Storybook build` job), the ingestion against live NHTSA
  vPIC (`Data CI`). The runs are on the pull requests that touch those files; the base commit's run is 49640596646.
