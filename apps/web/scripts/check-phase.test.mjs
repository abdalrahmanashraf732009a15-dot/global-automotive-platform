/**
 * The three refusal paths in check-phase.mjs, exercised one by one.
 *
 * The gate is the thing that stops a public deploy from happening by forgetting a flag, so the
 * only way to trust it is to make each refusal fire and read the message it prints. A fourth
 * case proves the gate still lets the private localhost demo through, so the tests cannot pass
 * by the gate refusing everything.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFileSync } from 'node:fs';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'check-phase.mjs');

function run(env) {
  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    // A clean environment: nothing from the shell can leak in and mask a case.
    env: { PATH: process.env.PATH ?? '', ...env },
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

test('refusal 1: an unknown GAP_PHASE is refused', () => {
  const r = run({ GAP_PHASE: 'staging' });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /GAP_PHASE must be one of private, preview or public \(got "staging"\)/);
});

test('refusal 2: public mode without the licensed-assets assertion is refused', () => {
  const r = run({ GAP_PHASE: 'public', WEB_ORIGIN: 'https://yourcar.example' });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /public\/commercial mode refused/);
  assert.match(r.stderr, /GAP_LICENSED_ASSETS_CONFIRMED=true/);
});

test('refusal 2b: public mode with the assertion but only a localhost origin is refused', () => {
  const r = run({
    GAP_PHASE: 'public',
    GAP_LICENSED_ASSETS_CONFIRMED: 'true',
    WEB_ORIGIN: 'http://localhost:3000',
  });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /public mode cannot serve only localhost/);
});

test('refusal 2c: public mode with a plain-http public origin is refused', () => {
  const r = run({
    GAP_PHASE: 'public',
    GAP_LICENSED_ASSETS_CONFIRMED: 'true',
    WEB_ORIGIN: 'http://yourcar.example',
  });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /https for every public origin \(not https: http:\/\/yourcar\.example\)/);
});

test('refusal 3: private mode refuses a production origin', () => {
  const r = run({ GAP_PHASE: 'private', WEB_ORIGIN: 'https://yourcar.example' });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /refuses a production origin/);
  assert.match(r.stderr, /https:\/\/yourcar\.example/);
});

test('refusal 4: NODE_ENV=production with no GAP_PHASE is refused', () => {
  const r = run({ NODE_ENV: 'production' });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /NODE_ENV=production with no GAP_PHASE set/);
});

test('refusal 4b: padded/mixed-case NODE_ENV= Production still refuses with no GAP_PHASE', () => {
  const r = run({ NODE_ENV: ' Production ' });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /NODE_ENV=production with no GAP_PHASE set/);
});

test('refusal 5: a Vercel production deployment in private phase is refused', () => {
  const r = run({
    NODE_ENV: 'production',
    VERCEL_ENV: 'production',
    GAP_PHASE: 'private',
    WEB_ORIGIN: 'http://localhost:3000',
  });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /VERCEL_ENV=production requires GAP_PHASE=public/);
});

test('production passes once the phase is stated as private', () => {
  const r = run({
    NODE_ENV: 'production',
    GAP_PHASE: 'private',
    WEB_ORIGIN: 'http://localhost:3000',
  });
  assert.equal(r.code, 0);
  assert.match(r.stdout, /phase gate: ok \(GAP_PHASE=private/);
});

test('a comma-separated WEB_ORIGIN is split like the API splits it, and a public origin in it is refused', () => {
  const r = run({
    GAP_PHASE: 'private',
    WEB_ORIGIN: 'http://localhost:3000,https://yourcar.example',
  });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /refuses a production origin/);
  assert.match(r.stderr, /https:\/\/yourcar\.example/);
});

test('a comma-separated WEB_ORIGIN of only localhost spellings passes', () => {
  const r = run({
    GAP_PHASE: 'private',
    WEB_ORIGIN: ' http://localhost:3000 , http://127.0.0.1:3000 ,http://[::1]:3000 ',
  });
  assert.equal(r.code, 0);
  assert.match(r.stdout, /phase gate: ok \(GAP_PHASE=private, localhost only\)/);
});

test('public mode with one https origin in a comma list and the assertion passes', () => {
  const r = run({
    GAP_PHASE: 'public',
    GAP_LICENSED_ASSETS_CONFIRMED: 'true',
    WEB_ORIGIN: 'http://localhost:3000,https://yourcar.example',
  });
  assert.equal(r.code, 0);
  assert.match(r.stdout, /origins https:\/\/yourcar\.example/);
});

test('the gate still passes for the private localhost demo', () => {
  const r = run({ GAP_PHASE: 'private', WEB_ORIGIN: 'http://localhost:3000' });
  assert.equal(r.code, 0);
  assert.match(r.stdout, /phase gate: ok \(GAP_PHASE=private, localhost only\)/);
});

test('public mode passes only with the assertion, an https origin and no localhost', () => {
  const r = run({
    GAP_PHASE: 'public',
    GAP_LICENSED_ASSETS_CONFIRMED: 'true',
    WEB_ORIGIN: 'https://yourcar.example',
  });
  assert.equal(r.code, 0);
  assert.match(r.stdout, /phase gate: ok \(GAP_PHASE=public/);
});

// META-011: the preview mode. Every cell of the matrix, accepted or refused, with the
// reason it prints. VERCEL_URL and VERCEL_BRANCH_URL are Vercel's own deployment hosts.

const PREVIEW_HOST = 'gap-web-git-feat-preview-team.vercel.app';
const PREVIEW_ORIGIN = `https://${PREVIEW_HOST}`;

test('preview: a Vercel preview deployment with its own origin passes', () => {
  const r = run({
    GAP_PHASE: 'preview',
    VERCEL_ENV: 'preview',
    VERCEL_URL: PREVIEW_HOST,
    WEB_ORIGIN: PREVIEW_ORIGIN,
  });
  assert.equal(r.code, 0);
  assert.match(
    r.stdout,
    /GAP_PHASE=preview, origin https:\/\/gap-web-git-feat-preview-team\.vercel\.app, noindex on/,
  );
});

test('preview: the branch alias host is accepted too', () => {
  const r = run({
    GAP_PHASE: 'preview',
    VERCEL_ENV: 'preview',
    VERCEL_URL: 'gap-web-abc123-team.vercel.app',
    VERCEL_BRANCH_URL: PREVIEW_HOST,
    WEB_ORIGIN: PREVIEW_ORIGIN,
  });
  assert.equal(r.code, 0);
});

test('preview: refused on a production deployment', () => {
  const r = run({
    GAP_PHASE: 'preview',
    VERCEL_ENV: 'production',
    VERCEL_URL: 'gap.example',
    WEB_ORIGIN: 'https://gap.example',
  });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /VERCEL_ENV=production requires GAP_PHASE=public \(got "preview"\)/);
});

test('preview: refused with no VERCEL_ENV at all (a laptop, or a misconfigured deploy)', () => {
  const r = run({ GAP_PHASE: 'preview', VERCEL_URL: PREVIEW_HOST, WEB_ORIGIN: PREVIEW_ORIGIN });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /VERCEL_ENV=preview \(got nothing\)/);
});

test('preview: refused when WEB_ORIGIN is not this deployment host', () => {
  const r = run({
    GAP_PHASE: 'preview',
    VERCEL_ENV: 'preview',
    VERCEL_URL: PREVIEW_HOST,
    WEB_ORIGIN: 'https://gap.example',
  });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /must be this deployment's own https preview origin/);
});

test('preview: refused when WEB_ORIGIN is a plain-http origin', () => {
  const r = run({
    GAP_PHASE: 'preview',
    VERCEL_ENV: 'preview',
    VERCEL_URL: PREVIEW_HOST,
    WEB_ORIGIN: `http://${PREVIEW_HOST}`,
  });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /must be this deployment's own https preview origin/);
});

test('preview: refused when WEB_ORIGIN is a list', () => {
  const r = run({
    GAP_PHASE: 'preview',
    VERCEL_ENV: 'preview',
    VERCEL_URL: PREVIEW_HOST,
    WEB_ORIGIN: `${PREVIEW_ORIGIN},https://gap.example`,
  });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /requires exactly one WEB_ORIGIN \(got 2\)/);
});

test('preview: refused when Vercel gives it no host to check against', () => {
  const r = run({ GAP_PHASE: 'preview', VERCEL_ENV: 'preview', WEB_ORIGIN: PREVIEW_ORIGIN });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /needs VERCEL_URL or VERCEL_BRANCH_URL/);
});

test('preview: refused with public registration open', () => {
  const r = run({
    GAP_PHASE: 'preview',
    VERCEL_ENV: 'preview',
    VERCEL_URL: PREVIEW_HOST,
    WEB_ORIGIN: PREVIEW_ORIGIN,
    PUBLIC_REGISTRATION: 'open',
  });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /refuses public registration/);
});

test('public mode is refused on a preview deployment', () => {
  const r = run({
    GAP_PHASE: 'public',
    GAP_LICENSED_ASSETS_CONFIRMED: 'true',
    VERCEL_ENV: 'preview',
    VERCEL_URL: PREVIEW_HOST,
    WEB_ORIGIN: PREVIEW_ORIGIN,
  });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /VERCEL_ENV=preview requires GAP_PHASE=preview \(got "public"\)/);
});

test('private mode on a preview deployment is refused before origin checks', () => {
  const r = run({
    GAP_PHASE: 'private',
    VERCEL_ENV: 'preview',
    VERCEL_URL: PREVIEW_HOST,
    WEB_ORIGIN: PREVIEW_ORIGIN,
  });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /VERCEL_ENV=preview requires GAP_PHASE=preview/);
});

test('preview deployment refuses GAP_PHASE=private even with a localhost origin', () => {
  const r = run({
    VERCEL_ENV: 'preview',
    GAP_PHASE: 'private',
    PUBLIC_REGISTRATION: 'open',
    WEB_ORIGIN: 'http://localhost:3000',
    NODE_ENV: 'production',
  });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /VERCEL_ENV=preview requires GAP_PHASE=preview \(got "private"\)/);
});

test('deployment declarations are case-insensitive like surface flags', () => {
  const refused = run({
    VERCEL_ENV: 'Preview',
    GAP_PHASE: 'private',
    PUBLIC_REGISTRATION: 'open',
    WEB_ORIGIN: 'http://localhost:3000',
    NODE_ENV: 'production',
  });
  assert.equal(refused.code, 1);
  assert.match(refused.stderr, /VERCEL_ENV=preview requires GAP_PHASE=preview/);
  const ok = run({
    VERCEL_ENV: 'PREVIEW',
    GAP_PHASE: ' Preview ',
    VERCEL_URL: PREVIEW_HOST,
    WEB_ORIGIN: PREVIEW_ORIGIN,
  });
  assert.equal(ok.code, 0, ok.stderr);
});

test('build and start run the phase gate explicitly (pnpm skips pre/post scripts)', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(
    pkg.scripts.build,
    /^node scripts\/check-phase\.mjs && node scripts\/build-sw\.mjs && next build$/,
  );
  assert.match(pkg.scripts.start, /^node scripts\/check-phase\.mjs && next start/);
  assert.equal(pkg.scripts.prebuild, undefined);
  assert.equal(pkg.scripts.prestart, undefined);
});

test('direct next build/start paths also run the phase gate', () => {
  const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');
  const instrumentation = readFileSync(
    new URL('../src/instrumentation.ts', import.meta.url),
    'utf8',
  );
  assert.match(config, /assertPhaseGate\(\)/);
  assert.match(config, /VERCEL_ENV/);
  assert.match(instrumentation, /assertPhaseGate\(\)/);
  assert.match(instrumentation, /trim\(\)\.toLowerCase\(\) !== 'production'/);
});
