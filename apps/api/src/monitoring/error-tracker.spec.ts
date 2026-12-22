import type { Logger } from 'pino';
import { ErrorTracker, parseDsn, parseFrames } from './error-tracker';
import type { FetchLike } from './error-tracker';
import { MetricsRegistry } from './metrics.registry';

const DSN = 'https://publickey123@errors.example.test/42';

function logger() {
  return { error: jest.fn(), warn: jest.fn() } as unknown as Logger;
}

function tracker(dsn: string | null, fetchImpl?: FetchLike) {
  const metrics = new MetricsRegistry();
  const log = logger();
  const instance = new ErrorTracker({
    dsn,
    release: 'sha-test',
    environment: 'test',
    metrics,
    logger: log,
    ...(fetchImpl ? { fetchImpl } : {}),
  });
  return { instance, metrics, log };
}

describe('parseDsn', () => {
  it('turns a DSN into the envelope endpoint', () => {
    expect(parseDsn(DSN)).toEqual({
      endpoint:
        'https://errors.example.test/api/42/envelope/?sentry_key=publickey123&sentry_version=7',
      dsn: DSN,
      project: '42',
    });
  });

  it('refuses what cannot carry an envelope', () => {
    expect(parseDsn(null)).toBeNull();
    expect(parseDsn('')).toBeNull();
    expect(parseDsn('not a url')).toBeNull();
    expect(parseDsn('https://errors.example.test/42')).toBeNull();
    expect(parseDsn('https://key@errors.example.test/')).toBeNull();
  });
});

describe('parseFrames', () => {
  it('reads V8 frames oldest first and skips lines that are not frames', () => {
    const frames = parseFrames(
      [
        'Error: boom',
        '    at handler (/app/src/a.ts:10:5)',
        '    at async /app/src/b.ts:20:7',
      ].join('\n'),
    );
    expect(frames).toEqual([
      { function: '<anonymous>', filename: '/app/src/b.ts', lineno: 20, colno: 7 },
      { function: 'handler', filename: '/app/src/a.ts', lineno: 10, colno: 5 },
    ]);
    expect(parseFrames(undefined)).toEqual([]);
  });
});

describe('ErrorTracker', () => {
  it('is disabled without a DSN and writes the event to the log instead', () => {
    const fetchImpl = jest.fn();
    const { instance, metrics, log } = tracker(null, fetchImpl as unknown as FetchLike);
    instance.capture(new Error('boom'), { source: 'unhandled', requestId: 'r1' });
    expect(instance.enabled).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(log.error).toHaveBeenCalledTimes(1);
    const [payload, message] = (log.error as jest.Mock).mock.calls[0];
    expect(String(message)).toContain('no SENTRY_DSN');
    expect(payload.event.exception.values[0]).toMatchObject({ type: 'Error', value: 'boom' });
    expect(payload.event.release).toBe('sha-test');
    expect(metrics.render()).toContain('error_events_total{source="unhandled"} 1');
  });

  it('sends a scrubbed Sentry envelope when a DSN is configured', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    const { instance, metrics } = tracker(DSN, fetchImpl as unknown as FetchLike);
    // Fixed ids on purpose: a random 16-char span id that comes out all digits
    // is indistinguishable from a card number, so the PII scrubber masks it
    // (pii.ts card pattern) and this assertion flaked roughly once in 1900 runs.
    const trace = {
      requestId: 'req-9',
      traceId: 'a3f1c9d2e4b57860f1a2c3d4e5b67890',
      spanId: 'b4d19f2c6a8e5301',
      continued: false,
    };
    instance.capture(new Error('no row for ali@example.com'), {
      source: 'http_5xx',
      requestId: 'req-9',
      trace,
      method: 'GET',
      route: '/vehicles/:id',
      statusCode: 500,
    });
    await new Promise((resolve) => setImmediate(resolve));

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(
      'https://errors.example.test/api/42/envelope/?sentry_key=publickey123&sentry_version=7',
    );
    expect(init.method).toBe('POST');
    expect(init.headers['content-type']).toBe('application/x-sentry-envelope');

    const lines = String(init.body).trim().split('\n');
    expect(lines).toHaveLength(3);
    const header = JSON.parse(lines[0]);
    expect(header.dsn).toBe(DSN);
    expect(header.event_id).toMatch(/^[0-9a-f]{32}$/);
    expect(JSON.parse(lines[1])).toEqual({
      type: 'event',
      content_type: 'application/json',
      length: expect.any(Number),
    });
    const event = JSON.parse(lines[2]);
    expect(event.exception.values[0].value).toBe('no row for [email]');
    expect(event.tags).toMatchObject({
      source: 'http_5xx',
      request_id: 'req-9',
      method: 'GET',
      route: '/vehicles/:id',
      status_code: '500',
      trace_id: trace.traceId,
    });
    expect(event.contexts.trace).toEqual({
      type: 'trace',
      trace_id: trace.traceId,
      span_id: trace.spanId,
    });
    expect(event.transaction).toBe('GET /vehicles/:id');
    expect(metrics.render()).toContain('error_reports_total{result="delivered"} 1');
  });

  it('delivers a span id made only of digits instead of masking it as a card', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    const { instance } = tracker(DSN, fetchImpl as unknown as typeof fetch);
    // 16 hex characters, all of them digits: the shape that used to arrive at
    // Sentry as [card] and break the trace.
    const trace = {
      requestId: 'req-9',
      traceId: '12345678901234567890123456789012',
      spanId: '3577221546520622',
      continued: false,
    };
    instance.capture(new Error('boom'), { source: 'http_5xx', requestId: 'req-9', trace });
    await new Promise((resolve) => setImmediate(resolve));

    const [, init] = fetchImpl.mock.calls[0] as [string, { body: string }];
    const event = JSON.parse(String(init.body).split('\n')[2]);
    expect(event.contexts.trace).toEqual({
      type: 'trace',
      trace_id: trace.traceId,
      span_id: trace.spanId,
    });
    expect(event.tags.trace_id).toBe(trace.traceId);
  });

  it('reports a failed delivery without failing the request', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new Error('offline at 203.0.113.5'));
    const { instance, metrics, log } = tracker(DSN, fetchImpl as unknown as FetchLike);
    expect(() => instance.capture(new Error('boom'), { source: 'unhandled' })).not.toThrow();
    await new Promise((resolve) => setImmediate(resolve));
    expect(log.warn).toHaveBeenCalled();
    expect(String((log.warn as jest.Mock).mock.calls[0][0].err)).toContain('[ip]');
    expect(metrics.render()).toContain('error_reports_total{result="failed"} 1');
  });

  it('counts a non-2xx answer as a delivery result, not a crash', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({ ok: false, status: 429 });
    const { instance, metrics } = tracker(DSN, fetchImpl as unknown as FetchLike);
    instance.capture(new Error('boom'), { source: 'unhandled' });
    await new Promise((resolve) => setImmediate(resolve));
    expect(metrics.render()).toContain('error_reports_total{result="http_429"} 1');
  });

  it('describes a thrown non-Error value', () => {
    const { instance } = tracker(null);
    const event = instance.buildEvent('a string with ali@example.com', { source: 'unhandled' });
    expect(event.exception.values[0]).toEqual({
      type: 'NonError',
      value: 'a string with [email]',
    });
    expect(event.contexts.trace).toBeUndefined();
  });

  it('never throws, even when building the event fails', () => {
    const { instance, log } = tracker(DSN, jest.fn() as unknown as typeof fetch);
    const broken = {
      get message(): string {
        throw new Error('getter exploded');
      },
    };
    const error = new Error('x');
    Object.defineProperty(error, 'message', {
      get() {
        throw new Error('getter exploded for ali@example.com');
      },
    });
    expect(() => instance.capture(error, { source: 'unhandled' })).not.toThrow();
    expect(log.warn).toHaveBeenCalled();
    expect(String((log.warn as jest.Mock).mock.calls[0][0].err)).toContain('[email]');
    expect(broken).toBeDefined();
  });
});
