# Windows and Mac first-run checklist

> **خلاصة عربية:** قائمة تشغيل أولى على ويندوز وماك لم يجرّبها أحد بعد: أوامر PowerShell والطرفية خطوة بخطوة، وما يجب أن يعود به من ينفّذها.

Status: **NOT VERIFIED BY ROOK.** The whole stage was built and tested on Linux only
(headless Ubuntu). The commands below are the Windows/Mac equivalent of the README
first run; the owner (or anyone on those systems) should walk them and report back.

## Windows (PowerShell)

1. Install Node 22 LTS from https://nodejs.org/ (or `winget install OpenJS.NodeJS.LTS`).
2. `corepack enable` (run PowerShell as Administrator once) then `corepack prepare pnpm@10.9.0 --activate`.
3. Install Docker Desktop for Windows (WSL2 backend) OR any PostgreSQL 16 server.
4. `git clone <repo-url>` then `cd global-automotive-platform`.
5. `Copy-Item .env.example .env` then set `JWT_ACCESS_SECRET` in `.env`
   (generate: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`).
6. `pnpm install`
7. `docker compose up -d` (skip if using your own PostgreSQL; edit `DATABASE_URL` in `.env`).
8. Load the env for the db scripts (PowerShell equivalent of `set -a; . ./.env; set +a`):
   `Get-Content .env | ForEach-Object { if ($_ -match '^([^#=]+)=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process') } }`
9. `pnpm db:migrate:deploy` then `pnpm db:seed`.
10. `pnpm --filter @gap/api dev` and, in a second window, `pnpm --filter @gap/web dev`.
11. Open http://localhost:3000/ar and http://localhost:4000/health.
12. `pnpm doctor` any time to see what is missing.

## Mac

Same as the README first run verbatim (macOS ships a POSIX shell, so
`set -a; . ./.env; set +a` works as written). Docker Desktop for Mac or
`brew install postgresql@16` for the database.

## What to report back

- Any step whose output differs from the README.
- `pnpm doctor` output.
- Whether /ar renders right-to-left correctly in the browser you used.
