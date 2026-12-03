import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { DestinationStream } from 'pino';
import { AppConfig } from './config/env';
import { ErrorFilter } from './common/error.filter';
import { buildLogger, httpLogger } from './common/logger';
import { requestIdMiddleware } from './common/request-id';

export function buildOpenApi(app: INestApplication): OpenAPIObject {
  const doc = new DocumentBuilder()
    .setTitle('Global Automotive Platform API')
    .setDescription(
      'Stage 02 skeleton. Generated from the controllers and DTOs, not written by hand.',
    )
    .setVersion('0.2.0')
    .addBearerAuth()
    .addCookieAuth('gap_rt')
    .build();
  return SwaggerModule.createDocument(app, doc);
}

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
  SwaggerModule.setup('docs', app, () => buildOpenApi(app), { jsonDocumentUrl: 'docs-json' });
}
