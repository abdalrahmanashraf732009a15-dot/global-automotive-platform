# Onboarding — your first week on VISION

> **خلاصة عربية:** ست خطوات لأي مطور أو مسؤول جديد: افهم المشروع، اقرأ القيود، جهّز بيئتك، افهم الحالة الحقيقية، اختار مهمة، وبعدين ابعت PR. كل خطوة بتقولك تقرا إيه وتشغّل إيه وإزاي تعرف إنك خلّصتها.

Six steps, in order. Each one names what to read, what to run, and how you know you are done. Do not skip step 2: the rules in it are the reason the project exists in its current shape.

## 1. Understand what the project is

Read `README.md` first, then `docs/architecture.md`.

VISION is a car-customisation platform in Arabic and English: a catalogue of real cars with a source recorded for every value, a 3D studio, and a marketplace direction that is not built. It is a private demo on a zero budget. The owner is عبدالرحمن اشرف; the project manager (المسؤول) writes the staged orders, and a reviewer has checked engineering work in earlier stages.

**Done when** you can say in two sentences what the site does today, what it does not do, and who decides whether it ships.

## 2. Read the constraints before you touch anything

Read `CONTRIBUTING.md`, `SECURITY.md`, and the "Hard rules" section of `README.md`. Then `docs/decisions.md` for the decisions already taken.

The rules that will change how you work:

- Free tiers only. No purchase, no subscription, no bought model.
- Nothing merges to `main` and nothing deploys without the owner's explicit word. Not a merge, not a tag, not a preview publish, not a migration on a shared database.
- No secret in any file. `.env` is ignored; `.env.example` carries names only.
- A number is measured or labelled PROPOSED / EMULATED / NOT MEASURED. Never plausible-looking.
- Every data value carries its source URL, retrieval date and quoted evidence. Unknown stays empty.
- Do not claim something works unless you ran it, and put the command and output in the PR.

**Done when** you can name the two actions you are not allowed to take, and what you do instead (open a PR, report, ask).

## 3. Prepare your environment

Follow the quick start in `README.md`. In short:

```bash
corepack enable
cp .env.example .env      # then put a real JWT_ACCESS_SECRET in it
pnpm install
docker compose up -d
set -a; . ./.env; set +a
pnpm db:migrate:deploy
pnpm db:seed
pnpm --filter @gap/api dev     # :4000, Swagger at /docs
pnpm --filter @gap/web dev     # :3000/ar and /en
```

No Docker? `node scripts/dev-db.mjs` gives you an in-process PostgreSQL on port 55432 and the same commands work against it.

**Done when** `curl -s localhost:4000/health` answers ok, `localhost:3000/ar` returns 200, and the four fast gates pass: `pnpm check:bidi`, `pnpm check:contrast`, `pnpm check:licenses`, `pnpm typecheck`.

If something in this step does not match what you see, that is a bug in the docs: fix it in the same PR that taught you the difference.

## 4. Learn the real state, not the intended one

Read, in this order:

1. The "Current state, in numbers" table in `README.md` — and re-measure one row of it yourself so you know how it was measured.
2. `docs/management/IMPLEMENTATION_STATUS.md` — every component classified as IMPLEMENTED, PARTIALLY IMPLEMENTED, DATABASE ONLY, PROTOTYPE, NOT IMPLEMENTED or UNVERIFIED, with the evidence for the classification.
3. `docs/reports/VISION-REVIEW.md` — the latest state of the catalogue, the data and the picture decision.
4. `docs/management/TECHNICAL_RISKS.md` and `docs/management/PR_BACKLOG_REGISTER.md` — what is known to be fragile and what is open.

The shape of the system today: the catalogue shows 111 of 152 records with 0 pictures, the API serves them from PostgreSQL, four pages render from the shipped snapshot, the marketplace and parts modules are empty shells, and the build write path exists only as tables.

**Done when** you can tell a built thing from a table, and you can name one thing that looks finished and is not.

## 5. Pick a task

Work comes from the owner's staged orders (relayed by the project manager), from the blocked list in `README.md`, or from the open pull requests. Before you start:

- **Check the branch does not already exist.** `git ls-remote --heads origin | grep <your-topic>`. Two people on one topic produce two migrations with one number.
- **Read the order's exact words.** Orders are quoted, not paraphrased; a detail dropped in a summary is still required.
- **Decide what would prove it is done** before you write code: a command and its output, a measured screenshot, a test that fails without your change.
- **If it needs the owner's decision, ask once and keep working.** Record the open decision in the PR, continue with the parts that do not depend on it, and never guess a value he owns.

Branch naming follows what is already there: `feat/…`, `fix/…`, `docs/…`, `chore/…`, `ci/…`.

**Done when** you have one branch, one purpose, and a sentence that says how you will prove it.

## 6. Before you send the PR

Run the seven gates from `README.md` (or the four fast ones plus `pnpm verify`, `pnpm test:db`, `pnpm build`), then read `docs/runbook.md` → "Before any PR".

The PR body carries: what changed and why, the commands you ran with their output, the screenshots for any UI change at 390/768/1440 in Arabic and English, and anything you could not verify. A PR that says "not verified" is worth more than one that implies it was.

**Done when** CI is green on your exact head, the PR names its base branch, and you have not merged anything.
