# Windows and Mac first-run checklist

Status: **NOT RUN ON WINDOWS OR MAC.** Everything in this project has been built and tested on Linux
(headless Ubuntu). This document is written so that someone with a Windows or a Mac machine can run
it step by step and compare each output to what is printed here.

Three kinds of expected output are marked:

- **MEASURED** — captured on this Linux box on 2026-12-06. The string is what the tool prints, and it
  is the same string on any platform unless noted.
- **SHAPE** — the exact wording differs between platforms or versions; what matters is the property
  stated, and the step says which property.
- **NOT MEASURED HERE** — nobody has run it on Windows or Mac yet. Say what you saw when you do.

Run every command from the repository root unless the step says otherwise.

## Step 0 — what you need before starting

Node 22 LTS, pnpm 10.9.0, git, and either Docker or a PostgreSQL 16 server. No other global tool.

## Windows (PowerShell)

**1. Install Node 22 LTS.**

```powershell
winget install OpenJS.NodeJS.LTS
```

Then open a **new** window so `PATH` is reloaded, and check:

```powershell
node -v
```

Expected: **SHAPE** — `v22.` followed by the patch version. MEASURED equivalent on Linux:
`v22.23.5`. Any `v22.x.y` is fine; `v20` or `v24` is not, and `pnpm doctor` will say so.

**2. Enable pnpm.**

```powershell
corepack enable
corepack prepare pnpm@10.9.0 --activate
pnpm -v
```

Expected: **MEASURED** — `10.9.0`. Anything else means the second command did not take effect.

**3. Install the database.** Either Docker Desktop for Windows with the WSL2 backend, or PostgreSQL 16
installed natively. With Docker, `docker --version` must print a version; with a native install, the
service must be running before step 7.

**4. Clone.**

```powershell
git clone https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform.git
cd global-automotive-platform
```

Expected: **SHAPE** — `Cloning into 'global-automotive-platform'...` and a final line about resolving
deltas. `git log -1 --format=%h` then prints a short hash.

**5. Create `.env` and set the JWT secret.**

```powershell
Copy-Item .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Expected: **SHAPE** — one line of 64 characters of base64url (letters, digits, `-`, `_`), no spaces.
Paste it after `JWT_ACCESS_SECRET=` in `.env`.

**6. Install dependencies.**

```powershell
pnpm install
```

Expected: **SHAPE** — `Scope: all 7 workspace projects` near the top and `Done in` with a time near
the end. Warnings about peer dependencies are normal. An `ERR_PNPM_` line is not.

**7. Start the database.**

```powershell
docker compose up -d
docker compose ps
```

Expected: **SHAPE** — two services listed, `postgres` and `redis`, both with state `running` (Docker
Desktop prints a `healthy` column for postgres once its healthcheck passes, which takes a few
seconds). If you are using your own PostgreSQL instead, skip this step and set `DATABASE_URL` in
`.env` to point at it.

**8. Load `.env` into the PowerShell session.**

```powershell
Get-Content .env | ForEach-Object { if ($_ -match '^([^#=]+)=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process') } }
```

Expected: **SHAPE** — no output at all. To confirm it worked:

```powershell
$env:DATABASE_URL
```

Expected: **SHAPE** — the value from `.env`, starting `postgresql://`.

**9. Migrate and seed.**

```powershell
pnpm db:migrate:deploy
```

Expected: **MEASURED** — on a database with nothing applied yet, the migration runner applies each
migration and ends with:

```
Migrations complete!
```

On a database that is already up to date it prints `No migrations to run!` and then
`Migrations complete!`, and lines of the form `Can't determine timestamp for 0004` are normal on
either path.

```powershell
pnpm db:seed
```

Expected: **SHAPE** — a final line reporting how many rows were written. If it prints an error about
a duplicate key, the database was already seeded and step 9 can be skipped.

**10. Start the two dev servers**, in two separate windows, from the repository root:

```powershell
pnpm --filter @gap/api dev
```

```powershell
pnpm --filter @gap/web dev
```

Expected: **SHAPE** — the API prints a Nest banner and a line saying the application started; the web
server prints `Ready in` with a time and `Local: http://localhost:3000`.

**11a. The API.**

```powershell
curl.exe -s http://localhost:4000/health
```

Expected: **MEASURED** — one JSON object. Captured here verbatim:

```
{"status":"ok","database":"up","build":"777a1921ca709c9ebfa08ba858075962e30c8a14","uptimeSeconds":512}
```

`build` is the commit the API was built from and `uptimeSeconds` counts up, so those two values differ
on your machine; `"status":"ok"` and `"database":"up"` are the parts that must match.

**11b. The web server.**

```powershell
curl.exe -s -o NUL -w "%{http_code}`n" http://localhost:3000/ar
```

Expected: **MEASURED** — `200`, on a line by itself.

**12. Anything missing, ask the machine.**

```powershell
pnpm doctor
```

Expected: **MEASURED** — eight lines, each starting `OK`, `WARN`, `MISS`, `UP` or `DOWN`. On a
healthy machine after step 10 they read:

```
OK    Node v22.x.y - >= 22
OK    pnpm 10.9.0 - present
OK    docker - optional: install Docker ...
MISS  .env - ...
UP    PostgreSQL :5432 - reachable
UP    Redis :6379 - reachable
UP    API :4000 - reachable
UP    Web :3000 - reachable
```

The prefixes are the point: `UP` and `OK` are good, `MISS` and `DOWN` name the fix in the same line.

Two cases, so you can tell a broken setup from an unusual one:

- **PostgreSQL on its default port and `.env` present (the normal case).** All eight lines read `OK`
  or `UP`, and the command exits `0`. If any line reads `MISS` or `DOWN`, that line names the fix.
- **PostgreSQL somewhere other than 5432 (an unusual setup, not a broken one).** The command exits
  `1` and prints `MISS .env` and `DOWN PostgreSQL :5432` even when the app is running fine, because
  the check looks only at the default port. That is exactly what this Linux box prints, with its
  database on another port and the API and web servers up — captured here verbatim:

  ```
  OK    Node v22.23.5 - >= 22
  OK    pnpm 10.9.0 - present
  WARN  docker - optional: install Docker for the one-command database, or use any PostgreSQL 16
  MISS  .env - cp .env.example .env and set JWT_ACCESS_SECRET
  DOWN  PostgreSQL :5432 - not reachable
  DOWN  Redis :6379 - not reachable
  UP    API :4000 - reachable
  UP    Web :3000 - reachable
  ```

  If your output looks like that while steps 10 and 11 work, nothing is broken: `UP API` and
  `UP Web` are the evidence that the app is running.

## Mac

Every command is the same as the Windows steps with two differences: the shell is POSIX, so `.env` is
loaded with

```sh
set -a; . ./.env; set +a
```

instead of step 8's PowerShell one-liner, and the database comes from `brew install postgresql@16`
plus `brew services start postgresql@16` or from Docker Desktop for Mac. Steps 1, 2, 4, 5, 6, 9, 10,
11 and 12 are identical, and the expected outputs are the same strings.

## What to report back

- The output of `pnpm doctor`, pasted whole.
- Any step whose output did not match the expected output above, with what it printed instead.
- Whether `/ar` renders right-to-left in the browser you used, and which browser.
- `node -v` and `pnpm -v` on the machine you ran it on, so the version line in this document stops
  being a guess.
