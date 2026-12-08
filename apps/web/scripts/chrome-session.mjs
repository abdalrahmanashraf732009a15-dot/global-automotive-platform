// One Chrome process per Lighthouse reading.
//
// The gate used to start a single Chrome and run every pass inside it, so only
// the first pass of the first URL met a browser that had just started. The other
// passes ran in renderer and GPU processes that had been up for minutes: the same
// page measured 424 ms in one reading and 2867 ms in another with nothing changed
// between them, and PRs failed on a gate their change had not touched.
//
// Every reading now gets its own browser: a new process, started for that reading
// and killed after it, with a user-data-dir that is created empty for the reading
// and deleted when the process stops. The browser number, the pid and the profile
// directory of each reading are recorded in gate-summary.json and printed in the
// job summary, so the isolation is visible in the evidence and not only in this
// file.
//
// What that does and does not isolate is listed in ISOLATED and NOT_ISOLATED
// below. Both lists are written into the gate summary, so a reader of the numbers
// sees the limits next to them. A reading is a fresh browser with an empty
// profile; it is not a fully cold visit, and nothing in this harness calls it one.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const DEFAULT_CHROME_PATH = '/usr/bin/google-chrome';

// The flags a reading's browser starts with. The first five are the ones the gate
// has always used: WebGL goes through SwiftShader (software), so /studio scores
// stay labelled EMULATED and are not a production performance claim. The rest
// stop a brand-new profile from doing first-run work in the middle of the
// measurement (component and variations fetches, sync, domain reliability pings):
// background network the old shared browser never had to do, and not part of what
// a reader is being asked to judge.
export const CHROME_FLAGS = [
  '--headless=new',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--enable-unsafe-swiftshader',
  '--use-angle=swiftshader',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-background-networking',
  '--disable-component-update',
  '--disable-sync',
  '--disable-domain-reliability',
  '--metrics-recording-only',
];

// What a fresh process with an empty profile does isolate.
export const ISOLATED = [
  'the browser process: a new OS process per reading, so a new renderer, GPU, network service and utility process, and no renderer that has been up for minutes',
  'the profile: a new user-data-dir per reading, empty when the process starts and deleted when it exits',
  'the browser-side caches that live in the profile: HTTP cache, cookies, service workers, GPU shader cache, compiled-code cache, back/forward cache, session and storage state',
  'everything held in the previous browser process memory: compiled JS, layout and style state, the previous page documents',
  'the DevTools target: Lighthouse attaches to a browser that has just started, not to a new tab inside a warm one',
  'the browser start-up cost: every reading pays it, not only the first one',
];

// What it does not isolate, and why the result is not a fully cold visit.
export const NOT_ISOLATED = [
  'the server: the same Next.js process answers every reading, with its routes already compiled after the first request and its own in-memory caches. Reading 1 still pays for route compilation; the other readings do not',
  'the operating system page cache: the served HTML, JS and CSS bytes are warm in RAM after the first reading',
  'the resolver and the network path: the system DNS cache, the loopback or proxy path and any upstream or CDN cache are shared by every reading',
  'the machine: same CPU, same memory bandwidth, same load from other processes, same thermal state. The Lighthouse benchmark index still moves between readings',
  'Lighthouse itself: same version, same simulated throttling, same Node process',
  'the Chrome binary and its shared libraries: same build, already in the page cache after reading 1',
];

/** Where a reading's profile directory is created. */
export function defaultProfileRoot() {
  const root = process.env.RUNNER_TEMP || tmpdir();
  mkdirSync(root, { recursive: true });
  return root;
}

/** A new, empty profile directory for one reading. */
export function newProfileDir(root = defaultProfileRoot()) {
  return mkdtempSync(join(root, 'lh-profile-'));
}

/** The argv of a running process, or null where /proc is not readable. */
function processArgv(pid) {
  try {
    return readFileSync(`/proc/${pid}/cmdline`, 'utf8')
      .split('\0')
      .filter((arg) => arg.length > 0);
  } catch {
    return null;
  }
}

/**
 * Whether the process `pid` is really running with `profileDir` as its profile.
 *
 * This is the runtime proof that the profile belongs to that browser and not to
 * some other one: it reads the arguments the kernel has for the process, rather
 * than trusting the argument list this file passed to spawn. Null where /proc is
 * unavailable, so a missing answer is recorded as missing and never as true.
 */
export function profileAttachedToPid(pid, profileDir) {
  const argv = processArgv(pid);
  if (argv === null) return null;
  return argv.includes(`--user-data-dir=${profileDir}`);
}

/**
 * Start one Chrome for one reading and wait until it is ready to be driven.
 *
 * The profile directory is created empty here unless the caller supplies one. If
 * the browser cannot be started, or does not report a DevTools port in time, the
 * process is killed and the profile is removed before the error is rethrown, so a
 * failed launch leaves nothing behind for the next reading to inherit.
 */
export async function launchChrome({
  chromePath = process.env.CHROME_PATH ?? DEFAULT_CHROME_PATH,
  flags = CHROME_FLAGS,
  profileDir,
  profileRoot = defaultProfileRoot(),
  launchTimeoutMs = 30000,
} = {}) {
  const dir = profileDir ?? newProfileDir(profileRoot);
  const args = [...flags, `--user-data-dir=${dir}`, '--remote-debugging-port=0', 'about:blank'];
  const launchedAt = new Date().toISOString();
  const proc = spawn(chromePath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const pid = proc.pid ?? null;
  let stderr = '';
  let port;
  try {
    port = await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        proc.stderr.off('data', onData);
        proc.off('exit', onExit);
        proc.off('error', onError);
        fn(value);
      };
      const timer = setTimeout(
        () =>
          finish(
            reject,
            new Error(
              `Chrome DevTools port timeout after ${launchTimeoutMs} ms (pid ${pid}, profile ${dir})`,
            ),
          ),
        launchTimeoutMs,
      );
      const onData = (chunk) => {
        stderr += chunk.toString();
        const match = stderr.match(/DevTools listening on ws:\/\/\S+:(\d+)\//);
        if (match) finish(resolve, Number(match[1]));
      };
      const onExit = () =>
        finish(
          reject,
          new Error(`Chrome exited before DevTools was ready (pid ${pid}, profile ${dir})`),
        );
      const onError = (err) =>
        finish(reject, new Error(`Chrome could not be started at ${chromePath}: ${err.message}`));
      proc.stderr.on('data', onData);
      proc.once('exit', onExit);
      proc.once('error', onError);
    });
  } catch (err) {
    try {
      proc.kill('SIGKILL');
    } catch {
      // already gone
    }
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    throw err;
  }
  return {
    proc,
    pid,
    port,
    profileDir: dir,
    args,
    launchedAt,
    profileAttached: pid === null ? null : profileAttachedToPid(pid, dir),
  };
}

/**
 * Kill one reading's browser, wait for it to be gone, and delete its profile.
 *
 * Waiting matters: the next reading starts only after this process has exited, so
 * two browsers of the same measurement never share the machine.
 */
export async function closeChrome(session, { closeTimeoutMs = 15000, removeProfile = true } = {}) {
  const { proc, profileDir } = session;
  let exited = proc.exitCode !== null || proc.signalCode !== null;
  let exitCode = proc.exitCode ?? null;
  if (!exited) {
    const exitedPromise = new Promise((resolve) => {
      proc.once('exit', (code) => {
        exited = true;
        exitCode = code;
        resolve();
      });
    });
    try {
      proc.kill('SIGKILL');
    } catch {
      // already gone
    }
    const timedOut = new Promise((resolve) => {
      setTimeout(resolve, closeTimeoutMs).unref();
    });
    await Promise.race([exitedPromise, timedOut]);
  }
  let profileRemoved = false;
  if (removeProfile && profileDir) {
    try {
      rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
      profileRemoved = !existsSync(profileDir);
    } catch {
      profileRemoved = false;
    }
  }
  return { closedAt: new Date().toISOString(), exited, exitCode, profileRemoved };
}

/**
 * The ways a set of readings fails to be one browser per reading.
 *
 * Two readings that report the same pid, or the same profile directory, did not
 * get their own browser, whatever the code intended. The gate records these as a
 * failure: a measurement that did not isolate what it claims to isolate is not a
 * measurement to report a verdict from.
 */
export function independenceProblems(browsers) {
  const problems = [];
  const pids = new Map();
  const dirs = new Map();
  for (const browser of browsers) {
    if (!browser) continue;
    const label = `browser ${browser.index}`;
    if (browser.pid !== null && browser.pid !== undefined) {
      if (pids.has(browser.pid)) {
        problems.push(
          `${label} reused the Chrome process of ${pids.get(browser.pid)} (pid ${browser.pid})`,
        );
      } else {
        pids.set(browser.pid, label);
      }
    } else {
      problems.push(`${label} recorded no pid`);
    }
    if (browser.profileDir) {
      if (dirs.has(browser.profileDir)) {
        problems.push(
          `${label} reused the profile of ${dirs.get(browser.profileDir)} (${browser.profileDir})`,
        );
      } else {
        dirs.set(browser.profileDir, label);
      }
    } else {
      problems.push(`${label} recorded no profile directory`);
    }
  }
  return problems;
}
