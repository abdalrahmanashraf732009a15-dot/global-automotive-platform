import 'server-only';
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { DiagEvent, DiagFieldMeta, DiagRecord, DiagSink } from './diag-types';

/**
 * DIAGNOSTIC (temporary, removed before acceptance): one line per `/vehicles`
 * request the Search page makes for the navigation a test names.
 *
 * This module writes to disk, so it is server-only and only the Search page
 * imports it. The API client receives the sink as a plain callback whose type
 * lives in `diag-types`, which keeps this file out of every other import graph.
 *
 * Three gates, all checked before anything is written:
 *
 *  - DIAG_SEARCH_DIR is set (the job sets it; a deployment does not);
 *  - the id in the URL is a UUID, so a visitor's own query string cannot name a file;
 *  - the request's own `make` filter is the one constant this diagnostic covers.
 *
 * The line is metadata, not a log: no URL, no header, no cookie, no body, no
 * connection string, and no free-text value.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const COVERED_MAKE = 'toyota';

/** Numbers and the sort enum are recorded as themselves; free text as presence
 *  and length only, so a value a visitor typed never reaches the file. */
const NUMERIC = new Set(['year', 'take', 'skip']);
const ENUM = { sort: new Set(['make', 'year-desc', 'price-asc', 'price-desc']) } as const;

export function diagIdFrom(params: Record<string, string | string[] | undefined>): string | null {
  const raw = params.diag;
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' && UUID.test(value) ? value : null;
}

function fieldMeta(field: string, value: unknown): DiagFieldMeta | null {
  if (value === undefined || value === null || value === '' || value === false) return null;
  if (Array.isArray(value)) return { present: true, length: value.length };
  if (NUMERIC.has(field) && typeof value === 'number' && Number.isFinite(value)) return value;
  if (field in ENUM) {
    const allowed = ENUM[field as keyof typeof ENUM];
    return typeof value === 'string' && allowed.has(value as never) ? value : null;
  }
  if (field === 'make') return String(value) === COVERED_MAKE ? COVERED_MAKE : null;
  if (typeof value === 'string') return { present: true, length: value.length };
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  return { present: true, length: 0 };
}

const FIELDS = [
  'make',
  'q',
  'model',
  'body',
  'fuel',
  'transmission',
  'year',
  'take',
  'skip',
  'sort',
] as const;

function recordFrom(diag: string, event: DiagEvent): DiagRecord | null {
  if (String(event.filters.make ?? '') !== COVERED_MAKE) return null;
  const query: Record<string, DiagFieldMeta> = {};
  for (const field of FIELDS) {
    const meta = fieldMeta(field, event.filters[field]);
    if (meta !== null) query[field] = meta;
  }
  return {
    diag,
    path: '/vehicles',
    make: COVERED_MAKE,
    query,
    status: event.status,
    count: event.count,
    outcome: event.outcome,
    ms: event.ms,
  };
}

/** The sink the Search page hands to the API client, or undefined when the
 *  diagnostic is off, the id is not a UUID, or the directory is unset. */
export function diagSinkFor(diag: string | null): DiagSink | undefined {
  const dir = process.env.DIAG_SEARCH_DIR;
  if (!diag || !dir) return undefined;
  return async (event: DiagEvent): Promise<void> => {
    const record = recordFrom(diag, event);
    if (!record) return;
    try {
      await mkdir(dir, { recursive: true });
      await appendFile(join(dir, `${diag}.jsonl`), `${JSON.stringify(record)}\n`, 'utf8');
    } catch {
      /* A diagnostic that cannot write must not change what the page does. */
    }
  };
}
