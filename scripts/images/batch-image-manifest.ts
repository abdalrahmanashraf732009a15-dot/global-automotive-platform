/**
 * Validate a proposed Wikimedia attachment manifest for manufacturer-batch rows.
 *
 * This module is deliberately only a gate, not an importer. It performs no network
 * request, downloads no file, writes no database row, creates no `vehicle_images`
 * record, verifies no licence and publishes nothing. A manifest that passes is
 * merely complete enough for a human reviewer to inspect; it is not proof that the
 * licence statement is true, that the checksum belongs to the named file, or that
 * the photograph depicts the claimed model year or trim.
 *
 * The licence list is the intersection that can actually reach a 2D catalogue row:
 * migration 0042 (`license_type_is_allowed(..., '2d')`) and
 * `MediaUploadService.ALLOWED_LICENSE_TYPES` allow CC0-1.0 and CC-BY-4.0, but not
 * CC-BY-2.0/2.5/3.0. That is narrower than `license-validator.ts`, which accepts
 * the CC-BY family without a version. A Commons file under CC BY 2.0 therefore
 * passes the search gate and still cannot be attached through the existing upload
 * or publication path; recording it as CC-BY-4.0 would fabricate the licence, so
 * this validator refuses it by name.
 *
 * Market follows the batch converter's rule: `market: 'missing'` is a declared
 * gap, not a default country. A manifest may propose a market only with a complete
 * reviewer-decision record. Egypt (`EG`) gets no exception: the catalogue's
 * Egypt-only presentation policy does not turn a manufacturer document from
 * another region into Egyptian-market evidence.
 */

export const BATCH_IMAGE_LICENSE_TYPES = ['CC0-1.0', 'CC-BY-4.0', 'PUBLIC-DOMAIN'] as const;
export type BatchImageLicenseType = (typeof BATCH_IMAGE_LICENSE_TYPES)[number];

export interface BatchImageManifestEntry {
  /** Converted catalogue row id, e.g. the id emitted by manufacturer-batch.mjs. */
  recordId: string;
  make: string;
  model: string;
  year: number;
  /** Exact Commons title, including the `File:` prefix. */
  commonsTitle: string;
  /** Commons description page: the page a reviewer re-reads for the licence. */
  sourceUrl: string;
  /** Direct upload.wikimedia.org file URL that was actually downloaded. */
  fileUrl: string;
  /** Licence exactly as Commons reported it; never normalised away. */
  licenseRaw: string;
  licenseType: string;
  licenseUrl?: string | null;
  author?: string | null;
  attributionText?: string | null;
  retrievedAt: string;
  /** SHA-256 of the downloaded bytes, computed by downloader.ts, not copied. */
  sha256: string;
  byteSize: number;
  width: number;
  height: number;
  mime: string;
  viewType: 'exterior' | 'interior' | 'detail';
  /**
   * Human statement of what the photograph depicts and why it matches this row
   * (generation/body/model year where visible). A search title is not identity
   * evidence, so this field is required and is judged by the reviewer.
   */
  depicts: string;
}

export interface MarketDecision {
  marketCode: string;
  decidedBy: string;
  decidedAt: string;
  rationale: string;
  /** Evidence for the market claim, or the recorded policy decision itself. */
  evidenceUrl: string;
}

export interface BatchImageManifest {
  entries: BatchImageManifestEntry[];
  /** Present only when a reviewer has actually decided a market. */
  marketDecision?: MarketDecision | null;
  /** A bare proposal without `marketDecision` is refused, never defaulted. */
  proposedMarketCode?: string | null;
}

export interface BatchImageManifestVerdict {
  ok: boolean;
  errors: string[];
  warnings: string[];
  summary: {
    entries: number;
    byLicenseType: Record<string, number>;
    market: 'missing' | string;
    /** Always false: passing validation attaches and publishes nothing. */
    attachesOrPublishes: false;
  };
}

const SHA256 = /^[0-9a-f]{64}$/;
const MARKET_CODE = /^[A-Z]{2}$/;
const SUPPORTED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MIN_WIDTH = 1200;
const MIN_HEIGHT = 800;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function urlHostAndPath(value: string): { host: string; path: string } | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    return { host: url.hostname.toLowerCase(), path: url.pathname };
  } catch {
    return null;
  }
}

function licenseRawMatches(licenseType: string, licenseRaw: string): boolean {
  const raw = licenseRaw.toLowerCase().replace(/\s+/g, ' ').trim();
  if (licenseType === 'CC0-1.0') return /^cc0(?: 1\.0)?$/.test(raw);
  if (licenseType === 'CC-BY-4.0') return raw === 'cc by 4.0';
  if (licenseType === 'PUBLIC-DOMAIN') {
    return raw.includes('public domain') || raw === 'pd' || raw.startsWith('pd-');
  }
  return false;
}

function validateEntry(entry: unknown, index: number, errors: string[], warnings: string[]): void {
  const where = `entries[${index}]`;
  if (!isRecord(entry)) {
    errors.push(`${where}: entry must be an object`);
    return;
  }

  for (const field of [
    'recordId',
    'make',
    'model',
    'commonsTitle',
    'sourceUrl',
    'fileUrl',
    'licenseRaw',
    'licenseType',
    'retrievedAt',
    'sha256',
    'mime',
    'viewType',
    'depicts',
  ]) {
    if (!text(entry[field])) errors.push(`${where}.${field}: required non-empty string`);
  }

  if (
    !Number.isInteger(entry.year) ||
    (entry.year as number) < 1900 ||
    (entry.year as number) > 2100
  ) {
    errors.push(`${where}.year: required integer model year`);
  }

  const title = text(entry.commonsTitle);
  if (title && !title.startsWith('File:')) {
    errors.push(`${where}.commonsTitle: must be the exact Commons title starting with "File:"`);
  }

  const source = urlHostAndPath(text(entry.sourceUrl));
  if (
    text(entry.sourceUrl) &&
    (!source || source.host !== 'commons.wikimedia.org' || !source.path.startsWith('/wiki/File:'))
  ) {
    errors.push(`${where}.sourceUrl: must be an https commons.wikimedia.org/wiki/File: page`);
  }
  const file = urlHostAndPath(text(entry.fileUrl));
  if (text(entry.fileUrl) && (!file || file.host !== 'upload.wikimedia.org')) {
    errors.push(`${where}.fileUrl: must be an https upload.wikimedia.org file URL`);
  }

  const licenseType = text(entry.licenseType);
  const licenseRaw = text(entry.licenseRaw);
  if (licenseType && !(BATCH_IMAGE_LICENSE_TYPES as readonly string[]).includes(licenseType)) {
    errors.push(
      `${where}.licenseType: "${licenseType}" cannot reach a 2D vehicle_images row; ` +
        `only ${BATCH_IMAGE_LICENSE_TYPES.join(', ')} are allowed here ` +
        '(CC-BY-2.0/2.5/3.0 and every CC-BY-SA/NC/ND licence are refused, not relabelled)',
    );
  } else if (licenseType && licenseRaw && !licenseRawMatches(licenseType, licenseRaw)) {
    errors.push(
      `${where}.licenseRaw: "${licenseRaw}" does not state the claimed ${licenseType}; ` +
        'record the licence Commons states, never a more convenient version',
    );
  }

  if (licenseType === 'CC-BY-4.0') {
    const author = text(entry.author);
    const attribution = text(entry.attributionText);
    if (!author) errors.push(`${where}.author: CC-BY-4.0 requires the author Commons names`);
    if (!attribution) {
      errors.push(`${where}.attributionText: CC-BY-4.0 requires the exact credit to render`);
    } else {
      if (author && !attribution.includes(author)) {
        errors.push(`${where}.attributionText: must contain the author credit`);
      }
      if (text(entry.sourceUrl) && !attribution.includes(text(entry.sourceUrl))) {
        errors.push(`${where}.attributionText: must contain the Commons source page`);
      }
      if (!/CC BY(?: 4\.0)?/i.test(attribution)) {
        errors.push(`${where}.attributionText: must name the CC BY licence`);
      }
    }
    warnings.push(
      `${where}: CC-BY credit is recorded, but the catalogue image projection does not ` +
        'currently expose or render attribution_text; do not display until that is wired',
    );
  }

  if (text(entry.retrievedAt) && !validDate(text(entry.retrievedAt))) {
    errors.push(`${where}.retrievedAt: must be a real YYYY-MM-DD date`);
  }
  if (text(entry.sha256) && !SHA256.test(text(entry.sha256))) {
    errors.push(`${where}.sha256: must be the lowercase 64-hex SHA-256 of the downloaded bytes`);
  }
  if (!Number.isInteger(entry.byteSize) || (entry.byteSize as number) <= 0) {
    errors.push(`${where}.byteSize: required positive integer byte size of the downloaded file`);
  }
  if (!Number.isInteger(entry.width) || (entry.width as number) < MIN_WIDTH) {
    errors.push(`${where}.width: must be at least ${MIN_WIDTH} (the Commons client minimum)`);
  }
  if (!Number.isInteger(entry.height) || (entry.height as number) < MIN_HEIGHT) {
    errors.push(`${where}.height: must be at least ${MIN_HEIGHT} (the Commons client minimum)`);
  }
  if (text(entry.mime) && !SUPPORTED_MIME.has(text(entry.mime))) {
    errors.push(`${where}.mime: only image/jpeg, image/png and image/webp are accepted`);
  }
  if (text(entry.viewType) && !['exterior', 'interior', 'detail'].includes(text(entry.viewType))) {
    errors.push(`${where}.viewType: must be exterior, interior or detail`);
  }
  if (text(entry.depicts) && text(entry.depicts).length < 20) {
    errors.push(
      `${where}.depicts: state what the photograph shows and why it matches this row; ` +
        'a search title alone is not identity evidence',
    );
  }
}

function validateMarket(manifest: Record<string, unknown>, errors: string[]): string {
  const proposed = text(manifest.proposedMarketCode);
  const decision = manifest.marketDecision;

  if (decision == null) {
    if (proposed) {
      errors.push(
        `proposedMarketCode "${proposed}" has no marketDecision: assigning a market ` +
          '(including EG) is a reviewer decision, so the batch market stays "missing"',
      );
    }
    return 'missing';
  }
  if (!isRecord(decision)) {
    errors.push('marketDecision: must be an object or null');
    return 'missing';
  }

  const code = text(decision.marketCode);
  if (!MARKET_CODE.test(code)) {
    errors.push('marketDecision.marketCode: must be a two-letter uppercase market code');
  }
  if (proposed && code && proposed !== code) {
    errors.push('proposedMarketCode must equal marketDecision.marketCode');
  }
  for (const field of ['decidedBy', 'rationale', 'evidenceUrl']) {
    if (!text(decision[field])) errors.push(`marketDecision.${field}: required non-empty string`);
  }
  if (!validDate(text(decision.decidedAt))) {
    errors.push('marketDecision.decidedAt: must be a real YYYY-MM-DD date');
  }
  const evidence = urlHostAndPath(text(decision.evidenceUrl));
  if (text(decision.evidenceUrl) && !evidence) {
    errors.push('marketDecision.evidenceUrl: must be an https URL a reviewer can re-read');
  }
  return MARKET_CODE.test(code) ? code : 'missing';
}

/**
 * Validate completeness and internal consistency only. `ok: true` means "ready for
 * human licence and identity review", never "licensed, attached or publishable".
 */
export function validateBatchImageManifest(manifest: unknown): BatchImageManifestVerdict {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isRecord(manifest)) {
    return {
      ok: false,
      errors: ['manifest must be a JSON object with an entries array'],
      warnings,
      summary: { entries: 0, byLicenseType: {}, market: 'missing', attachesOrPublishes: false },
    };
  }

  const entries = Array.isArray(manifest.entries) ? manifest.entries : null;
  if (!entries) errors.push('entries: required array (use [] when no picture is proposed)');

  const byLicenseType: Record<string, number> = {};
  const seenRecordAndSha = new Set<string>();
  const recordBySha = new Map<string, string>();

  for (const [index, entry] of (entries ?? []).entries()) {
    validateEntry(entry, index, errors, warnings);
    if (!isRecord(entry)) continue;
    const licenseType = text(entry.licenseType);
    if (licenseType) byLicenseType[licenseType] = (byLicenseType[licenseType] ?? 0) + 1;

    const recordId = text(entry.recordId);
    const sha256 = text(entry.sha256);
    if (recordId && sha256) {
      const key = `${recordId}\0${sha256}`;
      if (seenRecordAndSha.has(key)) {
        errors.push(`entries[${index}]: duplicate recordId + sha256 proposal`);
      }
      seenRecordAndSha.add(key);
      const previousRecord = recordBySha.get(sha256);
      if (previousRecord && previousRecord !== recordId) {
        errors.push(
          `entries[${index}].sha256: same downloaded file is proposed for both ` +
            `"${previousRecord}" and "${recordId}"; one photograph cannot prove two rows`,
        );
      } else {
        recordBySha.set(sha256, recordId);
      }
    }
  }

  const market = validateMarket(manifest, errors);
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    summary: {
      entries: entries?.length ?? 0,
      byLicenseType,
      market,
      attachesOrPublishes: false,
    },
  };
}
