import type { NextFunction, Request, Response } from 'express';
import {
  currentTrace,
  formatTraceparent,
  newTraceIds,
  parseTraceparent,
  traceMiddleware,
} from './trace-context';

const TRACE = '4bf92f3577b34da6a3ce929d0e0e4736';
const SPAN = '00f067aa0ba902b7';

describe('trace context', () => {
  it('reads a valid traceparent', () => {
    expect(parseTraceparent(`00-${TRACE}-${SPAN}-01`)).toEqual({
      traceId: TRACE,
      spanId: SPAN,
      flags: '01',
    });
  });

  it('ignores anything that is not a usable traceparent', () => {
    expect(parseTraceparent(undefined)).toBeNull();
    expect(parseTraceparent('')).toBeNull();
    expect(parseTraceparent(`00-${TRACE}-${SPAN}`)).toBeNull();
    expect(parseTraceparent(`00-${'0'.repeat(32)}-${SPAN}-01`)).toBeNull();
    expect(parseTraceparent(`00-${TRACE}-${'0'.repeat(16)}-01`)).toBeNull();
    expect(parseTraceparent(`ff-${TRACE}-${SPAN}-01`)).toBeNull();
    expect(parseTraceparent(`00-${TRACE.toUpperCase()}-${SPAN}-01`)).toBeNull();
    expect(parseTraceparent(`00-${TRACE}-${SPAN}-01-extra`)).toBeNull();
  });

  it('generates ids of the right width when there is no parent', () => {
    const ids = newTraceIds('req-1');
    expect(ids.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(ids.spanId).toMatch(/^[0-9a-f]{16}$/);
    expect(ids.requestId).toBe('req-1');
    expect(ids.continued).toBe(false);
    expect(newTraceIds('req-1').traceId).not.toBe(ids.traceId);
  });

  it('continues a parent trace and keeps its sampling flag', () => {
    const parent = parseTraceparent(`00-${TRACE}-${SPAN}-00`)!;
    const ids = newTraceIds('req-2', parent);
    expect(ids.traceId).toBe(TRACE);
    expect(ids.continued).toBe(true);
    expect(formatTraceparent(ids, false)).toBe(`00-${TRACE}-${ids.spanId}-00`);
  });

  it('stores the ids for the rest of the request and answers with a traceparent', () => {
    const headers: Record<string, string> = {};
    const res = {
      setHeader: (name: string, value: string) => {
        headers[name] = value;
      },
    } as unknown as Response;
    const req = {
      id: 'req-3',
      header: (name: string) => (name === 'traceparent' ? `00-${TRACE}-${SPAN}-01` : undefined),
    } as unknown as Request;
    let seen = currentTrace();
    const next: NextFunction = () => {
      seen = currentTrace();
    };

    traceMiddleware()(req, res, next);

    expect(seen?.traceId).toBe(TRACE);
    expect(seen?.requestId).toBe('req-3');
    expect(seen?.continued).toBe(true);
    expect(headers.traceparent).toMatch(new RegExp(`^00-${TRACE}-[0-9a-f]{16}-01$`));
    // Outside the callback the store is empty again.
    expect(currentTrace()).toBeUndefined();
  });

  it('starts a trace for a request with no ids and marks it sampled', () => {
    const headers: Record<string, string> = {};
    const res = {
      setHeader: (name: string, value: string) => {
        headers[name] = value;
      },
    } as unknown as Response;
    const req = { header: () => undefined } as unknown as Request;
    let seen = currentTrace();
    traceMiddleware()(req, res, () => {
      seen = currentTrace();
    });
    expect(seen?.requestId).toBe('unknown');
    expect(headers.traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
  });
});
