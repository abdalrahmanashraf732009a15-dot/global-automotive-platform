/** Writes docs/api/openapi.json from the running code. Needs a database only because the modules connect lazily. */
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AppModule } from '../src/app.module';
import { buildOpenApi, configureApp } from '../src/app.setup';
import { loadConfig } from '../src/config/env';

async function main(): Promise<void> {
  const cfg = loadConfig({
    ...process.env,
    JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET ?? 'x'.repeat(40),
  });
  const mod = await Test.createTestingModule({ imports: [AppModule.register(cfg)] }).compile();
  const app = mod.createNestApplication();
  configureApp(app, cfg);
  await app.init();
  const out = resolve(__dirname, '../../../docs/api/openapi.json');
  writeFileSync(out, JSON.stringify(buildOpenApi(app), null, 2) + '\n');
  console.log(`wrote ${out}`);
  await app.close();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
