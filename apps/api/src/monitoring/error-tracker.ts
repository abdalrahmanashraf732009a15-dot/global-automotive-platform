/**
 * Error tracking in the Sentry protocol, without a paid service.
 *
 * A DSN is the whole configuration. When `SENTRY_DSN` is set, an error is sent
 * as a Sentry envelope (`POST <dsn>/api/<project>/envelope/`) to whatever
 * endpoint the DSN names, which is how a self-hosted Sentry, GlitchTip or any
 * other implementation of the same protocol receives it: all of them are free
 * to self-host, and none of them is required for the API to work. When
 * `SENTRY_DSN` is unset nothing is sent over the network and the event is
 * written to the structured log instead, so the same event can be collected
 * later without changing the code.
 *
 * Two guarantees this file owes the request path:
 *
 * 1. `capture()` never throws. Tracking is an observer; it cannot fail a
 *    response that would otherwise have succeeded.
 * 2. Nothing leaves the process unscrubbed: the event is built from the
 *    scrubbed message, a scrubbed stack and a small fixed set of tags, never
 *    from the request body, headers or query string.
 */
import { randomBytes } from 'node:crypto';
import type { Logger } from 'pino';
import type { Counter } from './metrics.registry';
import { MetricsRegistry } from './metrics.registry';
import { scrubDeep, scrubStack, scrubText } from './pii';
import type { TraceIds } from './trace-context';

export interface SentryTarget {
  /** Where envelopes go. Contains the project key, so it is never logged. */
  endpoint: string;
  /** The DSN as configured, echoed in the envelope header. */
  dsn: string;
  project: string;
}

/** Parses `https://<key>@<host>/<project>` into the envelope endpoint. */
export function parseDsn(dsn: string | null | undefined): SentryTarget | null {
  if (!dsn) return null;
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    return null;
  }
  const key = url.username;
  const project = url.pathname.replace(/^\/+/, '').replace(/\/+$/, '');
  if (!key || !project || !url.host) return null;
  return {
    endpoint: `${url.protocol}//${url.host}/api/${project}/envelope/?sentry_key=${key}&sentry_version=7`,
    dsn,
    project,
  };
}

export type ErrorSource = 'unhandled' | 'http_5xx';

export interface ErrorContext {
  source: ErrorSource;
  requestId?: string;
  trace?: TraceIds;
  method?: string;
  /** Route pattern, never the URL: a URL carries personal data. */
  route?: string;
  statusCode?: number;
}

export interface SentryFrame {
  filename: string;
  function: string;
  lineno: number;
  colno?: number;
}

/** V8 stack lines to Sentry frames, oldest frame first as the protocol expects. */
export function parseFrames(stack: string | undefined): SentryFrame[] {
  if (!stack) return [];
  const frames: SentryFrame[] = [];
  for (const line of stack.split('\n')) {
    const match =
      /^\s*at\s+(?:(?<fn>[^()]+?)\s+\()?(?<file>[^()]+?):(?<line>\d+):(?<col>\d+)\)?$/.exec(line);
    if (!match?.groups) continue;
    frames.push({
      function: (match.groups.fn ?? '<anonymous>').trim(),
      // "at async /app/b.ts:1:1" has no function name: the keyword is not a path.
      filename: match.groups.file.replace(/^async\s+/, ''),
      lineno: Number(match.groups.line),
      colno: Number(match.groups.col),
    });
  }
  return frames.reverse();
}

export interface SentryEvent {
  event_id: string;
  timestamp: string;
  level: 'error';
  platform: 'node';
  logger: string;
  release: string;
  environment: string;
  transaction?: string;
  tags: Record<string, string>;
  contexts: { trace?: { type: 'trace'; trace_id: string; span_id: string } };
  exception: {
    values: Array<{ type: string; value: string; stacktrace?: { frames: SentryFrame[] } }>;
  };
  sdk: { name: string; version: string };
}

export interface FetchResponse {
  ok: boolean;
  status: number;
}

// The API's Node-only TypeScript lib does not declare the DOM RequestInfo alias.
type RequestInfo = string | URL | Request;

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<FetchResponse>;

export interface ErrorTrackerOptions {
  dsn: string | null;
  release: string;
  environment: string;
  metrics: MetricsRegistry;
  logger: Logger;
  /** Injected so tests can assert the envelope without a network. */
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}

export class ErrorTracker {
  private readonly target: SentryTarget | null;
  private readonly events: Counter;
  private readonly reports: Counter;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;

  constructor(private readonly options: ErrorTrackerOptions) {
    this.target = parseDsn(options.dsn);
    this.events = options.metrics.counter(
      'error_events_total',
      'Errors captured for tracking, by where they came from.',
      ['source'],
    );
    this.reports = options.metrics.counter(
      'error_reports_total',
      'Attempts to deliver a captured error to a Sentry-compatible endpoint, by result.',
      ['result'],
    );
    this.fetchImpl = options.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
    this.timeoutMs = options.timeoutMs ?? 3000;
  }

  /** True when a DSN is configured and envelopes will be sent. */
  get enabled(): boolean {
    return this.target !== null;
  }

  capture(error: unknown, context: ErrorContext): void {
    try {
      const event = this.buildEvent(error, context);
      this.events.inc({ source: context.source });
      if (!this.target) {
        // No DSN: the event is still the record. One JSON line, same shape a
        // collector would have received, so nothing has to be re-derived later.
        this.options.logger.error({ event }, 'error captured (no SENTRY_DSN: logged only)');
        return;
      }
      void this.send(event);
    } catch (inner) {
      try {
        this.options.logger.warn(
          { err: scrubText(inner instanceof Error ? inner.message : String(inner)) },
          'error tracking failed; the error itself is unaffected',
        );
      } catch {
        /* nothing left to do: tracking must not throw */
      }
    }
  }

  buildEvent(error: unknown, context: ErrorContext): SentryEvent {
    const { type, value, stack } = describe(error);
    const frames = parseFrames(scrubStack(stack));
    const tags: Record<string, string> = { source: context.source };
    if (context.requestId) tags.request_id = context.requestId;
    if (context.method) tags.method = context.method;
    if (context.route) tags.route = context.route;
    if (context.statusCode !== undefined) tags.status_code = String(context.statusCode);
    if (context.trace) tags.trace_id = context.trace.traceId;

    return {
      event_id: randomBytes(16).toString('hex'),
      timestamp: new Date().toISOString(),
      level: 'error',
      platform: 'node',
      logger: 'gap-api',
      release: this.options.release,
      environment: this.options.environment,
      ...(context.route && context.method
        ? { transaction: `${context.method} ${context.route}` }
        : {}),
      tags,
      contexts: {
        ...(context.trace
          ? {
              trace: {
                type: 'trace' as const,
                trace_id: context.trace.traceId,
                span_id: context.trace.spanId,
              },
            }
          : {}),
      },
      exception: {
        values: [
          {
            type,
            value,
            ...(frames.length > 0 ? { stacktrace: { frames } } : {}),
          },
        ],
      },
      sdk: { name: 'gap-api/sentry-protocol', version: '0.2.0' },
    };
  }

  /** The three newline-delimited JSON documents a Sentry envelope is made of. */
  buildEnvelope(event: SentryEvent): string {
    const payload = JSON.stringify(scrubDeep(event));
    return (
      `${JSON.stringify({
        event_id: event.event_id,
        sent_at: new Date().toISOString(),
        dsn: this.target?.dsn,
      })}\n` +
      `${JSON.stringify({ type: 'event', content_type: 'application/json', length: payload.length })}\n` +
      `${payload}\n`
    );
  }

  private async send(event: SentryEvent): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(this.target!.endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/x-sentry-envelope' },
        body: this.buildEnvelope(event),
        signal: controller.signal,
      });
      this.reports.inc({ result: response.ok ? 'delivered' : `http_${response.status}` });
    } catch (err) {
      this.reports.inc({ result: 'failed' });
      this.options.logger.warn(
        { err: scrubText(err instanceof Error ? err.message : String(err)) },
        'error report could not be delivered',
      );
    } finally {
      clearTimeout(timer);
    }
  }
}

function describe(error: unknown): { type: string; value: string; stack?: string } {
  if (error instanceof Error)
    return {
      type: error.name || 'Error',
      value: scrubText(error.message) || '(no message)',
      stack: error.stack,
    };
  return { type: 'NonError', value: scrubText(String(error)).slice(0, 500) || '(empty)' };
}
