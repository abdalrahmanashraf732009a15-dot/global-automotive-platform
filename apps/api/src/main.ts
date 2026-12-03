import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { loadConfig } from './config/env';

async function bootstrap(): Promise<void> {
  const cfg = loadConfig();
  const app = await NestFactory.create(AppModule.register(cfg), { bufferLogs: false });
  configureApp(app, cfg);
  app.enableShutdownHooks();
  await app.listen(cfg.port);
}

void bootstrap();
