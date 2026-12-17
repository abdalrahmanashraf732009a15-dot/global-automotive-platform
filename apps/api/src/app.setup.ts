import { INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { DestinationStream } from 'pino';
import { AppConfig } from './config/env';
import { ErrorFilter } from './common/error.filter';
import { buildLogger, httpLogger } from './common/logger';
import { requestIdMiddleware } from './common/request-id';
import { ErrorTracker } from './monitoring/error-tracker';
import { MetricsRegistry } from './monitoring/metrics.registry';
import { traceMiddleware } from './monitoring/trace-context';
import { mountSwagger } from './openapi/swagger';
import { API_PREFIX, UNVERSIONED_ROUTES, legacyRedirectTarget } from './config/api-version';

/** Shared by main.ts and the integration tests so both run the same pipeline. */
export function configureApp(
  app: INestApplication,
  cfg: AppConfig,
  logStream?: DestinationStream,
): void {
  /* WP63: the pre-versioning surface answers a redirect before anything else runs, so a
     legacy client is sent to its versioned route instead of being counted, logged and rate
     limited as though it had reached a real one. Registered first on purpose: everything
     below this line assumes the request is going to a route the app serves. */
  app.use((req: Request, res: Response, next: NextFunction) => {
    const target = legacyRedirectTarget(req.originalUrl ?? req.url ?? '');
    if (target === null) {
      next();
      return;
    }
    res.setHeader('Location', target);
    res.setHeader('Link', `</${API_PREFIX}>; rel="successor-version"`);
    res.status(308).end();
  });
  /* WP63: every controller route is served under the version. The health and metrics routes
     are excluded because the deployment polls and scrapes them at their unversioned paths. */
  app.setGlobalPrefix(API_PREFIX, {
    exclude: UNVERSIONED_ROUTES.map((path) => ({ path, method: RequestMethod.ALL })),
  });
  const logger = buildLogger(cfg.logLevel, logStream);
  /* The registry the module already provides, so the error tracker writes to
     the same counters the scrape renders. */
  const tracker = new ErrorTracker({
    dsn: cfg.sentryDsn,
    release: cfg.buildSha,
    environment: process.env.NODE_ENV ?? 'development',
    metrics: app.get(MetricsRegistry),
    logger,
  });
  if (cfg.trustProxyHops > 0)
    (app.getHttpAdapter().getInstance() as { set(k: string, v: unknown): void }).set(
      'trust proxy',
      cfg.trustProxyHops,
    );
  app.use(requestIdMiddleware);
  // After the request id (it stores it) and before the HTTP logger, so every
  // line pino writes for this request carries the trace ids.
  app.use(traceMiddleware());
  app.use(httpLogger(logger));
  app.use(helmet());
  app.use(cookieParser());
  /* CORS is not configured here: SecurityModule's CorsAllowlistMiddleware owns it, so
     the allowlist that answers a request and the allowlist that refuses one are the
     same list (docs/security/owasp-checklist.md, A05). */
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new ErrorFilter(tracker));
  // WP39: Swagger UI at /api/docs, the same document at /api/docs-json (./openapi/swagger.ts).
  mountSwagger(app);
}
