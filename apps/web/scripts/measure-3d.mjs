// EMULATED measurements of /studio in headless Chrome (software WebGL). Not real devices.
import puppeteer from 'puppeteer-core';
const base = process.env.BASE ?? 'http://localhost:3000';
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
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: [
    '--no-sandbox',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
const out = [];
const only = process.env.PROFILE ? [profiles[Number(process.env.PROFILE)]] : profiles;
for (const p of only) {
  for (const model of (process.env.MODELS ?? 'coupe,suv').split(','))
    for (const lod of (process.env.LODS ?? '0,1,2').split(',').map(Number)) {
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
      await page.goto(`${base}/en/studio`, { waitUntil: 'networkidle0', timeout: 120000 });
      await page.evaluate(() => null);
      // identify selects by their option values (order-independent)
      const handles = await page.$$('select');
      const kinds = await Promise.all(
        handles.map((h) => h.$$eval('option', (os) => os.map((o) => o.value).join(','))),
      );
      const modelSel = handles[kinds.findIndex((k) => k.includes('coupe'))];
      const lodSel = handles[kinds.findIndex((k) => k === 'auto,0,1,2')];
      if (!modelSel || !lodSel) throw new Error('viewer selects not found: ' + kinds.join(' | '));
      await modelSel.select(model);
      await lodSel.select(String(lod));
      await page.evaluate(() => {
        delete window.__studio;
      });
      let m = null;
      for (
        let i = 0;
        i < 90 && !(m && m.loads >= 1 && m.model === model && m.lod === lod && m.triangles > 0);
        i++
      ) {
        await new Promise((r) => setTimeout(r, 1000));
        m = await page.evaluate(() => window.__studio ?? null);
      }
      out.push({ profile: p.name, model, lod, ...(m ?? { error: 'no metrics' }) });
      console.log(JSON.stringify(out.at(-1)));
      await page.close();
    }
}
await browser.close();
import('node:fs').then((fs) =>
  fs.writeFileSync(
    process.env.OUT ?? '../../docs/measurements/3d-emulated.json',
    JSON.stringify(
      {
        measuredAt: new Date().toISOString(),
        note: 'EMULATED: headless Chrome, software WebGL (SwiftShader) on a 1-CPU cloud machine. fps is NOT representative of real GPUs. Load time includes network emulation.',
        results: out,
      },
      null,
      2,
    ),
  ),
);
