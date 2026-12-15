import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { DestinationStream } from 'pino';
import { AppConfig } from './config/env';
import { ErrorFilter } from './common/error.filter';
import { buildLogger, httpLogger } from './common/logger';
import { requestIdMiddleware } from './common/request-id';
import { mountSwagger } from './openapi/swagger';

/** Shared by main.ts and the integration tests so both run the same pipeline. */
export function configureApp(
  app: INestApplication,
  cfg: AppConfig,
  logStream?: DestinationStream,
): void {
  const logger = buildLogger(cfg.logLevel, logStream);
  if (cfg.trustProxyHops > 0)
    (app.getHttpAdapter().getInstance() as { set(k: string, v: unknown): void }).set(
      'trust proxy',
      cfg.trustProxyHops,
    );
  app.use(requestIdMiddleware);
  app.use(httpLogger(logger));
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: cfg.webOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
  });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new ErrorFilter());
  // WP39: Swagger UI at /api/docs, the same document at /api/docs-json (./openapi/swagger.ts).
  mountSwagger(app);
}
