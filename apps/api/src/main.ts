import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { loadConfig, proxyStartupWarnings } from './config/env';
import { buildLogger } from './common/logger';

async function bootstrap(): Promise<void> {
  const cfg = loadConfig();
  const bootLogger = buildLogger(cfg.logLevel);
  for (const w of proxyStartupWarnings(cfg, process.env.NODE_ENV)) bootLogger.warn(w);
  const app = await NestFactory.create(AppModule.register(cfg), { bufferLogs: false });
  configureApp(app, cfg);
  app.enableShutdownHooks();
  await app.listen(cfg.port);
}

void bootstrap();
