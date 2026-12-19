/**
 * What makes a service-centre row acceptable, in one place, so the seeder, the
 * tests and a reviewer read the same rules.
 *
 * Two levels. `validateCenters` checks the list with no database at all: counts,
 * markets, duplicate names, that every row names a registered page - and the rule
 * that makes "checked, not copied" mechanical: every value a centre carries is one
 * the page says. A row cannot gain a phone number, an address, a city or a website
 * that the quoted sentence does not contain, and a field the page does not state has
 * to be null. `validateDatabaseRows` checks rows that came back out of
 * `service_centers`, which is how the seeder proves it wrote what it said it wrote
 * and how a later audit checks the table without trusting the seeder.
 *
 * There are no placeholder rows. The supervisor removed them (16 Dec 2026, on PR
 * #231): an entry that is not a business does not belong in the catalogue even when
 * it is labelled as one. The table still has `is_placeholder` and its check, so a
 * placeholder row would still be refused contact data - but the seeder writes none,
 * and a table that holds one is a table this validator refuses.
 */
import {
  CENTER_SOURCES,
  EXPECTED_CENTERS,
  evidenceFor,
  type FieldEvidence,
  type VerifiedCenter,
} from './centers.js';

export const LAUNCH_MARKETS = ['EG', 'AE', 'SA'] as const;

/** The fields a centre may carry, each of which has to be quoted from the page. */
const QUOTED_FIELDS = ['city', 'address', 'phone', 'openingHours'] as const;
const LATIN = /[A-Za-z]/;
/** A Latin run is allowed only when it is isolated with LRI/PDI, as the bidi rule requires. */
const hasBareLatin = (value: string): boolean =>
  LATIN.test(value.replace(/\u2066[^\u2069]*\u2069/g, ''));

/** Whitespace and case are not evidence, so they are normalised away before comparing. */
const normalise = (value: string): string => value.replace(/\s+/g, ' ').trim().toLowerCase();
const addressKey = (value: string): string =>
  normalise(value.normalize('NFKC')).replace(/[^\p{L}\p{N}]+/gu, '');

function checkEvidence(e: FieldEvidence | null | undefined): boolean {
  return Boolean(
    e &&
    Object.hasOwn(CENTER_SOURCES, e.sourceKey) &&
    hostOf(CENTER_SOURCES[e.sourceKey]!.url) &&
    isDay(e.fetchedAt) &&
    e.quote.trim(),
  );
}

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

export function validateCenters(centres: readonly VerifiedCenter[]): {
  ok: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (centres.length !== EXPECTED_CENTERS) {
    errors.push(`expected ${EXPECTED_CENTERS} centres, got ${centres.length}`);
  }

  const names = new Set<string>();
  const addresses = new Map<string, string>();
  for (const row of centres) {
    const where = row.name;
    const nameKey = addressKey(row.name);
    if (!nameKey) errors.push('a centre needs a name');
    if (names.has(nameKey)) errors.push(`duplicate centre name ${where}`);
    names.add(nameKey);
    if (!Object.hasOwn(CENTER_SOURCES, row.sourceKey)) {
      errors.push(`${where}: unregistered source ${row.sourceKey}`);
    }
    if (!isDay(row.fetchedAt)) errors.push(`${where}: missing or invalid retrieval date`);
    if (row.market !== 'EG') errors.push(`${where}: ${row.market} is not the WP45b market EG`);
    if (!row.address && !row.phone && !row.website) {
      errors.push(`${where}: a centre needs at least one way to reach it`);
    }
    if (row.note.trim().length < 30) errors.push(`${where}: the note does not say what was read`);

    const nameEvidence = evidenceFor(row, 'name');
    if (!checkEvidence(nameEvidence))
      errors.push(`${where}: no page statement for the centre's name`);
    if (!Object.hasOwn(row.brandEvidence, row.brand))
      errors.push(`${where}: primary brand lacks evidence`);
    for (const [brand, evidence] of Object.entries(row.brandEvidence)) {
      if (!checkEvidence(evidence) || !normalise(evidence.quote).includes(normalise(brand))) {
        errors.push(`${where}: brand ${brand} has no source quote`);
      }
    }
    for (const evidence of [row.serviceEvidence, ...(row.support ?? [])]) {
      if (evidence && !checkEvidence(evidence))
        errors.push(`${where}: unregistered or invalid supporting citation`);
    }
    for (const field of QUOTED_FIELDS) {
      const value = row[field];
      const evidence = evidenceFor(row, field);
      // Keep literal evidence and the reason mutually exclusive. No empty-string stand-ins.
      if (value === null) {
        if (evidence) errors.push(`${where}: the page states a ${field} the row does not carry`);
        if (!row.unavailable[field]?.trim())
          errors.push(`${where}: missing unavailable reason for ${field}`);
        continue;
      }
      if (!value.trim()) errors.push(`${where}: empty ${field}; use null with a reason`);
      if (row.unavailable[field])
        errors.push(`${where}: ${field} has a value and an unavailable reason`);
      if (!evidence || !checkEvidence(evidence)) {
        errors.push(`${where}: ${field} "${value}" has no sentence from the page behind it`);
        continue;
      }
      const stated = evidence.quote;
      const matches =
        field === 'phone'
          ? (stated.match(/\+?[0-9(][0-9()\s-]*/g) ?? []).some(
              (p) => p.replace(/\D/g, '') === value,
            )
          : normalise(stated).includes(normalise(value));
      if (!matches)
        errors.push(`${where}: ${field} "${value}" is not what the page says ("${stated}")`);
    }
    if (
      row.openingHours !== null &&
      row.openingHoursScope !== 'service' &&
      row.openingHoursScope !== 'branch'
    ) {
      errors.push(`${where}: opening hours must say whether they apply to service or the branch`);
    }
    if (row.openingHours === null && row.openingHoursScope !== null)
      errors.push(`${where}: hours scope without hours`);
    // Arabic values: a reading has to be Arabic, non-empty, and backed by an Arabic page.
    // A district name in `nameAr` that differs from `cityAr` is legitimate (the page prints the
    // district), so the two are not required to match textually; audit.ts lists those rows.
    const cityAr = row.cityAr ?? null;
    if (cityAr !== null) {
      if (!cityAr.trim()) errors.push(`${where}: empty cityAr; use null instead`);
      if (hasBareLatin(cityAr)) errors.push(`${where}: cityAr "${cityAr}" mixes Latin letters`);
      if (!evidenceFor(row, 'cityAr'))
        errors.push(`${where}: cityAr "${cityAr}" has no Arabic source behind it`);
    }
    if (row.nameAr !== null && row.nameAr !== undefined) {
      if (!row.nameAr.trim()) errors.push(`${where}: empty nameAr; use null instead`);
      if (hasBareLatin(row.nameAr))
        errors.push(`${where}: nameAr "${row.nameAr}" mixes Latin letters`);
    }
    if (row.phone && !/^[0-9]{3,15}$/.test(row.phone))
      errors.push(`${where}: phone "${row.phone}" is not a single dialable number`);
    if (row.address && row.address.length >= 20) {
      const key = addressKey(row.address);
      const previous = addresses.get(key);
      if (previous) errors.push(`${where}: duplicate normalized address shared with ${previous}`);
      else addresses.set(key, where);
    }
    if (row.website) {
      const source = CENTER_SOURCES[row.sourceKey];
      const host = hostOf(row.website);
      if (!host || ![hostOf(source?.url ?? ''), hostOf(source?.locatorUrl ?? '')].includes(host)) {
        errors.push(`${where}: website ${row.website} is not on the page it was read from`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

const isDay = (value: Date | string | null): boolean => {
  if (!value) return false;
  const day = value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const parsed = new Date(day + 'T00:00:00Z');
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === day;
};

/** The table's own rules, read back off its rows. */
export function validateDatabaseRows(
  rows: readonly DatabaseCenterRow[],
  expectedVerified = 0,
): {
  ok: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (rows.length !== EXPECTED_CENTERS)
    errors.push(`expected ${EXPECTED_CENTERS} rows, got ${rows.length}`);
  const verified = rows.filter((row) => row.verification_status === 'verified');
  if (verified.length !== expectedVerified) {
    errors.push(`expected ${expectedVerified} verified rows, got ${verified.length}`);
  }
  for (const row of rows) {
    const where = `${row.name} (${row.market_code})`;
    if (row.is_placeholder) {
      // The table can hold a placeholder; this pipeline must not produce one, so a row
      // that is one means the write went somewhere it should not have.
      errors.push(`${where}: a placeholder row was written, and the catalogue holds none`);
    }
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
  }
  return { ok: errors.length === 0, errors };
}
