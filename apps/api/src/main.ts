import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { loadConfig, proxyStartupWarnings } from './config/env';
import { assertPhaseAllowed } from './config/phase';
import { buildLogger } from './common/logger';

async function bootstrap(): Promise<void> {
  const cfg = loadConfig();
  // Phase boundary: refuse public/commercial mode, and any production origin, until the
  // licensed-assets flag is set. Throws before Nest is created, so it fails loudly at boot.
  assertPhaseAllowed({
    phase: process.env.GAP_PHASE,
    licensedAssetsConfirmed: process.env.GAP_LICENSED_ASSETS_CONFIRMED,
    webOrigins: cfg.webOrigins,
    nodeEnv: process.env.NODE_ENV,
    /* META-011: the preview phase is bound to Vercel's own description of this
       deployment, so a preview value on a production deployment cannot pass. */
    vercelEnv: process.env.VERCEL_ENV,
    vercelUrl: process.env.VERCEL_URL,
    vercelBranchUrl: process.env.VERCEL_BRANCH_URL,
    publicRegistrationOpen: cfg.publicRegistrationOpen,
  });
  const bootLogger = buildLogger(cfg.logLevel);
  for (const w of proxyStartupWarnings(cfg, process.env.NODE_ENV)) bootLogger.warn(w);
  const app = await NestFactory.create(AppModule.register(cfg), { bufferLogs: false });
  configureApp(app, cfg);
  app.enableShutdownHooks();
  await app.listen(cfg.port);
}

void bootstrap();
