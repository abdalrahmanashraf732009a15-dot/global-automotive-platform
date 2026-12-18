import { INestApplication, ValidationPipe } from '@nestjs/common';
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

/** Shared by main.ts and the integration tests so both run the same pipeline. */
export function configureApp(
  app: INestApplication,
  cfg: AppConfig,
  logStream?: DestinationStream,
): void {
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
  mountSwagger(app);
}
