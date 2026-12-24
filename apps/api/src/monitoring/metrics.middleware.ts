/**
 * HTTP metrics, recorded once per request when the response is finished.
 *
 * The route label is the matched route pattern (`/vehicles/:id`), never the
 * URL: a URL carries ids and query strings, which is both personal data and an
 * unbounded label space. A request that matched no route is `unmatched`, so a
 * scan of random paths cannot grow the series set.
 *
 * Registered as Nest middleware rather than an interceptor on purpose: a
 * request the rate limiter rejects with 429 never reaches an interceptor, and
 * a 429 is one of the numbers an alert has to see.
 */
import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import type { Counter, Gauge, Histogram } from './metrics.registry';
import { MetricsRegistry } from './metrics.registry';

export interface RoutedRequest {
  route?: { path?: string };
  baseUrl?: string;
}

/**
 * The route pattern a request matched, or `unmatched`.
 *
 * A wildcard path is not a route: Nest binds its own middleware with
 * `{*splat}`, and Express reports that as the matched route for a request that
 * matched nothing else, so a 404 would otherwise be labelled `/{*splat}`.
 */
export function routeLabel(req: RoutedRequest): string {
  const path = req.route?.path;
  if (!path || path.includes('*')) return 'unmatched';
  const full = `${req.baseUrl ?? ''}${path}`.replace(/\/+$/, '');
  return full === '' ? '/' : full;
}

@Injectable()
export class MetricsMiddleware implements NestMiddleware {
  private readonly requests: Counter;
  private readonly duration: Histogram;
  private readonly inFlight: Gauge;

  constructor(registry: MetricsRegistry) {
    this.requests = registry.counter(
      'http_requests_total',
      'HTTP requests handled, by method, matched route pattern and status code.',
      ['method', 'route', 'status'],
    );
    this.duration = registry.histogram(
      'http_request_duration_seconds',
      'Time from the start of the request to the response being finished, in seconds.',
      ['method', 'route'],
    );
    this.inFlight = registry.gauge('http_requests_in_flight', 'Requests currently being handled.', [
      'method',
    ]);
  }

  use(req: Request, res: Response, next: NextFunction): void {
    const method = req.method;
    const started = process.hrtime.bigint();
    this.inFlight.inc({ method });

    let recorded = false;
    const finish = (): void => {
      if (recorded) return;
      recorded = true;
      this.inFlight.dec({ method });
      const route = routeLabel(req);
      this.requests.inc({ method, route, status: String(res.statusCode) });
      this.duration.observe({ method, route }, Number(process.hrtime.bigint() - started) / 1e9);
    };
    // `close` fires for a client that goes away before `finish`; whichever
    // comes first is the one that records, so a request is never counted twice.
    res.on('finish', finish);
    res.on('close', finish);
    next();
  }
}
