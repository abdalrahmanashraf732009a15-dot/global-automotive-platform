/**
 * Arabic fuzzy search is a property of the database, not of the code.
 *
 * The list search in apps/api matches an Arabic name two ways: a substring after
 * normalize_search, and the pg_trgm `%` operator for the misspellings a substring cannot
 * catch ("اكس ترييل" for "اكس-تريل"). The second path only exists if the server's ctype
 * locale knows the Arabic letters: pg_trgm asks the locale which characters are
 * alphanumeric, and under a C or POSIX ctype it answers "none of them", so show_trgm
 * returns {} for every Arabic string and `%` is false for every Arabic pair. Nothing
 * errors. The search quietly degrades to substring-only and a shopper's typo stops
 * finding the car.
 *
 * This asserts the capability on the database DATABASE_URL points at, so a database
 * created with the wrong locale fails here instead of in front of a shopper. It asserts
 * behaviour (trigrams extracted, and the operator matching a misspelling the substring
 * path cannot match), never the presence of the extension or of the similarity function:
 * both of those are true on a C-locale database where the fuzzy path is dead.
 *
 * Run: pnpm --filter @gap/db test:search-locale
 */
import pg from 'pg';
import { databaseUrl } from './env.js';

/** The name Nissan's UAE page prints for the X-Trail. */
const PRINTED = 'اكس-تريل';
/** A shopper's misspelling of the same name: one extra ي. No stored name contains it. */
const TYPO = 'اكس ترييل';

const failures: string[] = [];
const check = (name: string, ok: boolean, detail = ''): void => {
  if (ok) console.log(`ok   ${name}${detail ? `: ${detail}` : ''}`);
  else {
    console.log(`FAIL ${name}${detail ? `: ${detail}` : ''}`);
    failures.push(name);
  }
};

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();

const { rows } = await client.query<{
  datname: string;
  datcollate: string;
  datctype: string;
  encoding: string;
}>(
  `SELECT current_database() AS datname, datcollate, datctype,
          pg_encoding_to_char(encoding) AS encoding
     FROM pg_database WHERE datname = current_database()`,
);
const info = rows[0];
console.log(
  `database ${info.datname}: encoding ${info.encoding}, collate ${info.datcollate}, ctype ${info.datctype}`,
);

const trigrams = await client.query<{ t: string[] }>('SELECT show_trgm($1) AS t', [PRINTED]);
check(
  'pg_trgm extracts trigrams from an Arabic name',
  trigrams.rows[0].t.length > 0,
  `${trigrams.rows[0].t.length} trigrams`,
);

const folded = await client.query<{ same: boolean }>(
  'SELECT normalize_search($1) = normalize_search($2) AS same',
  ['اكس تريل', PRINTED],
);
check('normalize_search reads the printed hyphen as a space', folded.rows[0].same === true);

const paths = await client.query<{ substring: boolean; trigram: boolean }>(
  `SELECT normalize_search($1) LIKE '%' || normalize_search($2) || '%' AS substring,
          normalize_search($1) % normalize_search($2) AS trigram`,
  [TYPO, PRINTED],
);
check('the misspelling is not a substring of the printed name', paths.rows[0].substring === false);
check('the misspelling matches the printed name through pg_trgm', paths.rows[0].trigram === true);

await client.end();

if (failures.length) {
  console.error(`\nsearch locale: ${failures.length} failed: ${failures.join(', ')}`);
  console.error(
    `The database "${info.datname}" has ctype ${info.datctype} and collation ${info.datcollate}. ` +
      'Arabic fuzzy search needs a UTF-8 ctype (en_US.utf8 or C.utf8), not C or POSIX. ' +
      'See docs/ops/database-locale.md: the locale cannot be changed in place.',
  );
  process.exit(1);
}
console.log('\nsearch locale: Arabic fuzzy search is live in this database');
