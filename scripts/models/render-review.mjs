#!/usr/bin/env node
/**
 * Render a GLB so a human (or an agent that can see) can record the visual review the
 * gate asks for (phase 01).
 *
 * The gate refuses to accept a model without a review, and a review that was not taken by
 * looking at the file is not a review. This renders the actual downloaded file, from three
 * angles plus the interior, with the browser's own WebGL, and writes PNGs next to the
 * evidence. The reviewer records watermark / mesh / interior / stock / realistic against
 * the file's sha256; `reviews.json` is what the gate reads.
 *
 * It uses the Chrome that is already on the machine through puppeteer-core, and serves
 * three.js out of the workspace, so it needs no network and no downloaded browser.
 *
 * Usage:
 *   node scripts/models/render-review.mjs --file apps/web/public/models/catalogue/<uid>.glb \
 *     --out docs/evidence/phase-01/renders
 */
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
/* puppeteer-core is a dev dependency of the web app, not of the scripts package. */
const require = createRequire(join(process.cwd(), 'apps/web', 'package.json'));
const puppeteer = require('puppeteer-core');

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i > -1 ? argv[i + 1] : fallback;
};

const file = resolve(arg('file'));
const outDir = resolve(arg('out', 'docs/evidence/phase-01/renders'));
const label = arg(
  'label',
  file
    .split('/')
    .pop()
    .replace(/\.glb$/, ''),
);
const CHROME = process.env.CHROME_PATH ?? '/opt/google/chrome/chrome';

if (!existsSync(file)) {
  console.error(`no file at ${file}`);
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const root = process.cwd();
const MIME = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.glb': 'model/gltf-binary',
  '.html': 'text/html',
  '.json': 'application/json',
};

const PAGE = `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;background:#0b0f14;overflow:hidden}canvas{display:block}</style>
<script type="importmap">{"imports":{
  "three":"/apps/web/node_modules/three/build/three.module.js",
  "three/addons/":"/apps/web/node_modules/three/examples/jsm/"
}}</script></head><body>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0f14);
scene.add(new THREE.HemisphereLight(0xffffff, 0x30343a, 2.2));
const key = new THREE.DirectionalLight(0xffffff, 2.6);
key.position.set(4, 6, 5);
scene.add(key);
const fill = new THREE.DirectionalLight(0xffffff, 1.2);
fill.position.set(-5, 3, -4);
scene.add(fill);

const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.05, 5000);

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
loader.load('/model.glb', (gltf) => {
  const root = gltf.scene;
  scene.add(root);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z);
  const grid = new THREE.GridHelper(radius * 3, 20, 0x22303c, 0x16202a);
  grid.position.y = box.min.y;
  scene.add(grid);

  window.__frame = (azimuth, elevation, distance, target) => {
    const t = target ?? center;
    const d = radius * distance;
    camera.position.set(
      t.x + Math.sin(azimuth) * Math.cos(elevation) * d,
      t.y + Math.sin(elevation) * d,
      t.z + Math.cos(azimuth) * Math.cos(elevation) * d,
    );
    camera.lookAt(t);
    renderer.render(scene, camera);
  };
  window.__info = {
    size: [size.x, size.y, size.z],
    center: [center.x, center.y, center.z],
    triangles: (() => {
      let n = 0;
      root.traverse((o) => {
        if (o.isMesh && o.geometry?.index) n += o.geometry.index.count / 3;
        else if (o.isMesh && o.geometry?.attributes?.position) n += o.geometry.attributes.position.count / 3;
      });
      return Math.round(n);
    })(),
  };
  window.__ready = true;
}, undefined, (e) => { window.__error = String(e); });
</script></body></html>`;

const server = createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(PAGE);
    return;
  }
  const path = url === '/model.glb' ? file : join(root, url);
  try {
    const body = readFileSync(path);
    res.writeHead(200, { 'Content-Type': MIME[extname(path)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});

await new Promise((done) => server.listen(0, '127.0.0.1', done));
const port = server.address().port;

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--hide-scrollbars',
  ],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction('window.__ready === true || window.__error', { timeout: 120000 });
  const failed = await page.evaluate('window.__error ?? null');
  if (failed) throw new Error(`the model did not load: ${failed}`);

  const info = await page.evaluate('window.__info');
  const shots = [
    ['front-three-quarter', 0.9, 0.22, 1.55, null],
    ['rear-three-quarter', -2.2, 0.25, 1.55, null],
    ['side', Math.PI / 2, 0.05, 1.5, null],
    ['top', 0.6, 1.2, 1.6, null],
    ['interior', 1.2, 0.05, 0.45, 'center'],
  ];
  const written = [];
  for (const [name, azimuth, elevation, distance] of shots) {
    await page.evaluate(`window.__frame(${azimuth}, ${elevation}, ${distance}, null)`);
    const path = join(outDir, `${label}-${name}.png`);
    await page.screenshot({ path });
    written.push(path);
  }
  console.log(JSON.stringify({ label, file, info, shots: written, errors }, null, 2));
} finally {
  await browser.close();
  server.close();
}
