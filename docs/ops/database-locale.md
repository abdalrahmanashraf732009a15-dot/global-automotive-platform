# Database encoding and locale (Arabic search depends on it)

The catalogue searches Arabic names two ways. `normalize_search` folds letter variants,
diacritics, case and a printed hyphen, and the query matches the result as a substring. Beside
it, the same query uses the `pg_trgm` `%` operator so a shopper's misspelling still finds the
car ("اكس ترييل" for "اكس-تريل", "كورلا" for "كورولا").

The second path is not a property of the code. It is a property of the database.

## What a database has to be created with

| Setting    | Required                                                        |
| ---------- | --------------------------------------------------------------- |
| Encoding   | `UTF8`                                                          |
| `datctype` | a UTF-8 locale: `en_US.utf8`, `C.utf8`, or another UTF-8 locale |
| Not        | `C`, `POSIX`, or any locale whose ctype is not UTF-8            |

`pg_trgm` asks the ctype locale which characters are alphanumeric before it splits text into
trigrams. Under a `C` or `POSIX` ctype the answer is "ASCII only", so an Arabic string produces
zero trigrams, `similarity()` is 0 for every Arabic pair, `%` is false for every Arabic pair,
and `show_trgm('اكس-تريل')` returns `{}`. The extension is installed, the function exists, the
API starts, the exact name still matches, and every misspelling silently returns nothing.

Creating the database explicitly, rather than inheriting the server default:

```sql
CREATE DATABASE gap_catalogue
  TEMPLATE template0
  ENCODING 'UTF8'
  LC_COLLATE 'C.utf8'
  LC_CTYPE 'C.utf8';
```

`en_US.utf8` is equally correct. What matters is the ctype being UTF-8, and that the locale
exists on the server (`locale -a`).

## How to check a database

```sql
SELECT datcollate, datctype, pg_encoding_to_char(encoding)
  FROM pg_database WHERE datname = current_database();

SELECT show_trgm('اكس-تريل');
-- a UTF-8 ctype: nine trigrams
-- C or POSIX:     {}
```

The same check, as behaviour rather than as a configuration reading, is a script and a CI
step:

```bash
pnpm --filter @gap/db test:search-locale
```

It fails when the database cannot extract Arabic trigrams, or when a documented misspelling
stops matching the printed name through `%`. The importer job runs it on every push, before it
builds the API, and `tools/ci/check-imported-catalogue.mjs` then proves the same thing over
HTTP through the real search endpoint.

## Changing it afterwards

The locale is fixed when the database is created. There is no `ALTER DATABASE` for
`LC_CTYPE`, and no in-place conversion: the fix is a new database created with the right
locale, the schema rebuilt by the migrations, and the data moved with `pg_dump`/`pg_restore`.
`docs/ops/backup-and-restore.md` covers the dump and restore, and
`docs/ops/database-migration-and-rollback.md` covers rebuilding the schema with the
migrations. Plan for the write window: the restore is not a rolling operation.

## Status

No production database is provisioned. There is no hosted database to point at, and this
document does not describe one: it is the requirement for whoever creates the first real
database, and the reason the CI check exists. The local `docker compose` service runs
`postgres:16-alpine`; whatever locale that image's `initdb` picks is worth reading back with
the query above before trusting fuzzy search on it, since it is not checked in CI.
