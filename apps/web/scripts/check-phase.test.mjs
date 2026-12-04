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
  assert.match(r.stderr, /GAP_PHASE must be one of private or public \(got "staging"\)/);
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
