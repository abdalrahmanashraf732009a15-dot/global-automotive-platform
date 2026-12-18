/**
 * Request and trace identity for one request, carried through everything that
 * request touches.
 *
 * Two ids travel with every log line and every error report:
 *
 * - `requestId`: the ULID (or the accepted incoming `x-request-id`) that is
 *   already echoed in the `x-request-id` response header and in the error body.
 * - `traceId` / `spanId`: W3C Trace Context. An incoming `traceparent` header
 *   is honoured so the API joins a trace started by a proxy or the web app; a
 *   request with no valid header gets a new trace. The response carries a
 *   `traceparent` for the same trace with the API's own span id, which is what
 *   the specification says a server must return.
 *
 * The store is async-local, so the logger's mixin and the error tracker read
 * the ids without every call site passing them along.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface TraceIds {
  requestId: string;
  traceId: string;
  spanId: string;
  /** True when the ids came from an incoming traceparent, i.e. the API did not start the trace. */
  continued: boolean;
}

const storage = new AsyncLocalStorage<TraceIds>();

/** The ids of the request being handled, or undefined outside a request. */
export function currentTrace(): TraceIds | undefined {
  return storage.getStore();
}

const TRACEPARENT =
  /^(?<version>[0-9a-f]{2})-(?<traceId>[0-9a-f]{32})-(?<spanId>[0-9a-f]{16})-(?<flags>[0-9a-f]{2})$/;

export interface ParsedTraceparent {
  traceId: string;
  spanId: string;
  /** "01" means the caller sampled this trace. */
  flags: string;
}

/**
 * A traceparent is valid when it is version 00 (or a later version the spec
 * says to read as 00), and neither id is all zeros. Anything else is ignored
 * and the API starts a new trace rather than trusting a malformed header.
 */
export function parseTraceparent(header: string | undefined): ParsedTraceparent | null {
  if (!header) return null;
  const match = TRACEPARENT.exec(header.trim());
  if (!match?.groups) return null;
  const { version, traceId, spanId, flags } = match.groups;
  if (version === 'ff') return null;
  if (/^0+$/.test(traceId) || /^0+$/.test(spanId)) return null;
  return { traceId, spanId, flags };
}

export function newTraceIds(requestId: string, parent?: ParsedTraceparent | null): TraceIds {
  return {
    requestId,
    traceId: parent?.traceId ?? randomBytes(16).toString('hex'),
    spanId: randomBytes(8).toString('hex'),
    continued: parent !== null && parent !== undefined,
  };
}

export function formatTraceparent(
  ids: Pick<TraceIds, 'traceId' | 'spanId'>,
  sampled = true,
): string {
  return `00-${ids.traceId}-${ids.spanId}-${sampled ? '01' : '00'}`;
}

/**
 * Runs the rest of the request inside the trace store. Registered after the
 * request id middleware, because the request id is part of what it stores.
 */
export function traceMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    const requestId = (req as Request & { id?: string }).id ?? 'unknown';
    const parent = parseTraceparent(req.header('traceparent'));
    const ids = newTraceIds(requestId, parent);
    res.setHeader('traceparent', formatTraceparent(ids, parent ? parent.flags === '01' : true));
    storage.run(ids, () => next());
  };
}
