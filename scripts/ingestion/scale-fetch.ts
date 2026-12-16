/**
 * Order 056 / WP41 — fetch the two public-domain sources into `data/scale/raw/`.
 *
 * Run once, offline afterwards:
 *   tsx scripts/ingestion/scale-fetch.ts                        # download both sources
 *   tsx scripts/ingestion/scale-fetch.ts --epa-csv /tmp/v.csv   # use a copy already on disk
 *
 * What it writes, and nothing else:
 *   data/scale/raw/vpic-makes.json    every make vPIC publishes (id and spelling as published)
 *   data/scale/raw/vpic-models.json   the model names vPIC publishes for the makes this wave uses
 *   data/scale/raw/epa-vehicles.jsonl one line per EPA configuration row, reduced to the columns
 *                                     this wave reads, for the makes that matched a vPIC make
 *
 * The rows are filtered to the makes that matched, not to the models that end up in the dataset, so
 * the selection step (`scale-brands.ts`) can be re-run and re-argued without another download. The
 * raw files are committed: every later step reads them, so the generators never touch the network.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import {
  EPA_SOURCE,
  RAW_DIR,
  RETRIEVED_AT,
  VPIC_MAKES_SOURCE,
  VPIC_MODELS_SOURCE,
  serialise,
  type EpaRow,
  type VpicMake,
} from './scale-sources.js';

/** The first model year this wave carries. 2019 keeps a discontinued model with real rows in. */
export const FIRST_MODEL_YEAR = 2019;

/** EPA spells some makes differently from vPIC. Each pair is recorded, not guessed silently. */
export const MAKE_ALIASES: Record<string, string> = {
  'ROUSH PERFORMANCE': 'ROUSH',
  'MCLAREN AUTOMOTIVE': 'MCLAREN',
  'RUF AUTOMOBILE': 'RUF',
  'INEOS AUTOMOTIVE': 'INEOS',
  'BUGATTI RIMAC': 'BUGATTI',
};

export function normaliseMake(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** The vPIC make an EPA make name resolves to, exact spelling first and the alias table second. */
export function resolveVpicMake(
  epaMake: string,
  makes: VpicMake[],
): { make: VpicMake; match: 'exact' | 'alias' } | null {
  const byNormalised = new Map<string, VpicMake>();
  for (const make of makes) {
    const key = normaliseMake(make.make_name);
    const seen = byNormalised.get(key);
    // Two vPIC makes can normalise to the same key ("BUILT RITE" / "BUILT-RITE"): the lower id wins,
    // the same rule ingest-all-makes.ts uses, so the choice is stable across runs.
    if (!seen || make.make_id < seen.make_id) byNormalised.set(key, make);
  }
  const exact = byNormalised.get(normaliseMake(epaMake));
  if (exact) return { make: exact, match: 'exact' };
  const alias = MAKE_ALIASES[epaMake.toUpperCase()];
  if (alias) {
    const target = byNormalised.get(normaliseMake(alias));
    if (target) return { make: target, match: 'alias' };
  }
  return null;
}

/** RFC 4180 parsing, because the EPA file quotes fields that contain commas. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const character = text[i];
    if (quoted) {
      if (character === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += character;
      }
      continue;
    }
    if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      row.push(cell);
      cell = '';
    } else if (character === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (character !== '\r') {
      cell += character;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** The single entry of a one-file zip, inflated with the standard library. */
export function unzipSingleEntry(bytes: Buffer): Buffer {
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error('not a zip file: no end-of-central-directory record');
  const entryCount = bytes.readUInt16LE(end + 10);
  if (entryCount !== 1) throw new Error(`expected one entry in the archive, found ${entryCount}`);
  const centralOffset = bytes.readUInt32LE(end + 16);
  if (bytes.readUInt32LE(centralOffset) !== 0x02014b50) {
    throw new Error('not a zip file: bad central directory signature');
  }
  const method = bytes.readUInt16LE(centralOffset + 10);
  const compressedSize = bytes.readUInt32LE(centralOffset + 20);
  const localOffset = bytes.readUInt32LE(centralOffset + 42);
  if (bytes.readUInt32LE(localOffset) !== 0x04034b50) {
    throw new Error('not a zip file: bad local header signature');
  }
  const nameLength = bytes.readUInt16LE(localOffset + 26);
  const extraLength = bytes.readUInt16LE(localOffset + 28);
  const start = localOffset + 30 + nameLength + extraLength;
  const payload = bytes.subarray(start, start + compressedSize);
  if (method === 0) return Buffer.from(payload);
  if (method !== 8) throw new Error(`unsupported zip compression method ${method}`);
  return inflateRawSync(payload);
}

const BROWSER_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url, { headers: { 'user-agent': BROWSER_UA } });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

/**
 * The EPA file, from its own address. fueleconomy.gov answers some networks with a maintenance
 * page and a 503; the archive snapshot of the same URL is the documented fallback, and the source
 * record in `scale-sources.ts` says when that happened.
 */
export async function fetchEpaCsv(): Promise<{ csv: string; via: string }> {
  const archive = 'https://web.archive.org/web/20261129155802if_/';
  for (const [url, via] of [
    [EPA_SOURCE.url, 'fueleconomy.gov'],
    [`${archive}${EPA_SOURCE.url}`, 'web.archive.org snapshot of 2026-11-29'],
  ] as const) {
    try {
      const bytes = await download(url);
      const unpacked = unzipSingleEntry(bytes);
      const csv = unpacked.toString('utf8');
      if (!csv.startsWith('barrels08,')) {
        throw new Error(`${via} answered with something that is not the vehicles.csv file`);
      }
      return { csv, via };
    } catch (error) {
      console.warn(`fetch: ${via} did not answer with the file: ${(error as Error).message}`);
    }
  }
  throw new Error('the EPA file could not be read from either address; pass --epa-csv');
}

export async function fetchVpicMakes(): Promise<VpicMake[]> {
  const body = (await (
    await fetch(VPIC_MAKES_SOURCE.url, { headers: { 'user-agent': BROWSER_UA } })
  ).json()) as { Results: { Make_ID: number; Make_Name: string }[] };
  return body.Results.map((make) => ({ make_id: make.Make_ID, make_name: make.Make_Name })).sort(
    (a, b) => a.make_id - b.make_id,
  );
}

export async function fetchVpicModels(
  makeIds: number[],
): Promise<{ make_id: number; models: string[] }[]> {
  const out: { make_id: number; models: string[] }[] = [];
  for (const makeId of [...makeIds].sort((a, b) => a - b)) {
    const url = `${VPIC_MODELS_SOURCE.url}/${makeId}?format=json`;
    const body = (await (await fetch(url, { headers: { 'user-agent': BROWSER_UA } })).json()) as {
      Results: { Model_Name: string }[];
    };
    const models = [...new Set(body.Results.map((entry) => entry.Model_Name))].sort();
    out.push({ make_id: makeId, models });
  }
  return out;
}

const COLUMNS = {
  id: 'id',
  make: 'make',
  model: 'model',
  baseModel: 'baseModel',
  year: 'year',
  transmission: 'trany',
  drive: 'drive',
  displacement: 'displ',
  cylinders: 'cylinders',
  fuelType: 'fuelType1',
  atvType: 'atvType',
  vehicleClass: 'VClass',
} as const;

/** Reduce one CSV row to the columns this wave reads, or drop it when it is out of range. */
export function toEpaRow(record: Record<string, string>, matchedMakes: Set<string>): EpaRow | null {
  const make = (record[COLUMNS.make] ?? '').trim();
  const baseModel = (record[COLUMNS.baseModel] ?? '').trim();
  const year = Number.parseInt(record[COLUMNS.year] ?? '', 10);
  if (!make || !baseModel || !Number.isFinite(year) || year < FIRST_MODEL_YEAR) return null;
  if (!matchedMakes.has(make)) return null;
  return {
    id: (record[COLUMNS.id] ?? '').trim(),
    make,
    model: (record[COLUMNS.model] ?? '').trim(),
    base_model: baseModel,
    year,
    transmission: (record[COLUMNS.transmission] ?? '').trim(),
    drive: (record[COLUMNS.drive] ?? '').trim(),
    displacement_l: (record[COLUMNS.displacement] ?? '').trim(),
    cylinders: (record[COLUMNS.cylinders] ?? '').trim(),
    fuel_type: (record[COLUMNS.fuelType] ?? '').trim(),
    atv_type: (record[COLUMNS.atvType] ?? '').trim(),
    vehicle_class: (record[COLUMNS.vehicleClass] ?? '').trim(),
  };
}

export function epaRowsFromCsv(csv: string, matchedMakes: Set<string>): EpaRow[] {
  const [header, ...rows] = parseCsv(csv);
  const index = new Map(header.map((name, position) => [name, position]));
  const out: EpaRow[] = [];
  for (const row of rows) {
    const record: Record<string, string> = {};
    for (const [name, position] of index) record[name] = row[position] ?? '';
    const reduced = toEpaRow(record, matchedMakes);
    if (reduced) out.push(reduced);
  }
  return out.sort((a, b) => Number(a.id) - Number(b.id));
}

function main(): void {
  const args = process.argv.slice(2);
  const csvFlag = args.indexOf('--epa-csv');
  const localCsv = csvFlag >= 0 ? args[csvFlag + 1] : undefined;
  if (csvFlag >= 0 && !localCsv) throw new Error('--epa-csv needs a path');

  mkdirSync(RAW_DIR, { recursive: true });

  void (async () => {
    const makes = await fetchVpicMakes();
    writeFileSync(
      join(RAW_DIR, 'vpic-makes.json'),
      serialise({
        generated_by: 'scripts/ingestion/scale-fetch.ts',
        endpoint: VPIC_MAKES_SOURCE.url,
        retrieved_at: RETRIEVED_AT,
        count: makes.length,
        makes,
      }),
      'utf8',
    );
    console.log(`vPIC makes: ${makes.length}`);

    const csv = localCsv ? readFileSync(localCsv, 'utf8') : (await fetchEpaCsv()).csv;
    console.log(
      `EPA file: ${createHash('sha256').update(csv).digest('hex').slice(0, 16)} (sha256 head)`,
    );

    const makesInFile = new Set<string>();
    {
      const [header, ...rows] = parseCsv(csv);
      const makePosition = header.indexOf(COLUMNS.make);
      const yearPosition = header.indexOf(COLUMNS.year);
      for (const row of rows) {
        const year = Number.parseInt(row[yearPosition] ?? '', 10);
        if (Number.isFinite(year) && year >= FIRST_MODEL_YEAR)
          makesInFile.add(row[makePosition] ?? '');
      }
    }
    const matched = new Set<string>();
    for (const make of [...makesInFile].sort()) {
      if (resolveVpicMake(make, makes)) matched.add(make);
    }
    console.log(
      `EPA makes since ${FIRST_MODEL_YEAR}: ${makesInFile.size}, matched to vPIC: ${matched.size}`,
    );

    const rows = epaRowsFromCsv(csv, matched);
    writeFileSync(
      join(RAW_DIR, 'epa-vehicles.jsonl'),
      `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`,
      'utf8',
    );
    console.log(`EPA rows written: ${rows.length}`);

    const makeIds = [...matched]
      .map((make) => resolveVpicMake(make, makes)?.make.make_id)
      .filter((id): id is number => typeof id === 'number');
    const models = await fetchVpicModels(makeIds);
    writeFileSync(
      join(RAW_DIR, 'vpic-models.json'),
      serialise({
        generated_by: 'scripts/ingestion/scale-fetch.ts',
        endpoint: `${VPIC_MODELS_SOURCE.url}/<make id>?format=json`,
        retrieved_at: RETRIEVED_AT,
        makes: models,
      }),
      'utf8',
    );
    console.log(
      `vPIC model lists: ${models.length} makes, ${models.reduce((n, m) => n + m.models.length, 0)} names`,
    );
  })().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}

if (process.argv[1]?.endsWith('scale-fetch.ts') || process.argv[1]?.endsWith('scale-fetch.js'))
  main();
