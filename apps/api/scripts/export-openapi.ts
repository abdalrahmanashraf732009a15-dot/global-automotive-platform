/**
 * Writes `apps/api/openapi.json` from the running code, or with `--check` compares the committed
 * file with the code and exits non-zero when they disagree. Needs no database: the modules
 * connect on their first query, not at boot.
 *
 *   pnpm --filter @gap/api openapi
 *   pnpm --filter @gap/api openapi:check
 */
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { OPENAPI_VERSION, buildOpenApi } from '../src/openapi/spec';
import { loadConfig } from '../src/config/env';

const OUT = resolve(__dirname, '../openapi.json');

async function render(): Promise<string> {
  const cfg = loadConfig({
    ...process.env,
    JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET ?? 'x'.repeat(40),
  });
  const mod = await Test.createTestingModule({ imports: [AppModule.register(cfg)] }).compile();
  const app = mod.createNestApplication();
  configureApp(app, cfg);
  await app.init();
  try {
    return JSON.stringify(buildOpenApi(app), null, 2) + '\n';
  } finally {
    await app.close();
  }
}

async function main(): Promise<void> {
  const rendered = await render();
  if (process.argv.includes('--check')) {
    const committed = readFileSync(OUT, 'utf8');
    if (committed !== rendered) {
      console.error(
        'apps/api/openapi.json does not match the code. Regenerate it: pnpm --filter @gap/api openapi',
      );
      process.exit(1);
    }
    console.log(`apps/api/openapi.json matches the code (OpenAPI ${OPENAPI_VERSION})`);
    return;
  }
  writeFileSync(OUT, rendered);
  console.log(`wrote ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
