# Search, hyphens and locale: three different things, kept apart

An Arabic search can come back empty for three unrelated reasons, and a report that mixes them
sends the fix to the wrong layer. This note separates them, says what has been measured and
where, and records what is still unproven.

## 1. The Arabic hyphen (the one this branch fixes)

Arabic names are stored the way the pages print them, with spaces: BMW is `بي ام دبليو`. A
shopper typing the same name on a keyboard that puts a hyphen between the words writes
`بي-ام-دبليو`. The folding in `apps/api/src/search/arabic-normalizer.ts` did not touch the
hyphen, so that arrived at the search as one token, a substring of nothing, and the list
answered nothing while the spaced form answered the whole list.

Observed on the baseline (`52f04d47`) by the reviewer against the deployed app:

- `بي-ام-دبليو` - zero results.
- `بي ام دبليو` - the same 39 ids in the API and on the web pages, across four pages
  (12+12+12+3), every response 200.

The fix is in the query folding and needs no migration, and it is deliberately narrow: a word
whose hyphens sit between Arabic letters is rewritten to the spaced form **only when that spaced
form is a name the synonym dictionary already knows**. `بي-ام-دبليو` becomes `بي ام دبليو` before
the dictionary walk, so it produces exactly the terms the spaced query produces - `bmw` and the
Arabic name - and nothing beside them. No extra term is searched, so no row can be added.

Everything else keeps the spelling it arrived with: a name the dictionary does not know, an
Arabic name that really carries a hyphen (`أكس-تريل`), and every Latin token. `Mercedes-Benz`,
`X-Trail` and `CR-V` are untouched on both sides, and `x trail` still does not find `X-Trail`.

`apps/api/test/search-hyphen.spec.ts` asserts this through `GET /vehicles`, the endpoint both
the list and the search page call: the hyphenated and spaced forms must return the same
non-empty ids and the same total, page by page, and the Latin cases must not widen.

## 2. The database's ctype (a property of the database, not of the request)

`pg_trgm` asks the database's ctype which characters are alphanumeric. On a database created
with `C` or `POSIX` it extracts no trigrams from Arabic, so `%` is false for every Arabic pair
and the fuzzy path is dead; nothing errors and the search falls back to substring matching. On
a UTF-8 locale (`C.utf8`, `en_US.utf8`) it extracts them.

Measured on this tree, on two databases created for it, holding the same rows with the same
ids, through `search_catalog(..., 'vehicles', 500)`:

| ctype    | `show_trgm('اكس-تريل')` | printed name | two-word misspelling | single-word misspelling | `X-Trail` |
| -------- | ----------------------- | ------------ | -------------------- | ----------------------- | --------- |
| `C`      | 0                       | 1 row        | 1 row                | 0 rows                  | 1 row     |
| `C.utf8` | 9                       | 1 row        | 1 row                | 1 row                   | 1 row     |

The printed name, the two-word misspelling and the English name return the same ids on both
databases; the single-word misspelling is the one case the ctype decides. This is why a
database created with the wrong ctype is a silent quality loss and not an error, and why it is
a separate question from anything about the request.

## 3. The locale a client asks in

- The web app does not send a locale to the API. `apps/web/src/lib/api.ts` sends only the
  trusted-source header (and only in a preview deployment); nothing sends `Accept-Language`.
- The API does not read one. `ListVehiclesDto` has no locale field, the validation pipe runs
  with `whitelist` and `forbidNonWhitelisted` (so `?locale=ar-EG` is refused with 400, not
  ignored), and the Arabic names come from `translations` with `locale_code = 'ar'` whatever
  the request says.
- The locales this tree declares: the `locales` table holds `ar` and `en`
  (`packages/db/migrations/0016_translations.sql`), and `apps/web/src/i18n/routing.ts` declares
  `['en', 'ar']` with `defaultLocale: 'en'`. `apps/web/src/i18n/request.ts` answers any other
  requested locale with the default. So `ar-EG` and `fr` are request forms the web layer maps
  to a declared locale; neither is a locale the catalogue stores anything under, and neither
  reaches the API.

## 4. Where it is checked

The harness is its own directory with its own config, so the admin console suite never scans it
(`apps/web/playwright.config.ts` has `testDir: './e2e'`; the harness is `apps/web/e2e-search-hyphen/`
with `apps/web/playwright.search-hyphen.config.ts`).

- `apps/web/e2e-search-hyphen/search-hyphen.spec.ts` - the pages and the API in one run:
  `/ar/search` and `/en/search`, four pages each, reading the card links the pages draw, with the
  `lang` attribute asserted, plus `GET /api/v1/vehicles` asked directly. The same file runs twice,
  on a checkout of the base commit and on this branch, with `SEARCH_HYPHEN_EXPECT` naming which
  (and refusing to run without it): baseline expects the hyphenated name to draw nothing and the
  spaced one to draw the 39; candidate expects both to draw the same 39. The two commits are named
  separately - `SEARCH_HYPHEN_CODE_SHA` is the code under test, `SEARCH_HYPHEN_HARNESS_SHA` is where
  the spec came from.
- `apps/api/test/search-hyphen.spec.ts` - the boundaries, in the api suite: the Latin hyphen, an
  unknown Arabic name, a single word the dictionary knows, and the request locale. It writes only
  after proving the database is the scratch one the suite created (`gap_api_test_…`), and its
  cleanup runs only when that proof passed.
- `packages/db/src/seed-search-hyphen-fixture.ts` - writes the 39 rows and one Mercedes-Benz control
  into the job's own database, after proving the job, the container, the network, the database and
  the role. Run it with `pnpm --filter @gap/db exec tsx src/seed-search-hyphen-fixture.ts`.
- `packages/db/src/verify-job-database.ts` - the same proof on its own, run before the first
  migration: `pnpm --filter @gap/db exec tsx src/verify-job-database.ts`. The order matters: the
  service container must be proven first; then the connection string is matched as a URL against
  this job's service, database, role and port before a socket is opened, and none of it is printed;
  then the address the server reports must be the container's own address on the job's network,
  exactly. That last check is not loopback: `inet_server_addr()` is the socket inside the container,
  so it reports the container's address even when the client dialled a published port on this
  machine.
- The two CI jobs run the harness by config name:
  `pnpm --filter @gap/web exec playwright test --config=playwright.search-hyphen.config.ts`.

## 5. What is proven, and what is not

Proven here: the ctype table in section 2, run on two databases created for it.

Not proven here: every test above. They cannot run in the environment this branch was written in - the pnpm store has `rxjs` without its `dist` tree, so the Nest app does not load, and the `jest` bin is a broken link - so they are written for CI and nothing in this branch claims they passed. The 39 ids are the reviewer's observation on the baseline, frozen in `apps/web/e2e/fixtures/bmw-39-ids.json` so the tests assert the exact set; no test asserts a count as the criterion.
