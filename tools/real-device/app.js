// Real-device 3D measurement page (Stage 04 review, item 3). Plain JS bundled with esbuild.
// Sends nothing anywhere. Results stay on the phone until the owner copies or screenshots them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

const BASE = new URL('../', location.href).pathname; // site root, e.g. "/"
const ORBIT_SECONDS = Math.max(
  1,
  Math.min(60, Number(new URLSearchParams(location.search).get('orbit')) || 12),
);
const AFTER_FRAMES = Math.max(
  1,
  Math.min(120, Number(new URLSearchParams(location.search).get('frames')) || 20),
);
const LODS = ['high', 'medium', 'low'];
const PAINTS = [
  ['red', '#B00020', 0.1, 0.35, 1, 0.08],
  ['blue', '#144EA6', 0.1, 0.35, 1, 0.08],
  ['yellow', '#E0A800', 0.1, 0.35, 1, 0.08],
  ['green', '#0E5A34', 0.1, 0.35, 1, 0.08],
  ['silver', '#C8C8CC', 1.0, 0.3, 0.6, 0.15],
  ['matte', '#151517', 0.0, 0.85, 0, 0.5],
];

// Asset URL: when the page is the single-file build, assets are embedded (base64) in window.__ASSETS
// and no network is used (TTFV then does NOT include real network time). Otherwise normal URLs.
const EMBEDDED = typeof window.__ASSETS === 'object' && window.__ASSETS !== null;
const blobCache = {};
function assetUrl(path) {
  if (!EMBEDDED) return `${BASE}${path}`;
  if (!blobCache[path]) {
    const bin = atob(window.__ASSETS[path]);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    blobCache[path] = URL.createObjectURL(new Blob([u8]));
  }
  return blobCache[path];
}
const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
const pct = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))] : 0);
const r1 = (x) => Math.round(x * 10) / 10;
const heapMB = () => (performance.memory ? r1(performance.memory.usedJSHeapSize / 1048576) : null);

function log(msg) {
  $('status').textContent = msg;
}

async function deviceInfo(gpu) {
  const ua = navigator.userAgent;
  let model = 'not reported';
  let browser = 'not reported';
  let platform = 'not reported';
  if (navigator.userAgentData) {
    try {
      const h = await navigator.userAgentData.getHighEntropyValues([
        'model',
        'platformVersion',
        'fullVersionList',
      ]);
      model = h.model || 'not reported';
      platform = `${navigator.userAgentData.platform} ${h.platformVersion || ''}`.trim();
      browser = (h.fullVersionList || []).map((b) => `${b.brand} ${b.version}`).join('; ');
    } catch {
      /* not reported */
    }
  }
  let battery = 'not reported';
  try {
    if (navigator.getBattery) {
      const b = await navigator.getBattery();
      battery = `${Math.round(b.level * 100)}%${b.charging ? ' charging' : ''}`;
    }
  } catch {
    /* not reported */
  }
  const software = /swiftshader|llvmpipe|software|softpipe|basic render/i.test(gpu);
  const android = /Android/i.test(ua) && /Mobile/i.test(ua);
  const real = android && !software;
  return {
    classification: real
      ? 'REAL DEVICE (Android + hardware GPU reported by the browser)'
      : `NOT A REAL-DEVICE RESULT (${!android ? 'not an Android phone browser' : ''}${!android && software ? '; ' : ''}${software ? 'software renderer' : ''})`,
    isRealDevice: real,
    model,
    platform,
    browser,
    userAgent: ua,
    gpu,
    devicePixelRatio: window.devicePixelRatio,
    screen: `${screen.width}x${screen.height}`,
    viewport: `${innerWidth}x${innerHeight}`,
    deviceMemoryGB: navigator.deviceMemory ?? 'not reported',
    cpuCores: navigator.hardwareConcurrency ?? 'not reported',
    connection: navigator.connection
      ? `${navigator.connection.effectiveType || '?'} downlink ${navigator.connection.downlink ?? '?'} Mbps rtt ${navigator.connection.rtt ?? '?'} ms`
      : 'not reported',
    battery,
    jsHeapReported: !!performance.memory,
  };
}

function disposeDeep(obj) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      for (const k of Object.keys(m)) if (m[k] && m[k].isTexture) m[k].dispose();
      m.dispose();
    }
  });
}

async function run() {
  $('start').disabled = true;
  $('start').textContent = '...';
  const runStart = performance.now(); // ms since navigation start is performance.now() itself
  const mount = $('view');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(mount.clientWidth, mount.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  mount.appendChild(renderer.domElement);
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'not available';
  const info = await deviceInfo(gpu);
  $('class').textContent = info.classification;
  $('class').className = info.isRealDevice ? 'real' : 'notreal';

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1A1D24');
  scene.add(new THREE.HemisphereLight('#ffffff', '#2B303A', 0.6));
  const sun = new THREE.DirectionalLight('#ffffff', 2.4);
  sun.position.set(4, 6, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(7, 48),
    new THREE.MeshStandardMaterial({ color: '#0A0C10', roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const camera = new THREE.PerspectiveCamera(40, mount.clientWidth / mount.clientHeight, 0.1, 100);
  camera.position.set(5.6, 2.2, 0);
  camera.lookAt(0, 0.7, 0);

  const out = { kind: 'your-car-real-device-measure', version: 1, device: info, steps: {} };
  const errors = [];

  log('HDRI...');
  try {
    const res = EMBEDDED || innerWidth < 768 ? '1k' : '2k';
    const tex = await new RGBELoader().loadAsync(assetUrl(`hdri/photo_studio_01_${res}.hdr`));
    tex.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = tex;
    scene.background = tex;
    scene.backgroundBlurriness = 0.4;
    scene.backgroundIntensity = 0.3;
    scene.environmentIntensity = 0.9;
    out.hdri = res;
    out.assetsEmbedded = EMBEDDED;
  } catch (e) {
    errors.push('hdri: ' + e);
  }

  let car = null;
  let paintMats = [];
  let wheelNodes = [];
  let wheelClones = null;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  async function loadCar(model, lod) {
    if (car) {
      scene.remove(car);
      disposeDeep(car);
      car = null;
    }
    if (wheelClones) {
      scene.remove(wheelClones);
      disposeDeep(wheelClones);
      wheelClones = null;
    }
    const t0 = performance.now();
    const buf = await fetch(assetUrl(`models/${model}.${lod}.glb`), { cache: 'reload' }).then((r) =>
      r.arrayBuffer(),
    );
    const t1 = performance.now();
    const gltf = await loader.parseAsync(buf, '');
    const g = new THREE.Group();
    g.add(gltf.scene);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = box.getSize(new THREE.Vector3());
    g.scale.setScalar(4.6 / Math.max(size.x, size.z));
    const b2 = new THREE.Box3().setFromObject(g);
    const c = b2.getCenter(new THREE.Vector3());
    g.position.set(-c.x, -b2.min.y, -c.z);
    let tris = 0;
    paintMats = [];
    wheelNodes = [];
    g.traverse((o) => {
      if (!o.isMesh) return;
      tris +=
        (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      o.castShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const mat of mats) {
        const n = (mat.name || '').toLowerCase();
        if (/shadow/.test(n)) o.visible = false;
        else if (/body/.test(n) && !/glass|optics/.test(n)) {
          let phys = mat;
          if (!phys.isMeshPhysicalMaterial) {
            phys = new THREE.MeshPhysicalMaterial({
              color: mat.color.clone(),
              map: mat.map ?? null,
              metalness: mat.metalness,
              roughness: mat.roughness,
              metalnessMap: mat.metalnessMap ?? null,
              roughnessMap: mat.roughnessMap ?? null,
              aoMap: mat.aoMap ?? null,
            });
            phys.name = mat.name;
            o.material = phys;
            mat.dispose();
          }
          paintMats.push(phys);
        }
      }
      const named = /^(wh_|wheel_)/i.test(o.name) || /^(wh_|wheel_)/i.test(o.parent?.name ?? '');
      const mn = mats.map((x) => (x.name || '').toLowerCase()).join(' ');
      if (named && !/body|glass|optics/.test(mn)) wheelNodes.push(o);
    });
    car = g;
    scene.add(g);
    return {
      fetchMs: Math.round(t1 - t0),
      parseMs: Math.round(performance.now() - t1),
      bytes: buf.byteLength,
      triangles: Math.round(tris),
    };
  }

  async function setWheels(kind) {
    if (wheelClones) {
      scene.remove(wheelClones);
      disposeDeep(wheelClones);
      wheelClones = null;
    }
    wheelNodes.forEach((n) => (n.visible = true));
    if (kind === 'original' || wheelNodes.length === 0) return;
    car.updateMatrixWorld(true);
    const box = new THREE.Box3();
    wheelNodes.forEach((n) => box.expandByObject(n));
    const c = box.getCenter(new THREE.Vector3());
    const scale = box.getSize(new THREE.Vector3()).y / 2 / 0.415;
    wheelNodes.forEach((n) => (n.visible = false));
    const gltf = await new GLTFLoader().loadAsync(assetUrl(`models/wheel-${kind}.glb`));
    const group = new THREE.Group();
    for (const sx of [1, -1])
      for (const sz of [1, -1]) {
        const w = gltf.scene.clone(true);
        w.scale.setScalar(scale);
        w.position.set(c.x * sx, c.y, c.z * sz);
        if (sx < 0) w.rotation.y = Math.PI;
        w.traverse((o) => {
          if (o.isMesh) o.castShadow = true;
        });
        group.add(w);
      }
    wheelClones = group;
    scene.add(group);
  }

  function setPaint(i) {
    const [, color, metal, rough, cc, ccr] = PAINTS[i];
    for (const m of paintMats) {
      m.color.set(color);
      m.metalness = metal;
      m.roughness = rough;
      m.clearcoat = cc;
      m.clearcoatRoughness = ccr;
      m.needsUpdate = true;
    }
  }

  let ang = 0;
  function renderFrame() {
    camera.position.set(5.6 * Math.sin(ang), 2.2, 5.6 * Math.cos(ang));
    camera.lookAt(0, 0.7, 0);
    renderer.render(scene, camera);
  }
  const mem = () => ({
    jsHeapMB: heapMB(),
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
  });

  // run an action, then render frames and report time to first frame after it + worst frame in the next 20 frames
  async function timedAction(fn) {
    const before = mem();
    const t0 = performance.now();
    await fn();
    renderFrame();
    await nextFrame();
    renderFrame();
    const firstFrameMs = Math.round(performance.now() - t0);
    let worst = 0;
    let last = performance.now();
    for (let i = 0; i < AFTER_FRAMES; i++) {
      ang += 0.01;
      renderFrame();
      await nextFrame();
      const n = performance.now();
      worst = Math.max(worst, n - last);
      last = n;
    }
    return {
      firstFrameMs,
      worstFrameNext20Ms: Math.round(worst),
      memBefore: before,
      memAfter: mem(),
    };
  }

  // ---- 1. first load: TTFV and TTI (LOD high, coupe)
  log('1/5  First load (TTFV, TTI)...');
  const firstLoad = await loadCar('coupe', 'high');
  renderFrame();
  await nextFrame();
  renderFrame();
  const ttfvFromNavMs = Math.round(performance.now()); // since navigation start
  const ttfvFromTapMs = Math.round(performance.now() - runStart);
  // TTI proxy: first moment after first frame when 5 consecutive frames are each <= 50 ms
  let consec = 0;
  let last = performance.now();
  let ttiMs = null;
  for (let i = 0; i < 600 && ttiMs === null; i++) {
    ang += 0.01;
    renderFrame();
    await nextFrame();
    const n = performance.now();
    if (n - last <= 50) consec++;
    else consec = 0;
    last = n;
    if (consec >= 5) ttiMs = Math.round(n);
  }
  out.steps.firstLoad = {
    note: 'coupe, LOD high. Page timing starts at navigation start. Includes HDRI, renderer, GLB fetch (network) and parse. TTI here = first time after the first frame that 5 frames in a row took 50 ms or less. This is NOT the same definition as the EMULATED numbers (those used control hydration).',
    ttfvFromNavigationStartMs: ttfvFromNavMs,
    ttfvFromStartTapMs: ttfvFromTapMs,
    ttiFromNavigationStartMs: ttiMs,
    glb: firstLoad,
    mem: mem(),
  };

  // ---- 2. FPS per LOD
  out.steps.fps = [];
  for (let li = 0; li < 3; li++) {
    log(`2/5  FPS orbit, LOD ${LODS[li]} (${ORBIT_SECONDS}s)...`);
    const ld = await loadCar('coupe', LODS[li]);
    const dts = [];
    const t0 = performance.now();
    let prev = t0;
    await new Promise((resolve) => {
      const tick = () => {
        const now = performance.now();
        if (now - t0 >= ORBIT_SECONDS * 1000) return resolve();
        ang = ((now - t0) / 1000) * 0.6;
        renderFrame();
        dts.push(now - prev);
        prev = now;
        requestAnimationFrame(tick);
      };
      tick();
    });
    const d = dts.slice(1).sort((a, b) => a - b);
    const fps = d.map((x) => 1000 / x).sort((a, b) => a - b);
    out.steps.fps.push({
      lod: LODS[li],
      seconds: ORBIT_SECONDS,
      frames: d.length,
      medianFps: d.length >= 5 ? r1(1000 / pct(d, 50)) : 'too few frames',
      p5Fps: d.length >= 5 ? r1(pct(fps, 5)) : 'too few frames',
      frameTimeP95Ms: Math.round(pct(d, 95) * 100) / 100,
      load: ld,
      mem: mem(),
    });
  }

  // ---- 3. switching model
  log('3/5  Switching model (coupe/SUV)...');
  await loadCar('coupe', 'high');
  out.steps.switchModel = [];
  for (const m of ['suv', 'coupe', 'suv', 'coupe']) {
    const r = await timedAction(() => loadCar(m, 'high'));
    out.steps.switchModel.push({ to: m, ...r });
  }

  // ---- 4. switching wheels
  log('4/5  Switching wheels...');
  out.steps.switchWheels = [];
  for (const w of ['aero', 'spoke', 'original', 'aero', 'original']) {
    const r = await timedAction(() => setWheels(w));
    out.steps.switchWheels.push({ to: w, ...r });
  }

  // ---- 5. switching colours
  log('5/5  Switching colours...');
  out.steps.switchColours = [];
  for (let i = 0; i < PAINTS.length; i++) {
    const r = await timedAction(async () => setPaint(i));
    out.steps.switchColours.push({ to: PAINTS[i][0], ...r });
  }

  out.errors = errors;
  out.finishedAt = new Date().toISOString();
  renderer.dispose();
  show(out);
}

function show(o) {
  const L = [];
  L.push(o.device.classification);
  L.push(`Device: ${o.device.model} | ${o.device.platform}`);
  L.push(`Browser: ${o.device.browser}`);
  L.push(`GPU: ${o.device.gpu}`);
  L.push(
    `DPR ${o.device.devicePixelRatio} | screen ${o.device.screen} | RAM ${o.device.deviceMemoryGB} GB | cores ${o.device.cpuCores}`,
  );
  L.push(`Network: ${o.device.connection} | battery ${o.device.battery}`);
  const f = o.steps.firstLoad;
  L.push('');
  L.push(
    `FIRST LOAD (coupe, high): TTFV ${f.ttfvFromNavigationStartMs} ms from page open | TTI ${f.ttiFromNavigationStartMs} ms | GLB ${f.glb.bytes} B, ${f.glb.triangles} tris`,
  );
  L.push('');
  L.push('FPS (orbit, ' + ORBIT_SECONDS + ' s each):');
  for (const x of o.steps.fps)
    L.push(
      `  ${x.lod}: median ${x.medianFps} | p5 ${x.p5Fps} | frame p95 ${x.frameTimeP95Ms} ms | load ${x.load.fetchMs}+${x.load.parseMs} ms | tris ${x.load.triangles}`,
    );
  L.push('');
  L.push(
    'SWITCH MODEL (first frame ms | worst frame of next 20 ms | JS heap MB before>after | geometries/textures after):',
  );
  for (const x of o.steps.switchModel)
    L.push(
      `  to ${x.to}: ${x.firstFrameMs} | ${x.worstFrameNext20Ms} | ${x.memBefore.jsHeapMB}>${x.memAfter.jsHeapMB} | ${x.memAfter.geometries}/${x.memAfter.textures}`,
    );
  L.push('SWITCH WHEELS:');
  for (const x of o.steps.switchWheels)
    L.push(
      `  to ${x.to}: ${x.firstFrameMs} | ${x.worstFrameNext20Ms} | ${x.memBefore.jsHeapMB}>${x.memAfter.jsHeapMB} | ${x.memAfter.geometries}/${x.memAfter.textures}`,
    );
  L.push('SWITCH COLOUR:');
  for (const x of o.steps.switchColours)
    L.push(
      `  to ${x.to}: ${x.firstFrameMs} | ${x.worstFrameNext20Ms} | ${x.memBefore.jsHeapMB}>${x.memAfter.jsHeapMB}`,
    );
  L.push('');
  L.push(
    'Memory note: JS heap is from performance.memory (Chrome only, coarse). GPU memory is not readable from a web page: NOT MEASURED.',
  );
  if (o.errors.length) L.push('Errors: ' + o.errors.join(' | '));
  const text = L.join('\n');
  $('summary').textContent = text;
  $('json').value = JSON.stringify(o);
  $('result').hidden = false;
  $('status').textContent = o.device.isRealDevice
    ? 'Done. REAL DEVICE.'
    : 'Done. NOT a real-device result.';
  window.__realDeviceResult = o;
}

$('start').addEventListener('click', () => {
  // First thing on a tap: say so on screen, before any WebGL work.
  $('status').textContent = 'Start tapped. Starting... / تم الضغط، جاري البدء...';
  run().catch((e) => {
    $('status').textContent = 'FAILED: ' + e;
    $('start').disabled = false;
    $('start').textContent = 'Start again / ابدأ تاني';
  });
});
$('copy').addEventListener('click', async () => {
  const t = $('summary').textContent + '\n\nJSON:\n' + $('json').value;
  try {
    await navigator.clipboard.writeText(t);
    $('copy').textContent = 'Copied / اتنسخ';
  } catch {
    $('json').hidden = false;
    $('json').select();
    $('copy').textContent = 'Long-press the box and copy / انسخ من الصندوق';
  }
});
$('share')?.addEventListener('click', async () => {
  const t = $('summary').textContent;
  if (navigator.share) await navigator.share({ title: 'Real-device 3D measurement', text: t });
});

// The page code is loaded and the handler above is attached: only now allow a tap.
$('start').disabled = false;
$('start').textContent = 'ابدأ القياس / Start';
// Probe WebGL now and print the result, so a device without WebGL is visible before Start.
(function probeWebgl() {
  let line = 'WebGL: ';
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) line += 'context is NULL (WebGL not available in this browser)';
    else {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      line +=
        ('WebGL2RenderingContext' in window && gl instanceof window.WebGL2RenderingContext
          ? 'WebGL2'
          : 'WebGL1') +
        ' ok, renderer: ' +
        r;
    }
  } catch (e) {
    line += 'probe threw: ' + e;
  }
  $('status').textContent = 'Ready. Tap Start. / جاهز، اضغط ابدأ. ' + line;
})();
