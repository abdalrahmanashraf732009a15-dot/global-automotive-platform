/* The generation a catalogue row belongs to (META-008 BR03, rebuilding META-007 F03).
 *
 * The importer used to invent one generation per model and year:
 * `gen-<model>-<year ?? 'unknown'>`. From the current data file that is 147
 * generation rows across 152 records, and not one of them came from a source. A
 * fabricated generation is worse than a missing one: it looks like a fact about
 * the car, it survives into the catalogue, and nothing downstream can tell it
 * from a generation that was actually documented.
 *
 * So there is no fallback here and no derivation of any kind. A row either names
 * its generation — code, years, whether it is still in production, whether it is
 * a facelift, the page it was read from and the day it was read — or it names
 * none, and the importer leaves the row out and says so.
 *
 * No schema change is involved beyond storing the day the source was read:
 * `generations` already carries `start_year` (nullable since 0007), `end_year`
 * and `source_url` (0052), and `end_year IS NULL` is exactly "still in
 * production": a generation that has not ended states no end. `facelift` is
 * written to `production_years.is_facelift`, which the baseline already has.
 *
 * Everything here is pure: no database, no filesystem, no clock of its own. The
 * current year is passed in so a test can hold the edge.
 */

/** The column is varchar(40); a code longer than that cannot be written as it stands. */
export const MAX_CODE_LENGTH = 40;

/** The fields a source generation must carry, all of them: none is defaulted. */
export const GENERATION_FIELDS = Object.freeze([
  'code',
  'start_year',
  'end_year',
  'in_production',
  'facelift',
  'source_url',
  'retrieved_at',
]);

import { isPublicHttpsSourceUrl } from './source-url.mjs';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CODE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function isYear(value) {
  return Number.isInteger(value) && value >= 1900;
}

/**
 * Check one row's `generation` object against the row's own year.
 *
 * `problems` is empty when the generation may be used. A row with no year is not a
 * problem: the year is simply not checkable, and `notes` says so. A generation with
 * no `start_year` is allowed too — the record may state a code and a source and no
 * year — but then the range cannot be checked and the note says that instead.
 */
export function checkGeneration(generation, { year = null, currentYear } = {}) {
  const problems = [];
  const notes = [];

  if (generation === null || typeof generation !== 'object' || Array.isArray(generation)) {
    return { ok: false, problems: ['generation is not an object'], notes };
  }
  for (const field of GENERATION_FIELDS) {
    if (!(field in generation)) problems.push(`missing ${field}`);
  }
  if (problems.length > 0) return { ok: false, problems, notes };

  const {
    code,
    start_year: startYear,
    end_year: endYear,
    in_production: inProduction,
  } = generation;
  const { facelift, source_url: sourceUrl, retrieved_at: retrievedAt } = generation;

  if (typeof code !== 'string' || code.length === 0) problems.push('code is empty');
  else if (/^(missing|unknown|n\/?a|none|tbd|tba|pending|unassigned)$/i.test(code.trim()))
    problems.push('code is a placeholder, not a generation');
  else if (code.length > MAX_CODE_LENGTH) problems.push(`code is longer than ${MAX_CODE_LENGTH}`);
  else if (!CODE.test(code)) problems.push('code is not an identifier (letters, digits, . _ -)');

  const latest = Number.isInteger(currentYear) ? currentYear + 1 : null;
  if (startYear !== null && !isYear(startYear)) problems.push('start_year is not a year');
  if (startYear !== null && latest !== null && startYear > latest)
    problems.push('start_year is in the future');

  if (typeof inProduction !== 'boolean') problems.push('in_production is not a boolean');
  if (endYear !== null) {
    if (!isYear(endYear)) problems.push('end_year is not a year');
    else {
      if (Number.isInteger(startYear) && endYear < startYear)
        problems.push('end_year is before start_year');
      if (latest !== null && endYear > latest) problems.push('end_year is in the future');
    }
  }
  /* The two statements are one fact, so they have to agree: an open end means the
     generation is still being produced, and a stated end means it is not. */
  if (typeof inProduction === 'boolean') {
    if (inProduction && endYear !== null)
      problems.push('in_production is true but end_year is set');
    if (!inProduction && endYear === null)
      problems.push('in_production is false but end_year is not set');
  }

  if (typeof facelift !== 'boolean') problems.push('facelift is not a boolean');
  if (!isPublicHttpsSourceUrl(sourceUrl)) problems.push('source_url is not a public https URL');
  if (
    typeof retrievedAt !== 'string' ||
    !DATE.test(retrievedAt) ||
    Number.isNaN(Date.parse(`${retrievedAt}T00:00:00Z`)) ||
    new Date(`${retrievedAt}T00:00:00Z`).toISOString().slice(0, 10) !== retrievedAt
  )
    problems.push('retrieved_at is not a YYYY-MM-DD date');
  else if (Number.isInteger(currentYear) && retrievedAt > `${currentYear}-12-31`)
    /* Retrieval cannot postdate the current year; model years may run one
       year ahead, documents already read may not. */
    problems.push('retrieved_at is in the future');

  if (problems.length > 0) return { ok: false, problems, notes };

  if (typeof year !== 'number' || !Number.isInteger(year)) {
    notes.push('the row states no year, so the generation range is not checkable');
  } else if (startYear === null) {
    if (endYear !== null && year > endYear)
      problems.push(`year ${year} is after the generation ended (${endYear})`);
    else notes.push('the generation states no start_year, so the lower range is not checkable');
  } else {
    const upper = endYear === null ? latest : endYear;
    if (year < startYear)
      problems.push(`year ${year} is before the generation starts (${startYear})`);
    if (upper !== null && year > upper)
      problems.push(
        endYear === null
          ? `year ${year} is later than the next model year (${upper}) of a generation still in production`
          : `year ${year} is after the generation ended (${endYear})`,
      );
  }

  return { ok: problems.length === 0, problems, notes };
}

/**
 * What the importer should write for one row, read from the row's own source.
 *
 * There is no second return shape and no fallback code: a row without a source
 * generation comes back `ok: false` with the reason, and the importer leaves that
 * row out of the import and lists it. Nothing here builds a code from a model, a
 * year or anything else.
 */
export function readGeneration(row, { currentYear } = {}) {
  const generation = row?.generation;
  if (generation === undefined || generation === null) {
    return { ok: false, problems: ['the row states no generation'], notes: [] };
  }
  const check = checkGeneration(generation, {
    year: Number.isInteger(row?.year) ? row.year : null,
    currentYear,
  });
  if (!check.ok) return check;
  return {
    ok: true,
    problems: [],
    notes: check.notes,
    generation: {
      code: generation.code,
      name:
        typeof generation.name === 'string' && generation.name.length > 0 ? generation.name : null,
      startYear: Number.isInteger(generation.start_year) ? generation.start_year : null,
      endYear: Number.isInteger(generation.end_year) ? generation.end_year : null,
      inProduction: generation.in_production === true,
      facelift: generation.facelift === true,
      sourceUrl: generation.source_url,
      retrievedAt: generation.retrieved_at,
    },
  };
}
