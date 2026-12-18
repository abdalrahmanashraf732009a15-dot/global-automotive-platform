'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { deviceIdentity, isWebGLAvailable, probeWebGL, type WebGLProbe } from '@/lib/webgl';

declare global {
  interface Window {
    __measure?: unknown;
  }
}

/**
 * /studio/measure runner (Stage 03, J6). Not linked in nav.
 * Runs a scripted 30 second orbit scene for each LOD on the generic coupe,
 * records median + p5 fps, frame-time p95, load time and device info, then
 * shows JSON + a copy button + a plain-language summary. Sends nothing
 * anywhere; results stay on the device until the owner copies them.
 */

type LodResult = {
  lod: number;
  loadMs: number;
  triangles: number;
  glbBytes: number;
  frames: number;
  medianFps: number;
  p5Fps: number;
  frameTimeP95Ms: number;
};

type MeasureResult = {
  kind: 'your-car-studio-measure';
  version: 1;
  secondsPerLod: number;
  model: string;
  gpu: string;
  userAgent: string;
  devicePixelRatio: number;
  screen: string;
  battery: string;
  results: LodResult[];
};

const SECONDS = 30;
const LOD_NAMES = ['high', 'medium', 'low'] as const;

type Labels = {
  title: string;
  intro: string;
  running: string;
  done: string;
  summaryTitle: string;
  copyJson: string;
  copied: string;
  line: string;
  deviceTitle: string;
  gpu: string;
  dpr: string;
  screen: string;
  battery: string;
  offlineNote: string;
  lodNames: [string, string, string];
  webglUnavailable: string;
  /** Diagnostics: a refusal has to say why, in a form a person can screenshot. */
  diagNoWebgl: string;
  diagRuntime: string;
  diagWebgl2: string;
  diagWebgl: string;
  diagRenderer: string;
  diagVendor: string;
  diagError: string;
  diagDevice: string;
  diagUa: string;
  diagScreen: string;
  diagYes: string;
  diagNo: string;
  diagRetry: string;
  buildLabel: string;
  start: string;
  preTitle: string;
};

/** Everything a refusal has to show: what was asked, what answered, and what failed. */
type Failure = {
  kind: 'no-webgl' | 'runtime';
  probe: WebGLProbe;
  errorName: string;
  errorMessage: string;
  stack: string;
  device: string;
  ua: string;
  dpr: number;
  screen: string;
};

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

/**
 * Builds the diagnostic a refusal has to show. It probes WebGL again at the moment of
 * failure (a context can be lost, not just absent), reads the renderer string when a
 * context exists, and keeps the error itself instead of swallowing it: the old code showed
 * one message for "no WebGL" and for every other exception, which is why a device that had
 * WebGL and failed later still read as "3D is not available on this device".
 */
async function describeFailure(kind: Failure['kind'], e: unknown): Promise<Failure> {
  const probe = probeWebGL();
  const { model } = await deviceIdentity();
  const err = e instanceof Error ? e : null;
  return {
    kind,
    probe,
    errorName: err ? err.name : e === null ? '' : 'Error',
    errorMessage: err ? err.message : e === null ? '' : String(e),
    stack: err?.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : '',
    device: model,
    ua: navigator.userAgent,
    dpr: window.devicePixelRatio,
    screen: `${window.screen.width}x${window.screen.height}`,
  };
}

export default function MeasureRunner({ labels }: { labels: Labels }) {
  const mount = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<string>('');
  const [result, setResult] = useState<MeasureResult | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  /* Nothing runs before a press: a page that pulls a 2k HDRI, a high-detail model and a
     30-second orbit on load spends a visitor's data and battery without being asked, and on
     a device that cannot finish it starts a run the visitor never sees. */
  const [armed, setArmed] = useState(false);
  const [pre, setPre] = useState<{ probe: WebGLProbe; device: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const started = useRef(false);

  const copy = useCallback(async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, []);

  useEffect(() => {
    void (async () => {
      const probe = probeWebGL();
      const { model } = await deviceIdentity();
      setPre({ probe, device: model });
    })();
  }, []);

  useEffect(() => {
    if (!armed) return;
    if (started.current) return;
    started.current = true;
    if (!isWebGLAvailable()) {
      void describeFailure('no-webgl', null).then(setFailure);
      return;
    }
    let disposed = false;
    let raf = 0;
    (async () => {
      const THREE = await import('three');
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
      const { RGBELoader } = await import('three/examples/jsm/loaders/RGBELoader.js');
      const el = mount.current;
      if (!el || disposed) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      el.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#1A1D24');
      scene.add(new THREE.HemisphereLight('#ffffff', '#2B303A', 0.6));
      const sun = new THREE.DirectionalLight('#ffffff', 2.4);
      sun.position.set(4, 6, 3);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -5;
      sun.shadow.camera.right = 5;
      sun.shadow.camera.top = 5;
      sun.shadow.camera.bottom = -5;
      sun.shadow.bias = -0.0005;
      scene.add(sun);
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(7, 48),
        new THREE.MeshStandardMaterial({ color: '#0A0C10', roughness: 0.9 }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);
      const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'not available';
      // fixed environment for comparable runs
      try {
        const tex = await new RGBELoader().loadAsync('/hdri/photo_studio_01_2k.hdr');
        if (disposed) return;
        tex.mapping = THREE.EquirectangularReflectionMapping;
        scene.environment = tex;
        scene.background = tex;
        scene.backgroundBlurriness = 0.4;
        scene.backgroundIntensity = 0.3;
        scene.environmentIntensity = 0.9;
      } catch {
        /* env optional for measurement */
      }

      const results: LodResult[] = [];
      for (let lod = 0; lod <= 2; lod++) {
        if (disposed) return;
        setPhase(labels.running.replace('{lod}', labels.lodNames[lod]));
        const t0 = performance.now();
        const buf = await fetch(`/models/coupe.${LOD_NAMES[lod]}.glb`).then((r) => r.arrayBuffer());
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        const gltf = await loader.parseAsync(buf, '');
        if (disposed) return;
        const loadMs = Math.round(performance.now() - t0);
        const car = new THREE.Group();
        car.add(gltf.scene);
        const box = new THREE.Box3().setFromObject(gltf.scene, true);
        const size = box.getSize(new THREE.Vector3());
        const s = 4.6 / Math.max(size.x, size.z);
        car.scale.setScalar(s);
        const b2 = new THREE.Box3().setFromObject(car, true);
        const c = b2.getCenter(new THREE.Vector3());
        car.position.set(-c.x, -b2.min.y, -c.z);
        let tris = 0;
        car.traverse((o) => {
          const m = o as import('three').Mesh;
          if (!m.isMesh) return;
          tris +=
            (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
          m.castShadow = true;
        });
        scene.add(car);

        // scripted 30 s orbit, fixed radius/speed for comparable runs
        const frameTimes: number[] = [];
        const start = performance.now();
        let last = start;
        await new Promise<void>((resolve) => {
          const tick = () => {
            const now = performance.now();
            if (now - start >= SECONDS * 1000) {
              resolve();
              return;
            }
            const t = (now - start) / 1000;
            const ang = t * 0.6; // rad/s, constant
            camera.position.set(
              5.6 * Math.sin(ang),
              2.2 + Math.sin(t * 0.3) * 0.4,
              5.6 * Math.cos(ang),
            );
            camera.lookAt(0, 0.7, 0);
            renderer.render(scene, camera);
            frameTimes.push(now - last);
            last = now;
            raf = requestAnimationFrame(tick);
          };
          tick();
        });
        cancelAnimationFrame(raf);
        // drop the first frame (includes pipeline warmup)
        const dts = frameTimes.slice(1).sort((a, b) => a - b);
        const medianDt = percentile(dts, 50);
        const p95Dt = percentile(dts, 95);
        const fpsSorted = dts.map((d) => 1000 / d).sort((a, b) => a - b);
        results.push({
          lod,
          loadMs,
          triangles: Math.round(tris),
          glbBytes: buf.byteLength,
          frames: dts.length,
          medianFps: Math.round((1000 / medianDt) * 10) / 10,
          p5Fps: Math.round(percentile(fpsSorted, 5) * 10) / 10,
          frameTimeP95Ms: Math.round(p95Dt * 100) / 100,
        });
        scene.remove(car);
        car.traverse((o) => {
          const m = o as import('three').Mesh;
          if (m.isMesh) {
            m.geometry.dispose();
            const mat = m.material as import('three').Material | import('three').Material[];
            (Array.isArray(mat) ? mat : [mat]).forEach((x) => x.dispose());
          }
        });
      }

      let battery = 'not reported';
      const nav = navigator as Navigator & {
        getBattery?: () => Promise<{ level: number; charging: boolean }>;
      };
      if (nav.getBattery) {
        try {
          const b = await nav.getBattery();
          battery = `${Math.round(b.level * 100)}%${b.charging ? ' (charging)' : ''}`;
        } catch {
          /* not reported */
        }
      }
      if (disposed) return;
      const finalResult: MeasureResult = {
        kind: 'your-car-studio-measure',
        version: 1,
        secondsPerLod: SECONDS,
        model: 'coupe',
        gpu,
        userAgent: navigator.userAgent,
        devicePixelRatio: window.devicePixelRatio,
        screen: `${window.screen.width}x${window.screen.height}`,
        battery,
        results,
      };
      setResult(finalResult);
      setPhase(labels.done);
      window.__measure = finalResult;
      renderer.dispose();
      renderer.forceContextLoss();
    })().catch((e: unknown) => {
      console.error('measure failed', e);
      void describeFailure('runtime', e).then(setFailure);
    });
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
    };
  }, [armed, labels]);

  const fmt = (template: string, r: LodResult) =>
    template
      .replace('{lod}', labels.lodNames[r.lod])
      .replace('{median}', String(r.medianFps))
      .replace('{p5}', String(r.p5Fps))
      .replace('{p95}', String(r.frameTimeP95Ms))
      .replace('{loadMs}', String(r.loadMs))
      .replace('{tris}', r.triangles.toLocaleString());

  return (
    <div>
      <p>{labels.intro}</p>
      {!armed ? (
        <section aria-live="polite">
          <p style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 12px' }}>
            {labels.preTitle}
          </p>
          <dl style={{ margin: '0 0 16px' }}>
            {[
              [labels.diagWebgl2, pre?.probe.webgl2 ? labels.diagYes : labels.diagNo],
              [labels.diagWebgl, pre?.probe.webgl ? labels.diagYes : labels.diagNo],
              [labels.diagRenderer, pre?.probe.renderer ?? '-'],
              [labels.diagDevice, pre?.device ?? '-'],
            ].map(([term, value]) => (
              <div key={term} style={{ margin: '0 0 10px' }}>
                <dt style={{ fontSize: 14, opacity: 0.8 }}>{term}</dt>
                <dd
                  dir="ltr"
                  style={{
                    margin: 0,
                    fontSize: '1.15rem',
                    fontWeight: 700,
                    wordBreak: 'break-word',
                  }}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <p>
            <button type="button" className="btn" onClick={() => setArmed(true)}>
              {labels.start}
            </button>
          </p>
        </section>
      ) : failure ? (
        <section data-testid="measure-diagnostic" aria-live="polite">
          <p style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0 0 12px' }}>
            {failure.kind === 'no-webgl' ? labels.diagNoWebgl : labels.diagRuntime}
          </p>
          <dl style={{ margin: 0 }}>
            {[
              [labels.diagWebgl2, failure.probe.webgl2 ? labels.diagYes : labels.diagNo],
              [labels.diagWebgl, failure.probe.webgl ? labels.diagYes : labels.diagNo],
              [labels.diagRenderer, failure.probe.renderer],
              [labels.diagVendor, failure.probe.vendor],
              [
                labels.diagError,
                [failure.errorName, failure.errorMessage].filter(Boolean).join(': ') || '-',
              ],
              [labels.diagDevice, failure.device],
              [labels.diagScreen, `${failure.screen} @${failure.dpr}x`],
              [labels.diagUa, failure.ua],
            ].map(([term, value]) => (
              <div key={term} style={{ margin: '0 0 10px' }}>
                <dt style={{ fontSize: 14, opacity: 0.8 }}>{term}</dt>
                <dd
                  dir="ltr"
                  style={{
                    margin: 0,
                    fontSize: '1.35rem',
                    fontWeight: 700,
                    wordBreak: 'break-word',
                  }}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {failure.stack && (
            <p dir="ltr" style={{ fontSize: 12, wordBreak: 'break-word' }}>
              {failure.stack}
            </p>
          )}
          <p>
            <button type="button" className="btn" onClick={() => location.reload()}>
              {labels.diagRetry}
            </button>
          </p>
        </section>
      ) : (
        <>
          <div
            ref={mount}
            style={{ width: '100%', height: 420, borderRadius: 12, overflow: 'hidden' }}
          />
          <p aria-live="polite">{phase}</p>
        </>
      )}
      {result && (
        <>
          <h2>{labels.summaryTitle}</h2>
          <ul>
            {result.results.map((r) => (
              <li key={r.lod}>{fmt(labels.line, r)}</li>
            ))}
          </ul>
          <h2>{labels.deviceTitle}</h2>
          <ul>
            <li>
              {labels.gpu}: <span dir="ltr">{result.gpu}</span>
            </li>
            <li>
              {labels.dpr}: {result.devicePixelRatio}
            </li>
            <li>
              {labels.screen}: <span dir="ltr">{result.screen}</span>
            </li>
            <li>
              {labels.battery}: {result.battery}
            </li>
          </ul>
          <pre dir="ltr" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontSize: 12 }}>
            {JSON.stringify(result, null, 2)}
          </pre>
          <button
            style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #94a3b8' }}
            onClick={() => copy(JSON.stringify(result))}
          >
            {labels.copyJson}
          </button>{' '}
          {copied && <span>{labels.copied}</span>}
          <p style={{ fontSize: 14, opacity: 0.8 }}>{labels.offlineNote}</p>
        </>
      )}
    </div>
  );
}
