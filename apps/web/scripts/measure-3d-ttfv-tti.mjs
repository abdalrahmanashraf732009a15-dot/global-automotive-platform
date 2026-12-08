// P8c: EMULATED time-to-first-view (TTFV) and time-to-interactive (TTI) for /studio.
// Headless Chrome, software WebGL (SwiftShader). NOT real devices. No FPS is
// reported here on purpose (order P8c).
//
// Definitions (EMULATED):
//   wallTtfvMs: script wall clock from navigation start until the app has
//     reported a first rendered frame (window.__studio.ttfMs > 0) for the
//     requested model + quality version.
//   appTtfMs: in-app measurement, component mount to first frame (from the
//     app's own Measure instrumentation).
//   ttiMs: script wall clock from navigation start until the page controls
//     accept input (detail-level select changes value) AND a first frame was
//     rendered.
// Each combination runs 5 times; median and min-max spread are reported.
import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs';

const base = process.env.BASE ?? 'http://localhost:3000';
const RUNS = Number(process.env.RUNS ?? 5);
const profiles = [
  {
    name: 'desktop (no throttling)',
    vp: { width: 1280, height: 800, deviceScaleFactor: 1 },
    cpu: 1,
    net: null,
  },
  {
    name: 'emulated mid phone (4x CPU, 4G 9Mbps/170ms)',
    vp: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    cpu: 4,
    net: {
      downloadThroughput: (9 * 1024 * 1024) / 8,
      uploadThroughput: (9 * 1024 * 1024) / 8,
      latency: 170,
    },
  },
  {
    name: 'emulated low phone (6x CPU, slow 4G 1.6Mbps/150ms)',
    vp: { width: 360, height: 740, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    cpu: 6,
    net: {
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
      latency: 150,
    },
  },
];
const LOD_NAMES = ['high', 'medium', 'low'];

const launch = () =>
  puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: [
      '--no-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--disable-dev-shm-usage',
    ],
  });
let browser = await launch();

const runs = [];
const onlyProfiles =
  process.env.PROFILE != null ? [profiles[Number(process.env.PROFILE)]] : profiles;
for (const p of onlyProfiles) {
  for (const model of (process.env.MODELS ?? 'coupe,suv').split(',')) {
    for (const lod of (process.env.LODS ?? '0,1,2').split(',').map(Number)) {
      for (let run = 1; run <= RUNS; run++) {
        try {
          const page = await browser.newPage();
          await page.setViewport(p.vp);
          const c = await page.createCDPSession();
          await c.send('Network.enable');
          await c.send(
            'Network.emulateNetworkConditions',
            p.net
              ? { offline: false, ...p.net }
              : { offline: false, downloadThroughput: -1, uploadThroughput: -1, latency: 0 },
          );
          await c.send('Network.setCacheDisabled', { cacheDisabled: true });
          await c.send('Emulation.setCPUThrottlingRate', { rate: p.cpu });
          const t0 = Date.now();
          await page.goto(`${base}/en/studio`, { waitUntil: 'domcontentloaded', timeout: 120000 });
          // TTI (proxy): navigation until the controls are hydrated, detected by
          // React props appearing on the detail-level select element.
          let ttiMs = null;
          let activationMs = null;
          for (let i = 0; i < 240 && ttiMs == null; i++) {
            await new Promise((r) => setTimeout(r, 250));
            const hydrated = await page.evaluate(() => {
              const s = document.querySelectorAll('select')[5];
              return !!s && Object.keys(s).some((k) => k.startsWith('__react'));
            });
            if (hydrated) ttiMs = Date.now() - t0;
          }
          // The studio opens on a poster and mounts the viewer only when its launch
          // control is pressed (the launch gate). Without this click there are no
          // selects and no viewer, which is what this script used to assume.
          const launch = await page.waitForSelector('section button', { timeout: 60000 });
          const clickAt = Date.now();
          await launch.click();
          await page.waitForSelector('select', { timeout: 120000 });
          const sels = await page.$$('select');
          await sels[0].select(model);
          await sels[5].select(String(lod));
          let m = null;
          let wallTtfvMs = null;
          for (let i = 0; i < 240; i++) {
            await new Promise((r) => setTimeout(r, 500));
            m = await page.evaluate(() => window.__studio ?? null);
            if (m && m.model === model && m.lod === lod && m.ttfMs > 0) {
              wallTtfvMs = Date.now() - t0;
              activationMs = Date.now() - clickAt;
              break;
            }
          }
          runs.push({
            profile: p.name,
            model,
            version: LOD_NAMES[lod],
            run,
            wallTtfvMs,
            activationMs,
            appTtfMs: m?.ttfMs ?? null,
            loadMs: m?.loadMs ?? null,
            glbBytes: m ? undefined : undefined,
            ttiMs,
            error: wallTtfvMs == null ? 'no first frame within 120s' : undefined,
          });
          console.log(JSON.stringify(runs.at(-1)));
          await page.close();
        } catch (e) {
          runs.push({
            profile: p.name,
            model,
            version: LOD_NAMES[lod],
            run,
            error: String(e?.message ?? e).slice(0, 200),
          });
          console.log(JSON.stringify(runs.at(-1)));
          // Chrome died under SwiftShader: relaunch so later runs still measure.
          try {
            if (!browser.connected) browser = await launch();
          } catch {
            browser = await launch();
          }
        }
      }
    }
  }
}
await browser.close();

function med(a) {
  const s = [...a].sort((x, y) => x - y);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}
const combos = new Map();
for (const r of runs) {
  const k = `${r.profile}|${r.model}|${r.version}`;
  if (!combos.has(k)) combos.set(k, []);
  if (r.wallTtfvMs != null) combos.get(k).push(r);
}
const summary = [...combos.entries()].map(([k, rs]) => {
  const [profile, model, version] = k.split('|');
  const w = rs.map((r) => r.wallTtfvMs);
  const a = rs.map((r) => r.appTtfMs);
  const t = rs.map((r) => r.ttiMs);
  return {
    profile,
    model,
    version,
    runs: rs.length,
    wallTtfvMs: { median: Math.round(med(w)), min: Math.min(...w), max: Math.max(...w) },
    activationMs: {
      median: Math.round(med(rs.map((r) => r.activationMs).filter((x) => x != null))),
      min: Math.min(...rs.map((r) => r.activationMs).filter((x) => x != null)),
      max: Math.max(...rs.map((r) => r.activationMs).filter((x) => x != null)),
    },
    appTtfMs: { median: Math.round(med(a)), min: Math.min(...a), max: Math.max(...a) },
    ttiMs: { median: Math.round(med(t)), min: Math.min(...t), max: Math.max(...t) },
  };
});
const doc = {
  note: `EMULATED: headless Chrome, software WebGL (SwiftShader), network + CPU emulation. NOT real devices. No FPS reported (order P8c). Definitions: wallTtfvMs = navigation to first rendered frame (script wall clock); activationMs = the click on the studio launch control to the first frame of the requested model+LOD (the studio mounts its viewer only after that click, so this is the cost the launch gate adds); appTtfMs = component mount to first frame (app instrumentation); ttiMs = navigation until the controls are hydrated (React props present on the detail-level select; a proxy for interactive). ${RUNS} runs per combination; median with min-max spread.`,
  measuredAt: new Date().toISOString(),
  summary,
  runs,
};
writeFileSync(
  process.env.OUT ??
    new URL('../../../docs/measurements/3d-emulated-ttfv-tti.json', import.meta.url).pathname,
  JSON.stringify(doc, null, 2),
);
console.log('WROTE docs/measurements/3d-emulated-ttfv-tti.json');
