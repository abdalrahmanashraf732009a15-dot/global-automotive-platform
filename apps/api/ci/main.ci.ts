import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import {
  applyQuotaProfile,
  loadConfig,
  proxyStartupWarnings,
  readQuotaProfile,
} from '../src/config/env';
import { assertPhaseAllowed } from '../src/config/phase';
import { buildLogger } from '../src/common/logger';

/**
 * The CI entrypoint. It exists for one reason: a CI run must be able to raise the quota
 * ceilings so an e2e suite that opens dozens of pages does not throttle itself, and the
 * production entrypoint must not be able to read such a file at all.
 *
 * Two things keep that true, and both are build facts rather than intentions:
 *
 *  1. this file lives outside `src`, and `tsconfig.build.json` compiles `include: ["src"]`
 *     only - so `dist`, the production package, does not contain it;
 *  2. `src/main.ts` never reads `CI_QUOTA_PROFILE` and never calls readQuotaProfile, which
 *     the spec next to the guard asserts against the source itself.
 *
 * The profile path is required, not defaulted: a CI run that lost its profile should stop
 * loudly instead of running with production ceilings and failing for the wrong reason.
 */
async function bootstrap(): Promise<void> {
  const profilePath = process.env.CI_QUOTA_PROFILE?.trim();
  if (!profilePath) throw new Error('CI_QUOTA_PROFILE must point at the CI quota profile');

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(profilePath, 'utf8'));
  } catch (error) {
    throw new Error(`the CI quota profile could not be read at ${profilePath}: ${String(error)}`);
  }
  const env = applyQuotaProfile(process.env, readQuotaProfile(parsed));
  const cfg = loadConfig(env);

  assertPhaseAllowed({
    phase: env.GAP_PHASE,
    licensedAssetsConfirmed: env.GAP_LICENSED_ASSETS_CONFIRMED,
    webOrigins: cfg.webOrigins,
    nodeEnv: env.NODE_ENV,
    vercelEnv: env.VERCEL_ENV,
    vercelUrl: env.VERCEL_URL,
    vercelBranchUrl: env.VERCEL_BRANCH_URL,
    publicRegistrationOpen: cfg.publicRegistrationOpen,
  });

  const bootLogger = buildLogger(cfg.logLevel);
  for (const w of proxyStartupWarnings(cfg, env.NODE_ENV)) bootLogger.warn(w);
  const app = await NestFactory.create(AppModule.register(cfg), { bufferLogs: false });
  configureApp(app, cfg);
  app.enableShutdownHooks();
  await app.listen(cfg.port);
}

void bootstrap();
