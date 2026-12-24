/**
 * Where a parts row and a service-centre row come from, and the only way either
 * pipeline opens the database.
 *
 * The rule is the schema's, not this file's: a row without a source is not
 * allowed (D2 in docs/architecture/decisions.md). What this module adds is the
 * closed list of sources a WP21 row may name. A pipeline that cannot find its
 * key here does not invent a URL - it stops, and says which key was missing.
 */
import { createRequire } from 'node:module';
import { databaseUrl } from '../../packages/db/src/env.js';

export interface SourceLicence {
  licenseType: string;
  commercialUseAllowed: boolean;
  modificationAllowed: boolean | null;
  attributionRequired: boolean | null;
  redistributionAllowed: boolean | null;
  /** What was read, where, and when: the evidence behind the licence type. */
  notes: string;
}

export interface SourceDefinition {
  key: string;
  name: string;
  url: string;
  /** What this source is good for, and what it does not carry. */
  notes: string;
  licence: SourceLicence;
}

const REFERENCE_ONLY: SourceLicence = {
  licenseType: 'reference-only-citation',
  commercialUseAllowed: true,
  modificationAllowed: false,
  attributionRequired: true,
  redistributionAllowed: false,
  notes:
    'Cited as the source of a name and a definition, not as text to reuse: nothing from the page is ' +
    'copied into the catalogue beyond the part name and a one-line note written here. The page is ' +
    'linked from the row so a reviewer can check it. No page text is redistributed.',
};

export const SOURCES: readonly SourceDefinition[] = [
  {
    key: 'wikipedia-en',
    name: 'Wikipedia (English) - automotive part articles',
    url: 'https://en.wikipedia.org/',
    notes:
      'One article per part type, named in the row. It says what the part is and what it belongs to. ' +
      'It carries no price, no fitment and no part number, so none of those is taken from it.',
    licence: REFERENCE_ONLY,
  },
  {
    key: 'vision-taxonomy',
    name: 'VISION parts taxonomy (project-generated)',
    url: 'https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/blob/feat/vision-phase-a/scripts/parts/categories.ts',
    notes:
      'The grouping of the 100 part types into parent categories. This is a design decision of the ' +
      'platform, not a fact about a part, and it is recorded here as its own source so no category ' +
      'group pretends to have been read from an outside page.',
    licence: {
      licenseType: 'project-generated',
      commercialUseAllowed: true,
      modificationAllowed: true,
      attributionRequired: false,
      redistributionAllowed: true,
      notes: 'Written for this repository. No third-party rights.',
    },
  },
  {
    key: 'toyota-eg-locations',
    name: 'Toyota Egypt - showrooms and service centres',
    url: 'https://toyota.com.eg/en/locations',
    notes:
      "Toyota Egypt's own locations page: the care-centre branches, and the branch detail the page " +
      'opens gives the street address, the hotline (16550 for the care centres) and the governorate. ' +
      'Read on 2026-12-16; nothing from the page is reproduced beyond the name, the address, the ' +
      'number and a one-line note written here.',
    licence: {
      licenseType: 'proprietary-source',
      commercialUseAllowed: false,
      modificationAllowed: false,
      attributionRequired: true,
      redistributionAllowed: false,
      notes:
        'Read as evidence that the branch exists and as the source of its name and hotline. Facts are ' +
        'recorded; no page content is reproduced.',
    },
  },
  {
    key: 'kia-eg-dealers',
    name: 'Kia Egypt - dealer and service-centre locator',
    url: 'https://www.kia.com.eg/dealers',
    notes:
      'Kia Egypt lists service centres with address, hotline 19542 and opening hours. The rows taken ' +
      'from it are the service-centre entries, not the showrooms.',
    licence: {
      licenseType: 'proprietary-source',
      commercialUseAllowed: false,
      modificationAllowed: false,
      attributionRequired: true,
      redistributionAllowed: false,
      notes: 'Facts recorded from the page; no page content reproduced.',
    },
  },
  {
    key: 'bmw-eg-dealer-locator',
    name: 'BMW Egypt - dealer locator',
    url: 'https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html',
    notes:
      'BMW Egypt lists its centres with their addresses and service-centre hours, and one hotline, ' +
      '19269, for the dealer network. It does not name a city for a centre and does not publish a ' +
      "number of a centre's own, so those fields stay null on the rows read from it.",
    licence: {
      licenseType: 'proprietary-source',
      commercialUseAllowed: false,
      modificationAllowed: false,
      attributionRequired: true,
      redistributionAllowed: false,
      notes: 'Facts recorded from the page; no page content reproduced.',
    },
  },
  {
    key: 'ngk-catalogue-2026',
    name: 'NGK Spark Plug & Glow Plug Catalogue 2026-2027 (Niterra)',
    url: 'https://www.ngkntk.com/fileadmin/general_content_all_countries/catalogues/2026/ngk_catalogue_sparkplugglowplug_2026-2027_en.pdf',
    notes:
      'The manufacturer catalogue WP44 reads part numbers and applications from. Each row cites ' +
      'the printed page it came from. It carries the part type, the stock number, the vehicle ' +
      'manufacturer, the model series, the engine variant and the model years the plug is listed ' +
      'for. It carries no price, no stock and no fitment for a vehicle it does not print.',
    licence: {
      licenseType: 'proprietary-source',
      commercialUseAllowed: false,
      modificationAllowed: false,
      attributionRequired: true,
      redistributionAllowed: false,
      notes:
        'Read as evidence that the part and the application exist, and as the source of the part ' +
        'number, the model series and the model year. Facts are recorded; no page text, image or ' +
        'logo is copied into the catalogue, and no page of the document is redistributed.',
    },
  },
  {
    key: 'ate-drum-brakes-2026',
    name: 'ATE drum brakes catalogue 2026 (AUMOVIO Aftermarket / Continental)',
    url: 'https://www.ate-brakes.com/media/6559/catalogue-ate-drum-brakes-trommelbremsen-2026.pdf',
    notes:
      'The brake catalogue the ATE feed is read from. Each row cites the printed page. It carries ' +
      "the part number, the short code, the catalogue's own German name for the component, the " +
      'make and model series, the platform code, the model years and the engine variant. It carries ' +
      'no price and no stock.',
    licence: {
      licenseType: 'proprietary-source',
      commercialUseAllowed: false,
      modificationAllowed: false,
      attributionRequired: true,
      redistributionAllowed: false,
      notes:
        'Read as evidence that the part and the application exist, and as the source of the part ' +
        'number, the model series and the model year. Facts are recorded; no page text, image or ' +
        'logo is copied into the catalogue, and no page of the document is redistributed.',
    },
  },
  {
    key: 'chery-eg-find-us',
    name: 'Chery Egypt (GB Auto) - Find us',
    url: 'https://www.chery-eg.com/en/find_us',
    notes:
      'The distributor GB Auto publishes its Chery service centres and authorised service centres on one page: ' +
      'each entry carries a name, a street address, a phone number and opening hours. The centre name, its ' +
      'address and its phone are recorded; nothing else from the page is copied. The page marks the entries ' +
      'this file takes with "SC" or "Authorized Service Center", and the ones it does not are not taken.',
    licence: REFERENCE_ONLY,
  },
  {
    key: 'mitsubishi-eg-dealer-locator',
    name: 'Mitsubishi Egypt (Diamond Motors) - dealer locator',
    url: 'https://www.mitsubishimotors-eg.com/en/buy/dealer-locator',
    notes:
      'Diamond Motors lists each dealer with its governorate, the services it offers, its address and ' +
      'its contacts number (16606). Only the rows whose service column includes Service are used ' +
      'here; a sales-only point is not a service centre.',
    licence: {
      licenseType: 'proprietary-source',
      commercialUseAllowed: false,
      modificationAllowed: false,
      attributionRequired: true,
      redistributionAllowed: false,
      notes: 'Facts recorded from the page; no page content reproduced.',
    },
  },
];

export const SOURCE_KEYS: readonly string[] = SOURCES.map((source) => source.key);

/** The source a row names, or a throw naming the key that is not registered. */
export function getSource(key: string): SourceDefinition {
  const found = SOURCES.find((source) => source.key === key);
  if (!found) {
    throw new Error(
      `unregistered source "${key}": a row may only cite one of ${SOURCE_KEYS.join(', ')}`,
    );
  }
  return found;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day in YYYY-MM-DD, so 2026-02-30 is refused rather than rolled over. */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export interface Provenance {
  sourceKey: string;
  sourceUrl: string;
  /** The day the page was read. Never "today" by default: the caller says when. */
  fetchedAt: string;
}

/**
 * The provenance a row cannot do without. Pure, so the tests run with no database.
 * Throws with the reason instead of writing a row nothing can be checked against.
 */
export function requireProvenance(row: Partial<Provenance>, what: string): Provenance {
  if (!row.sourceKey) throw new Error(`${what}: no source key`);
  const source = getSource(row.sourceKey);
  if (!row.sourceUrl) throw new Error(`${what}: no source url`);
  if (!/^https?:\/\//.test(row.sourceUrl)) {
    throw new Error(`${what}: source url must be http(s), got "${row.sourceUrl}"`);
  }
  if (!row.fetchedAt || !isIsoDate(row.fetchedAt)) {
    throw new Error(`${what}: source fetch date must be a real YYYY-MM-DD day`);
  }
  if (!source.url) throw new Error(`${what}: registered source ${source.key} has no url`);
  return { sourceKey: source.key, sourceUrl: row.sourceUrl, fetchedAt: row.fetchedAt };
}

/**
 * The bit of the driver these scripts use. They sit outside the pnpm workspace,
 * so they load `pg` through @gap/db's own resolution rather than adding a second
 * copy at the root (the pattern scripts/ingestion/source-registry.ts set).
 */
export interface DbRow {
  [column: string]: unknown;
}

export interface DbClient {
  connect(): Promise<void>;
  query<T = DbRow>(text: string, values?: unknown[]): Promise<{ rows: T[] }>;
  end(): Promise<void>;
}

/** One connection, from the same DATABASE_URL the rest of the scripts use. */
export async function connect(): Promise<DbClient> {
  const require = createRequire(new URL('../../packages/db/package.json', import.meta.url));
  const pg = require('pg') as {
    Client: new (options: { connectionString: string }) => DbClient;
  };
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  return client;
}

/**
 * The `data_sources` row for a registered key, created once and reused after
 * that: `data_sources.url` is NOT NULL UNIQUE (0010), so the url is the identity.
 * Returns its id. A licence row is written with it, because a source with no
 * licence reading is refused by the orders even when the reading is "proprietary".
 */
export async function ensureSource(client: DbClient, key: string): Promise<string> {
  const source = getSource(key);
  const existing = await client.query<{ id: string }>(
    'SELECT id FROM data_sources WHERE url = $1',
    [source.url],
  );
  if (existing.rows[0]) return existing.rows[0].id;

  const licence = await client.query<{ id: string }>(
    `INSERT INTO asset_licenses
       (license_type, source_url, source_name, commercial_use_allowed, modification_allowed,
        attribution_required, attribution_text, redistribution_allowed, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id`,
    [
      source.licence.licenseType,
      source.url,
      source.name,
      source.licence.commercialUseAllowed,
      source.licence.modificationAllowed,
      source.licence.attributionRequired,
      source.licence.attributionRequired ? `Source: ${source.name} - ${source.url}` : null,
      source.licence.redistributionAllowed,
      source.licence.notes,
    ],
  );
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO data_sources (name, url, license_id, retrieved_at, notes)
     VALUES ($1, $2, $3, CURRENT_DATE, $4)
     ON CONFLICT (url) DO UPDATE SET notes = EXCLUDED.notes
     RETURNING id`,
    [source.name, source.url, licence.rows[0]?.id ?? null, source.notes],
  );
  const id = inserted.rows[0]?.id;
  if (!id) throw new Error(`could not record data source ${key}`);
  return id;
}
