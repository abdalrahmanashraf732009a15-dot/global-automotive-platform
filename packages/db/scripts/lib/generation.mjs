/* The generation a catalogue row belongs to (META-007 F03).
 *
 * The importer used to invent one generation per model and year:
 * `gen-<model>-<year ?? 'unknown'>`. From the current data file that is 147
 * generation rows across 152 records, and none of them came from a source. This
 * module is the other path: a row may name its generation, with the years and the
 * page they were read from, and the importer uses it instead of inventing one.
 *
 * No schema change is involved. `generations` already carries `start_year`
 * (nullable since 0007), `end_year`, `source_url` and `source_id` (0052), and
 * `end_year IS NULL` is exactly "still in production": a generation that has not
 * ended states no end. `facelift` is written to `production_years.is_facelift`,
 * which the baseline already has.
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
  if (typeof sourceUrl !== 'string' || !/^https?:\/\/\S+$/.test(sourceUrl))
    problems.push('source_url is not an http(s) URL');
  if (typeof retrievedAt !== 'string' || !DATE.test(retrievedAt))
    problems.push('retrieved_at is not a YYYY-MM-DD date');

  if (problems.length > 0) return { ok: false, problems, notes };

  if (typeof year !== 'number' || !Number.isInteger(year)) {
    notes.push('the row states no year, so the generation range is not checkable');
  } else if (startYear === null) {
    notes.push('the generation states no start_year, so the range is not checkable');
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
 * What the importer should write for one row.
 *
 * With a source generation: its code, name, start year, end year and source. Without
 * one: the code the importer has always built, and nothing else — the fallback is
 * kept exactly as it was so a data file with no generation field imports the same
 * rows it does today.
 */
export function generationFromRow(row, { fallbackCode }) {
  const generation = row?.generation;
  if (
    generation &&
    typeof generation === 'object' &&
    typeof generation.code === 'string' &&
    generation.code.length > 0
  ) {
    return {
      fromSource: true,
      code: generation.code,
      name:
        typeof generation.name === 'string' && generation.name.length > 0 ? generation.name : null,
      startYear: Number.isInteger(generation.start_year) ? generation.start_year : null,
      endYear: Number.isInteger(generation.end_year) ? generation.end_year : null,
      inProduction: generation.in_production === true,
      facelift: generation.facelift === true,
      sourceUrl: typeof generation.source_url === 'string' ? generation.source_url : null,
      retrievedAt: typeof generation.retrieved_at === 'string' ? generation.retrieved_at : null,
    };
  }
  return {
    fromSource: false,
    code: fallbackCode,
    name: null,
    startYear: Number.isInteger(row?.year) ? row.year : null,
    endYear: null,
    inProduction: false,
    facelift: false,
    sourceUrl: null,
    retrievedAt: null,
  };
}
