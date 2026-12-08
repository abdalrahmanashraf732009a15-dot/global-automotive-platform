import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DEFAULT_CHROME_PATH,
  closeChrome,
  independenceProblems,
  launchChrome,
  newProfileDir,
  profileAttachedToPid,
} from './chrome-session.mjs';

// A stand-in for Chrome that behaves like the real one where the harness cares: it
// records its pid and the arguments it was started with, it announces a DevTools
// port on stderr, and it stays alive until it is killed. The tests below read its
// log to check that each reading really was a new process with its own profile.
const FAKE_CHROME = [
  '#!/usr/bin/env node',
  "const { appendFileSync } = require('node:fs');",
  "const mode = process.env.FAKE_CHROME_MODE || 'ok';",
  'const log = process.env.FAKE_CHROME_LOG;',
  'const record = (event) => {',
  '  if (log) {',
  "    appendFileSync(log, JSON.stringify({ event, pid: process.pid, argv: process.argv.slice(2), t: Date.now() }) + '\\n');",
  '  }',
  '};',
  "record('start');",
  "if (mode === 'exit') { record('exit'); process.exit(1); }",
  "if (mode === 'ok') {",
  '  const port = 20000 + (process.pid % 20000);',
  "  process.stderr.write('DevTools listening on ws://127.0.0.1:' + port + '/devtools/browser/fake-' + process.pid + '\\n');",
  '}',
  'setInterval(() => {}, 1000);',
  '',
].join('\n');

function fakeChrome() {
  const dir = mkdtempSync(join(tmpdir(), 'fake-chrome-'));
  const path = join(dir, 'chrome.cjs');
  writeFileSync(path, FAKE_CHROME, { mode: 0o755 });
  chmodSync(path, 0o755);
  const log = join(dir, 'calls.jsonl');
  process.env.FAKE_CHROME_LOG = log;
  const calls = () =>
    existsSync(log)
      ? readFileSync(log, 'utf8')
          .trim()
          .split('\n')
          .filter(Boolean)
          .map((line) => JSON.parse(line))
      : [];
  return { path, dir, log, calls, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitFor(check, timeoutMs = 10000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (check()) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return false;
}

test('each reading is a separate process with its own empty profile', async () => {
  const fake = fakeChrome();
  const root = mkdtempSync(join(tmpdir(), 'lh-profiles-'));
  let first;
  let second;
  try {
    first = await launchChrome({ chromePath: fake.path, profileRoot: root });
    // The profile is created empty for the reading, before the browser is started.
    assert.ok(existsSync(first.profileDir), 'the profile directory exists');
    assert.equal(
      readdirSync(first.profileDir).length,
      0,
      'and it was empty when the browser started',
    );
    assert.match(first.profileDir, /lh-profile-/);
    assert.ok(first.args.includes(`--user-data-dir=${first.profileDir}`));
    assert.ok(first.args.includes('--remote-debugging-port=0'));
    assert.ok(first.pid > 0, 'the browser has a pid');
    assert.ok(first.port > 0, 'the DevTools port came from this process');
    assert.equal(first.profileAttached, true, 'the kernel argv of that pid carries that profile');

    second = await launchChrome({ chromePath: fake.path, profileRoot: root });
    assert.notEqual(second.pid, first.pid, 'a second reading is a second process');
    assert.notEqual(second.profileDir, first.profileDir, 'a second reading is a second profile');
    assert.equal(second.profileAttached, true);
  } finally {
    if (first) await closeChrome(first);
    if (second) await closeChrome(second);
    fake.cleanup();
    rmSync(root, { recursive: true, force: true });
  }
});

test('closing a reading kills its process and deletes its profile', async () => {
  const fake = fakeChrome();
  const root = mkdtempSync(join(tmpdir(), 'lh-profiles-'));
  const session = await launchChrome({ chromePath: fake.path, profileRoot: root });
  const profileDir = session.profileDir;
  const pid = session.pid;
  try {
    assert.equal(alive(pid), true, 'the browser is running before the close');
    const closed = await closeChrome(session);
    assert.equal(closed.exited, true, 'the process was gone before close returned');
    assert.equal(closed.profileRemoved, true, 'the profile was deleted');
    assert.equal(existsSync(profileDir), false);
    assert.equal(alive(pid), false, 'the process is not running after the close');
  } finally {
    if (alive(pid)) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // already gone
      }
    }
    fake.cleanup();
    rmSync(root, { recursive: true, force: true });
  }
});

test('the second reading starts after the first browser has been closed', async () => {
  const fake = fakeChrome();
  const root = mkdtempSync(join(tmpdir(), 'lh-profiles-'));
  const first = await launchChrome({ chromePath: fake.path, profileRoot: root });
  const firstPid = first.pid;
  await closeChrome(first);
  const second = await launchChrome({ chromePath: fake.path, profileRoot: root });
  try {
    const starts = fake.calls().filter((c) => c.event === 'start');
    assert.deepEqual(
      starts.map((c) => c.pid),
      [firstPid, second.pid],
      'two starts, in that order',
    );
    assert.equal(alive(firstPid), false, 'the first browser was gone before the second started');
    assert.notEqual(starts[0].argv.join(' '), starts[1].argv.join(' '), 'different profiles');
  } finally {
    await closeChrome(second);
    fake.cleanup();
    rmSync(root, { recursive: true, force: true });
  }
});

test('a browser that exits before DevTools is ready fails the launch and leaves nothing behind', async () => {
  const fake = fakeChrome();
  const root = mkdtempSync(join(tmpdir(), 'lh-profiles-'));
  const profileDir = newProfileDir(root);
  process.env.FAKE_CHROME_MODE = 'exit';
  try {
    await assert.rejects(
      launchChrome({ chromePath: fake.path, profileDir }),
      /Chrome exited before DevTools was ready/,
    );
    assert.equal(existsSync(profileDir), false, 'the failed profile was removed');
    assert.equal(
      fake.calls().filter((c) => c.event === 'start').length,
      1,
      'one attempt, no retry inside the launcher',
    );
  } finally {
    delete process.env.FAKE_CHROME_MODE;
    fake.cleanup();
    rmSync(root, { recursive: true, force: true });
  }
});

test('a browser that never reports a DevTools port fails the launch on the timeout', async () => {
  const fake = fakeChrome();
  const root = mkdtempSync(join(tmpdir(), 'lh-profiles-'));
  const profileDir = newProfileDir(root);
  process.env.FAKE_CHROME_MODE = 'silent';
  try {
    await assert.rejects(
      launchChrome({ chromePath: fake.path, profileDir, launchTimeoutMs: 200 }),
      /DevTools port timeout after 200 ms/,
    );
    assert.equal(existsSync(profileDir), false);
    await waitFor(() => fake.calls().every((c) => !alive(c.pid)));
  } finally {
    delete process.env.FAKE_CHROME_MODE;
    for (const call of fake.calls()) {
      if (alive(call.pid)) {
        try {
          process.kill(call.pid, 'SIGKILL');
        } catch {
          // already gone
        }
      }
    }
    fake.cleanup();
    rmSync(root, { recursive: true, force: true });
  }
});

test('a missing Chrome binary fails the launch with the path it tried', async () => {
  const root = mkdtempSync(join(tmpdir(), 'lh-profiles-'));
  const profileDir = newProfileDir(root);
  try {
    await assert.rejects(
      launchChrome({ chromePath: join(root, 'not-chrome'), profileDir }),
      /Chrome could not be started at .*not-chrome/,
    );
    assert.equal(existsSync(profileDir), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('two readings that share a pid or a profile are reported as an isolation failure', () => {
  const ok = independenceProblems([
    { index: 1, pid: 100, profileDir: '/tmp/a' },
    { index: 2, pid: 101, profileDir: '/tmp/b' },
  ]);
  assert.deepEqual(ok, []);
  const samePid = independenceProblems([
    { index: 1, pid: 100, profileDir: '/tmp/a' },
    { index: 2, pid: 100, profileDir: '/tmp/b' },
  ]);
  assert.match(samePid.join(' '), /browser 2 reused the Chrome process of browser 1 \(pid 100\)/);
  const sameProfile = independenceProblems([
    { index: 1, pid: 100, profileDir: '/tmp/a' },
    { index: 2, pid: 101, profileDir: '/tmp/a' },
  ]);
  assert.match(sameProfile.join(' '), /browser 2 reused the profile of browser 1 \(\/tmp\/a\)/);
  const missing = independenceProblems([{ index: 3, pid: null, profileDir: null }]);
  assert.equal(missing.length, 2);
});

test('the process argv check answers only from the kernel, and says so when it cannot', () => {
  assert.equal(profileAttachedToPid(process.pid, '/tmp/not-this-profile'), false);
  assert.equal(
    profileAttachedToPid(process.pid, '/tmp/not-this-profile'),
    false,
    'a profile this process does not use is not claimed',
  );
  // A pid that does not exist has no argv to read.
  assert.equal(profileAttachedToPid(2 ** 22 + 12345, '/tmp/x'), null);
});

// The real thing: two launches of the Chrome on this machine, checked against
// /proc, so the proof does not rest on the fake above. Skipped where Chrome is not
// installed, which is recorded as a skip rather than a pass.
test(
  'two readings are two real Chrome processes with two real profiles',
  {
    skip: existsSync(DEFAULT_CHROME_PATH)
      ? false
      : `no Chrome at ${DEFAULT_CHROME_PATH} (set CHROME_PATH to run this test)`,
  },
  async () => {
    const root = mkdtempSync(join(tmpdir(), 'lh-real-'));
    const chromePath = process.env.CHROME_PATH ?? DEFAULT_CHROME_PATH;
    const first = await launchChrome({ chromePath, profileRoot: root, launchTimeoutMs: 60000 });
    const second = await launchChrome({ chromePath, profileRoot: root, launchTimeoutMs: 60000 });
    try {
      assert.notEqual(first.pid, second.pid, 'two processes');
      assert.notEqual(first.profileDir, second.profileDir, 'two profiles');
      if (first.profileAttached !== null) {
        assert.equal(first.profileAttached, true, 'the first pid runs with the first profile');
        assert.equal(second.profileAttached, true, 'the second pid runs with the second profile');
      }
      assert.equal(
        await waitFor(() => readdirSync(first.profileDir).length > 0),
        true,
        'the browser wrote its profile into the directory created for it',
      );
      assert.equal(alive(first.pid), true);
      assert.equal(alive(second.pid), true);
    } finally {
      await closeChrome(first);
      await closeChrome(second);
      rmSync(root, { recursive: true, force: true });
    }
    assert.equal(alive(first.pid), false, 'the first browser is gone');
    assert.equal(alive(second.pid), false, 'the second browser is gone');
    assert.equal(existsSync(first.profileDir), false, 'its profile is gone');
    assert.equal(existsSync(second.profileDir), false);
  },
);
