# Local setup from zero

> **خلاصة عربية:** إعداد محلي من الصفر على نسخة نظيفة: المتطلبات، وكل أمر قابل للنسخ، والمخرجات المتوقعة، وما تفعله عند الفشل.

Verified on a clean clone of `feat/s03-j7-assurance` (see the transcript in
`docs/ROOK-REPORT-S03.md`). Every command below is copy-pasteable. Times are from
that run on a Linux machine with Node 22.23.5 and pnpm 10.9.

## Requirements

- Node 22 (`node --version` -> v22.x)
- pnpm 10.9: `corepack enable`
- PostgreSQL 16, either Docker (`docker compose up -d`) or any PostgreSQL 16 server you already run
- Optional: Docker, only for the database. `pnpm doctor` checks your machine.

## Steps

```bash
git clone <repo-url> global-automotive-platform
cd global-automotive-platform
corepack enable
cp .env.example .env
# put a real secret in .env:
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
# paste the output as JWT_ACCESS_SECRET in .env
pnpm install --frozen-lockfile
```

Start PostgreSQL and load the environment:

```bash
docker compose up -d          # skip if you point DATABASE_URL at your own server
set -a; . ./.env; set +a
pnpm db:migrate:deploy        # expect: "Migrations complete!"
pnpm db:seed                  # expect: "seeded vehicles: 5" (or "seed skipped" on a re-run)
```

Start both apps (two terminals, both with the `.env` loaded):

```bash
pnpm --filter @gap/api dev    # http://localhost:4000
pnpm --filter @gap/web dev    # http://localhost:3000/ar and /en
```

## Expected output

| Check                         | Command                                                    | Expected                       |
| ----------------------------- | ---------------------------------------------------------- | ------------------------------ |
| API up                        | `curl -s localhost:4000/health`                            | `{"status":"ok",...}` with 200 |
| API docs                      | open `http://localhost:4000/docs`                          | Swagger UI, 16 operations      |
| Web AR                        | `curl -s -o /dev/null -w '%{http_code}' localhost:3000/ar` | `200`                          |
| Web EN                        | `curl -s -o /dev/null -w '%{http_code}' localhost:3000/en` | `200`                          |
| Cars list shows 5 seeded cars | open `/ar/cars`                                            | 5 cards                        |

## If something fails

| Symptom                              | Cause                                 | Fix                                                            |
| ------------------------------------ | ------------------------------------- | -------------------------------------------------------------- |
| `ECONNREFUSED 127.0.0.1:5432`        | PostgreSQL is not running             | `docker compose up -d`, then `docker compose ps` shows healthy |
| `JWT_ACCESS_SECRET` validation error | `.env` not loaded or secret too short | `set -a; . ./.env; set +a` in the same shell                   |
| API starts but web shows empty cars  | API not running or `API_URL` wrong    | check `curl localhost:4000/health`; `.env` has `API_URL`       |
| Port already in use                  | another process on 3000/4000          | `lsof -i :4000` and stop it, or change `API_PORT`              |
