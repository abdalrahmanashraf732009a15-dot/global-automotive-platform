/**
 * What makes a service-centre row acceptable, in one place, so the seeder, the
 * tests and a reviewer read the same rules.
 *
 * Two levels. `validateCenters` checks the list with no database at all: counts,
 * markets, duplicate names, the two promises the table makes - a verified centre
 * names the page it came from and what was read there, and a placeholder carries
 * no contact data - and one more: every value a centre carries is one the page
 * says. That last rule is what makes "checked, not copied" mechanical. A row
 * cannot gain a phone number, an address, a city or a website that the quoted
 * sentence does not contain, and a field the page does not state has to be null.
 * `validateDatabaseRows` checks rows that came back out of `service_centers`,
 * which is how the seeder proves it wrote what it said it wrote and how a later
 * audit checks the table without trusting the seeder.
 */
import {
  EXPECTED_CENTERS,
  EXPECTED_VERIFIED,
  SOURCE_URLS,
  type PlaceholderCenter,
  type VerifiedCenter,
} from './centers.js';
import { SOURCE_KEYS } from '../parts/provenance.js';

export const LAUNCH_MARKETS = ['EG', 'AE', 'SA'] as const;

/** The fields a centre may carry, each of which has to be quoted from the page. */
const QUOTED_FIELDS = ['city', 'address', 'phone', 'website'] as const;

/** Whitespace and case are not evidence, so they are normalised away before comparing. */
const normalise = (value: string): string => value.replace(/\s+/g, ' ').trim().toLowerCase();

/** The host a URL points at, or '' when it is not a URL at all. */
function hostOf(value: string): string {
  try {
    return new URL(value).host.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

export interface DatabaseCenterRow {
  name: string;
  market_code: string;
  is_placeholder: boolean;
  source_id: string | null;
  source_url: string | null;
  source_fetched_at: Date | string | null;
  verification_status: string;
  verified_at: Date | string | null;
  verified_note: string | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  latitude: string | number | null;
  longitude: string | number | null;
}

export function validateCenters(
  verified: readonly VerifiedCenter[],
  placeholders: readonly PlaceholderCenter[],
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (verified.length !== EXPECTED_VERIFIED) {
    errors.push(`expected ${EXPECTED_VERIFIED} verified centres, got ${verified.length}`);
  }
  const total = verified.length + placeholders.length;
  if (total !== EXPECTED_CENTERS) errors.push(`expected ${EXPECTED_CENTERS} centres, got ${total}`);

  const names = new Set<string>();
  for (const row of verified) {
    if (names.has(row.name.toLowerCase())) errors.push(`duplicate centre name ${row.name}`);
    names.add(row.name.toLowerCase());
    if (!SOURCE_KEYS.includes(row.sourceKey))
      errors.push(`${row.name}: unregistered source ${row.sourceKey}`);
    if (!SOURCE_URLS[row.sourceKey])
      errors.push(`${row.name}: no page recorded for ${row.sourceKey}`);
    if (!(LAUNCH_MARKETS as readonly string[]).includes(row.market)) {
      errors.push(`${row.name}: ${row.market} is not a launch market`);
    }
    // A city is not compulsory: a page that names the centre and its street but not the
    // city is still a page, and the city stays null rather than being guessed from the
    // district name. An empty string is still refused, because that is a mistake.
    if (row.city !== null && !row.city.trim())
      errors.push(`${row.name}: an empty city is not a city`);
    if (!row.address && !row.phone && !row.website) {
      errors.push(`${row.name}: a verified centre needs at least one way to reach it`);
    }
    if (row.note.trim().length < 30)
      errors.push(`${row.name}: the note does not say what was read`);

    // Every value is one the page states. A field with no sentence behind it is a
    // number, a street or a URL nothing can be checked against, which is the fake
    // data the orders forbid - so it is refused here rather than discovered later.
    const stated = row.pageStates;
    if (!stated || !stated.name.trim()) {
      errors.push(`${row.name}: no page statement for the centre's name`);
    }
    for (const field of QUOTED_FIELDS) {
      const value = row[field];
      const quote = stated?.[field] ?? null;
      if (value && !quote) {
        errors.push(`${row.name}: ${field} "${value}" has no sentence from the page behind it`);
      }
      if (!value && quote) {
        errors.push(`${row.name}: the page states a ${field} the row does not carry`);
      }
      if (value && quote && !normalise(quote).includes(normalise(value))) {
        errors.push(`${row.name}: ${field} "${value}" is not what the page says ("${quote}")`);
      }
    }
    if (row.phone && !/^[0-9]{3,15}$/.test(row.phone)) {
      errors.push(
        `${row.name}: phone "${row.phone}" is not a dialable number as the page prints it`,
      );
    }
    if (row.website) {
      const page = SOURCE_URLS[row.sourceKey];
      if (!hostOf(row.website) || hostOf(row.website) !== hostOf(page ?? '')) {
        errors.push(`${row.name}: website ${row.website} is not on the page it was read from`);
      }
    }
  }

  const codes = new Set<string>();
  for (const row of placeholders) {
    if (codes.has(row.code)) errors.push(`duplicate placeholder code ${row.code}`);
    codes.add(row.code);
    if (!(LAUNCH_MARKETS as readonly string[]).includes(row.market)) {
      errors.push(`${row.code}: ${row.market} is not a launch market`);
    }
    if (!row.city.trim()) errors.push(`${row.code}: no city`);
    if (/\d{3,}/.test(row.name.replace(/^\D*\d{1,2}\b/, ''))) {
      errors.push(`${row.code}: a placeholder name must not look like a phone number`);
    }
    if (names.has(row.name.toLowerCase()))
      errors.push(`placeholder collides with a real centre: ${row.name}`);
    if (!/\p{Script=Arabic}/u.test(row.nameAr))
      errors.push(`${row.code}: a placeholder name is written in Arabic as well`);
  }
  return { ok: errors.length === 0, errors };
}

const isDay = (value: Date | string | null): boolean => {
  if (!value) return false;
  const day = value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day);
};

/** The table's own rules, read back off its rows. */
export function validateDatabaseRows(
  rows: readonly DatabaseCenterRow[],
  expectedVerified = EXPECTED_VERIFIED,
): {
  ok: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (rows.length !== EXPECTED_CENTERS)
    errors.push(`expected ${EXPECTED_CENTERS} rows, got ${rows.length}`);
  const verified = rows.filter((row) => row.verification_status === 'verified');
  const placeholders = rows.filter((row) => row.is_placeholder);
  if (verified.length !== expectedVerified) {
    errors.push(`expected ${expectedVerified} verified rows, got ${verified.length}`);
  }
  if (placeholders.length !== EXPECTED_CENTERS - EXPECTED_VERIFIED) {
    errors.push(
      `expected ${EXPECTED_CENTERS - EXPECTED_VERIFIED} placeholders, got ${placeholders.length}`,
    );
  }
  for (const row of rows) {
    const where = `${row.name} (${row.market_code})`;
    if (!row.source_id) errors.push(`${where}: no source_id`);
    if (!row.verification_status) errors.push(`${where}: no verification_status`);
    if (!row.source_url) errors.push(`${where}: no source_url`);
    if (!isDay(row.source_fetched_at)) errors.push(`${where}: no source fetch date`);
    if (row.verification_status === 'verified') {
      if (!isDay(row.verified_at)) errors.push(`${where}: verified with no verification date`);
      if (!row.verified_note || row.verified_note.trim().length < 30) {
        errors.push(`${where}: verified with no note saying what was read`);
      }
    }
    if (row.is_placeholder) {
      if (row.verification_status !== 'unverified')
        errors.push(`${where}: a placeholder is never verified`);
      if (row.address || row.phone || row.website || row.latitude || row.longitude) {
        errors.push(`${where}: a placeholder carries no contact data`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
