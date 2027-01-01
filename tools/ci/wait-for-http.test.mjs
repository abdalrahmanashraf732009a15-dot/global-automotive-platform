import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./wait-for-http.mjs', import.meta.url));

function run(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, ...args], { encoding: 'utf8' });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => resolve({ code, out, err }));
  });
}

test('waits through 503 readiness answers and succeeds on the first 200', async () => {
  let hits = 0;
  const server = createServer((req, res) => {
    hits += 1;
    if (hits < 3) {
      res.writeHead(503, { 'content-type': 'application/json' });
      res.end('{"code":"MIGRATIONS_MISMATCH"}');
    } else {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"status":"ok"}');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const r = await run(['API health', `http://127.0.0.1:${server.address().port}/health`, '30']);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /HTTP 503 .*MIGRATIONS_MISMATCH/);
    assert.match(r.out, /ready after/);
  } finally {
    server.close();
  }
});

test('on timeout it prints the last status, body and log tail, and exits 1', async () => {
  const server = createServer((req, res) => {
    res.writeHead(503, { 'content-type': 'application/json' });
    res.end('{"code":"DATABASE_DOWN"}');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const dir = mkdtempSync(join(tmpdir(), 'wait-for-http-'));
  const log = join(dir, 'api.log');
  writeFileSync(log, 'boot line\n{"level":50,"msg":"health failed"}\n');
  try {
    const r = await run([
      'API health',
      `http://127.0.0.1:${server.address().port}/health`,
      '3',
      log,
    ]);
    assert.equal(r.code, 1);
    assert.match(r.err, /not ready within 3s; last answer: HTTP 503 .*DATABASE_DOWN/);
    assert.match(r.err, /level":50/);
  } finally {
    server.close();
  }
});
