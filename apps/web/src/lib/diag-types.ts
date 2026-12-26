/**
 * DIAGNOSTIC (temporary, removed before acceptance): the shape of one recorded
 * `/vehicles` request, shared by the API client and the writer.
 *
 * This module holds types only. It imports nothing, so a client bundle that
 * imports a type from it pulls in no runtime and no `node:fs`.
 */

export type DiagOutcome = 'ok' | 'http_error' | 'timeout' | 'abort' | 'transport' | 'unreadable';

/** A free-text filter is recorded as presence and length, never as its value. */
export interface DiagTextMeta {
  present: true;
  length: number;
}

export type DiagFieldMeta = string | number | boolean | DiagTextMeta;

export interface DiagRecord {
  diag: string;
  path: '/vehicles';
  make: 'toyota';
  query: Record<string, DiagFieldMeta>;
  status: number | null;
  count: number | null;
  outcome: DiagOutcome;
  ms: number;
}

export interface DiagEvent {
  outcome: DiagOutcome;
  status: number | null;
  count: number | null;
  ms: number;
  filters: Record<string, unknown>;
}

/** Called once per `/vehicles` request. Undefined when the gate is closed.
 *
 *  The API client awaits it with a short bound, so the line is usually on disk
 *  before the throw leaves this module — but the bound can end first. An absent
 *  line is therefore missing evidence, not a finding that the request was not
 *  observed. */
export type DiagSink = (event: DiagEvent) => Promise<void>;
