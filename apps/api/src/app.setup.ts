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
import { hiddenSurfaceMiddleware } from './common/hidden-surface.middleware';
import { traceMiddleware } from './monitoring/trace-context';
import { mountSwagger } from './openapi/swagger';
import { isProductionDeployment } from './config/surface-flags';
import {
  API_PREFIX,
  UNVERSIONED_ROUTES,
  isUnsupportedApiVersion,
  legacyRedirectTarget,
} from './config/api-version';
import { CorsAllowlistMiddleware } from './security/cors.middleware';
import { rejectJson } from './security/reject';

/** Shared by main.ts and the integration tests so both run the same pipeline. */
export function configureApp(
  app: INestApplication,
  cfg: AppConfig,
  logStream?: DestinationStream,
): void {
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
  const corsAllowlist = app.get(CorsAllowlistMiddleware);
  app.use((req: Request, res: Response, next: NextFunction) => {
    const url = req.originalUrl ?? req.url ?? '';
    if (isUnsupportedApiVersion(url)) {
      rejectJson(
        req,
        res,
        400,
        'UNSUPPORTED_API_VERSION',
        `Unsupported API version. Use /${API_PREFIX} for supported routes.`,
      );
      return;
    }
    const target = legacyRedirectTarget(url);
    if (target === null) {
      next();
      return;
    }
    // Answer browser preflight locally: browsers need not follow preflight redirects.
    // The destination still runs its usual CORS, rate limiting, auth and CSRF checks.
    corsAllowlist.use(req, res, () => {
      res.setHeader('Location', target);
      res.setHeader('Link', `</${API_PREFIX}>; rel="successor-version"`);
      res.status(308).end();
    });
  });
  app.use(cookieParser());
  /* The hidden surfaces answer 410 before any router sees them (order 060 WP57).
     Registered with the other express middleware, which configureApp mounts before
     app.init() mounts the module routers. */
  app.use(hiddenSurfaceMiddleware());
  /* CORS is not configured here: SecurityModule's CorsAllowlistMiddleware owns it, so
     the allowlist that answers a request and the allowlist that refuses one are the
     same list (docs/security/owasp-checklist.md, A05). */
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new ErrorFilter(tracker));
  // WP39: Swagger UI at /api/docs, the same document at /api/docs-json (./openapi/swagger.ts).
  // META-011: outside production the docs always mount; a production
  // deployment serves them only on the explicit OPENAPI_DOCS=public opt-in.
  if (cfg.openApiDocs === 'public' || !isProductionDeployment(process.env)) mountSwagger(app);
}
