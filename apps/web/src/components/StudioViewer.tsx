'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { chooseInitialLod } from '@/lib/lod-policy';
import { isWebGLAvailable } from '@/lib/webgl';
import { loadGlb } from '@/lib/glb-loader';
import { DEFAULT_CAMERA_PRESETS, resolveCamera, type CameraPresetCode } from '@/lib/camera-presets';
import { findVehicle, loadAssetManifest, lodFor, type AssetBounds } from '@/lib/asset-manifest';

declare global {
  interface Window {
    __studio?: Record<string, number | string>;
  }
}

type Quality = 'auto' | 'low' | 'medium' | 'high';
/** A model the viewer can load: the two Stage 02 placeholders and the two procedural test vehicles. */
type ModelId = 'coupe' | 'suv' | 'test_sport_001' | 'test_suv_001';
type Wheels = 'original' | 'aero' | 'spoke';
type Env = 'studio' | 'outdoor';

type Paint = {
  key: string;
  color: string;
  metal: number;
  rough: number;
  cc: number;
  ccRough: number;
};
// 6 paints: 4 gloss, 1 metallic, 1 matte. Applied to the body paint material only.
const PAINTS: Paint[] = [
  { key: 'red', color: '#B00020', metal: 0.1, rough: 0.35, cc: 1, ccRough: 0.08 },
  { key: 'blue', color: '#144EA6', metal: 0.1, rough: 0.35, cc: 1, ccRough: 0.08 },
  { key: 'yellow', color: '#E0A800', metal: 0.1, rough: 0.35, cc: 1, ccRough: 0.08 },
  { key: 'green', color: '#0E5A34', metal: 0.1, rough: 0.35, cc: 1, ccRough: 0.08 },
  { key: 'silver', color: '#C8C8CC', metal: 1.0, rough: 0.3, cc: 0.6, ccRough: 0.15 },
  { key: 'matte', color: '#151517', metal: 0.0, rough: 0.85, cc: 0, ccRough: 0.5 },
];

// Textures a material can hold; dispose() on a material does NOT free them.
const MATERIAL_TEXTURE_KEYS = [
  'map',
  'metalnessMap',
  'roughnessMap',
  'normalMap',
  'aoMap',
  'emissiveMap',
  'envMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'clearcoatMap',
  'clearcoatRoughnessMap',
  'clearcoatNormalMap',
] as const;

function disposeMaterial(mat: import('three').Material) {
  const anyMat = mat as unknown as Record<string, unknown>;
  for (const k of MATERIAL_TEXTURE_KEYS) {
    const t = anyMat[k] as { isTexture?: boolean; dispose?: () => void } | null | undefined;
    if (t && t.isTexture && typeof t.dispose === 'function') t.dispose();
  }
  mat.dispose();
}

function disposeObjectDeep(root: import('three').Object3D) {
  root.traverse((o) => {
    const m = o as import('three').Mesh;
    if (m.isMesh) {
      m.geometry.dispose();
      const mat = m.material as import('three').Material | import('three').Material[];
      (Array.isArray(mat) ? mat : [mat]).forEach(disposeMaterial);
    }
  });
}

type Props = {
  labels: {
    model: string;
    lod: string;
    coupe: string;
    suv: string;
    testSport: string;
    testSuv: string;
    loading: string;
    stats: string;
    paint: string;
    paints: Record<string, string>;
    wheels: string;
    wheelOriginal: string;
    wheelAero: string;
    wheelSpoke: string;
    env: string;
    envStudio: string;
    envOutdoor: string;
    quality: string;
    qAuto: string;
    qLow: string;
    qMedium: string;
    qHigh: string;
    lodAuto: string;
    active: string;
    measureTitle: string;
    copyJson: string;
    copyRow: string;
    copied: string;
    measuring: string;
    canvasHint: string;
    webglUnavailable: string;
    contextLost: string;
    /** Shown beside the paint control when the model's body is a baked texture. */
    noPaint: string;
    /** Localised names for the fallback camera presets, keyed by preset code. */
    presetCodes: Record<string, string>;
    /** True when the page rendered the stored camera presets, so the fallback row stays out of the way. */
    storedPresets: boolean;
    /** Accessible name of the canvas: on an Arabic page it must not be the English literal. */
    viewerLabel: string;
  };
};

/** The viewer's label set, so the page and the launcher share one type. */
export type StudioViewerLabels = Props['labels'];

type Three = typeof import('three');
type MeasureData = {
  userAgent: string;
  gpu: string;
  devicePixelRatio: number;
  model: string;
  lod: number;
  glbBytes: number;
  timeToFirstFrameMs: number;
  medianFps: number;
  worstFps: number;
  onePercentLowFps: number;
  qualityChosen: string;
  seconds: number;
};

export default function StudioViewer({ labels }: Props) {
  const mount = useRef<HTMLDivElement>(null);
  const [model, setModel] = useState<ModelId>('coupe');
  const [lodSel, setLodSel] = useState<'auto' | number>('auto');
  const [paint, setPaint] = useState(0);
  /* Whether this model's body can be repainted at all: a baked colour map multiplies any
     colour set on it, so the paint would tint a photo instead of repainting a surface. */
  const [paintable, setPaintable] = useState(true);
  const [wheels, setWheels] = useState<Wheels>('original');
  const [env, setEnv] = useState<Env>('studio');
  const [quality, setQuality] = useState<Quality>('auto');
  const [autoLevel, setAutoLevel] = useState<'high' | 'medium' | 'low'>('high');
  const [stats, setStats] = useState('');
  const [busy, setBusy] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bounds, setBounds] = useState<AssetBounds | null>(null);
  const [presetCode, setPresetCode] = useState<CameraPresetCode>('360');
  const [copied, setCopied] = useState(false);
  const [measureOn, setMeasureOn] = useState(false);
  const [measure, setMeasure] = useState<MeasureData | null>(null);
  // null = WebGL works; 'unsupported' = no WebGL at all; 'lost' = context lost,
  // waiting for the browser to restore it (viewer rebuilds on restore).
  const [glState, setGlState] = useState<null | 'unsupported' | 'lost'>(null);
  const [glEpoch, setGlEpoch] = useState(0);
  // bumped when the renderer+scene are created: makes the model-load effect
  // deterministic instead of relying on the 1s stats re-render to notice
  const [rendererReady, setRendererReady] = useState(0);

  const R = useRef<{
    THREE?: Three;
    renderer?: import('three').WebGLRenderer;
    scene?: import('three').Scene;
    camera?: import('three').PerspectiveCamera;
    controls?: import('three/examples/jsm/controls/OrbitControls.js').OrbitControls;
    sun?: import('three').DirectionalLight;
    car?: import('three').Group;
    paintMats: import('three').MeshPhysicalMaterial[];
    origWheelNodes: import('three').Object3D[];
    wheelClones?: import('three').Object3D;
    /* Where the replacement wheels ended up, for the wheel-mount regression test. */
    wheelStats: { clones: number; triangles: number; spread: number };
    envTex?: import('three').Texture;
    tris: number;
    loadMs: number;
    model?: string;
    glbBytes: number;
    effLod: number;
    tff: number;
    frameTimes: number[];
    measureDone: boolean;
    mountTime: number;
    autoCheckUntil: number;
    autoFrames: number[];
    loads: number;
    inFlight: number;
    gpu?: string;
  }>({
    paintMats: [],
    origWheelNodes: [],
    wheelStats: { clones: 0, triangles: 0, spread: 0 },
    tris: 0,
    loadMs: 0,
    glbBytes: 0,
    effLod: 0,
    tff: 0,
    frameTimes: [],
    measureDone: false,
    mountTime: 0,
    autoCheckUntil: 0,
    autoFrames: [],
    loads: 0,
    inFlight: 0,
  });

  const level = quality === 'auto' ? autoLevel : quality;
  const effLod = lodSel === 'auto' ? (level === 'high' ? 0 : level === 'medium' ? 1 : 2) : lodSel;

  // one-time: measure flag, optional LOD pin from the URL, else adaptive policy.
  // The policy starts low (docs/3d-spike.md: ship LOD2 first, upgrade later) and
  // its thresholds are PROPOSED until real-device runs tune them.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setMeasureOn(q.get('measure') === '1');
    const l = q.get('lod');
    if (l === '0' || l === '1' || l === '2') {
      setLodSel(Number(l));
      return;
    }
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { effectiveType?: 'slow-2g' | '2g' | '3g' | '4g'; saveData?: boolean };
    };
    setLodSel(
      chooseInitialLod({
        deviceMemory: nav.deviceMemory,
        hardwareConcurrency: nav.hardwareConcurrency,
        effectiveType: nav.connection?.effectiveType,
        saveData: nav.connection?.saveData,
      }),
    );
  }, []);

  // ---------- renderer + scene, created once per GL epoch ----------
  useEffect(() => {
    if (!isWebGLAvailable()) {
      setGlState('unsupported');
      return;
    }
    let disposed = false;
    let raf = 0;
    let frames = 0;
    let last = performance.now();
    let fps = 0;
    let renderer: import('three').WebGLRenderer | null = null;
    let onLost: ((e: Event) => void) | null = null;
    let onRestored: (() => void) | null = null;
    let onVis: (() => void) | null = null;
    (async () => {
      const THREE = await import('three');
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
      const el = mount.current;
      if (!el || disposed) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true });
      } catch {
        setGlState('unsupported');
        return;
      }
      const rnd = renderer;
      rnd.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      rnd.setSize(w, h);
      // P1d: ACES filmic tone mapping, sRGB output (three default), soft shadows.
      rnd.toneMapping = THREE.ACESFilmicToneMapping;
      rnd.toneMappingExposure = 1.0;
      rnd.shadowMap.enabled = true;
      rnd.shadowMap.type = THREE.PCFSoftShadowMap;
      el.appendChild(rnd.domElement);

      // GPU context loss: show the poster fallback, rebuild on restore.
      onLost = (e: Event) => {
        e.preventDefault();
        setGlState('lost');
      };
      onRestored = () => {
        setGlState(null);
        setGlEpoch((x) => x + 1);
      };
      rnd.domElement.addEventListener('webglcontextlost', onLost);
      rnd.domElement.addEventListener('webglcontextrestored', onRestored);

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
      // ground: dark disc + a shadow-catcher plane just above it
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(7, 48),
        new THREE.MeshStandardMaterial({ color: '#0A0C10', roughness: 0.9 }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);
      const catcher = new THREE.Mesh(
        new THREE.CircleGeometry(7, 48),
        new THREE.ShadowMaterial({ opacity: 0.35 }),
      );
      catcher.rotation.x = -Math.PI / 2;
      catcher.position.y = 0.002;
      catcher.receiveShadow = true;
      scene.add(catcher);
      const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
      camera.position.set(5, 2.2, 6);
      const controls = new OrbitControls(camera, rnd.domElement);
      controls.target.set(0, 0.7, 0);
      controls.enableDamping = true;
      controls.maxPolarAngle = Math.PI / 2 - 0.05;
      // No auto-rotate anywhere in this viewer, so prefers-reduced-motion is
      // respected by construction. The scripted rotating scene lives only on
      // the opt-in /studio/measure page.
      R.current = {
        ...R.current,
        THREE,
        renderer: rnd,
        scene,
        camera,
        controls,
        sun,
        mountTime: performance.now(),
      };

      // GPU renderer string for the Measure panel
      const gl = rnd.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'not available';

      const tick = () => {
        controls.update();
        rnd.render(scene, camera);
        const now = performance.now();
        const dt = now - last;
        frames++;
        // first frame timestamp
        if (R.current.tff === 0) R.current.tff = Math.round(now - R.current.mountTime);
        // measure-mode frame times (first 20 s after first frame)
        if (R.current.frameTimes.length >= 0 && !R.current.measureDone && R.current.tff > 0) {
          const elapsed = now - R.current.mountTime - R.current.tff;
          if (elapsed <= 20000) R.current.frameTimes.push(dt);
          else R.current.measureDone = true;
        }
        // auto quality ladder: judge the first 3 s, then re-judge every 2 s
        if (R.current.autoCheckUntil > 0) {
          R.current.autoFrames.push(dt);
          if (now >= R.current.autoCheckUntil) {
            const a = [...R.current.autoFrames].sort((x, y) => x - y);
            const med = a[Math.floor(a.length / 2)] ?? 16;
            R.current.autoFrames = [];
            if (med > 22) {
              setAutoLevel((p) => {
                const next = p === 'high' ? 'medium' : 'low';
                if (next !== 'low') R.current.autoCheckUntil = performance.now() + 2000;
                else R.current.autoCheckUntil = 0;
                return next;
              });
            } else {
              R.current.autoCheckUntil = 0;
            }
          }
        }
        if (dt >= 1000) {
          fps = Math.round((frames * 1000) / dt);
          frames = 0;
          last = now;
          window.__studio = {
            model: R.current.model ?? model,
            lod: R.current.effLod,
            loadMs: R.current.loadMs,
            ttfMs: R.current.tff,
            triangles: Math.round(R.current.tris),
            // where the replacement wheels went: the wheel-mount test reads these
            wheelClones: R.current.wheelStats.clones,
            wheelTriangles: R.current.wheelStats.triangles,
            wheelSpreadM: R.current.wheelStats.spread,
            fps,
            drawCalls: rnd.info.render.calls,
            // memory counters for the leak test (geometries/textures return to
            // baseline after model switches when disposal is complete)
            geometries: rnd.info.memory.geometries,
            textures: rnd.info.memory.textures,
            ready: R.current.tff > 0 ? 1 : 0,
            loads: R.current.loads,
            inFlight: R.current.inFlight,
          };
          setStats(
            `${R.current.model ?? model} ${['High', 'Medium', 'Low'][R.current.effLod]}: ${Math.round(R.current.tris).toLocaleString()} tris, load ${R.current.loadMs} ms, ${fps} fps`,
          );
        }
        raf = requestAnimationFrame(tick);
      };
      tick();

      // Pause rendering while the tab is hidden; resume on return with a fresh
      // clock so the pause is not counted as one giant frame.
      onVis = () => {
        if (document.hidden) {
          cancelAnimationFrame(raf);
          raf = 0;
        } else if (!raf) {
          last = performance.now();
          frames = 0;
          raf = requestAnimationFrame(tick);
        }
      };
      document.addEventListener('visibilitychange', onVis);
      R.current.gpu = gpu;
      setRendererReady((x) => x + 1);
    })();
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      if (onVis) document.removeEventListener('visibilitychange', onVis);
      if (renderer) {
        if (onLost) renderer.domElement.removeEventListener('webglcontextlost', onLost);
        if (onRestored) renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      }
      const { renderer: rnd, controls, scene, car, wheelClones, envTex, sun } = R.current;
      // full GPU cleanup: car, wheel clones, environment texture, then renderer
      if (car && scene) {
        scene.remove(car);
        disposeObjectDeep(car);
        R.current.car = undefined;
      }
      if (wheelClones && scene) {
        scene.remove(wheelClones);
        disposeObjectDeep(wheelClones);
        R.current.wheelClones = undefined;
      }
      if (envTex) {
        envTex.dispose();
        R.current.envTex = undefined;
      }
      sun?.shadow.map?.dispose();
      controls?.dispose();
      rnd?.dispose();
      rnd?.forceContextLoss();
      rnd?.domElement.remove();
      R.current.renderer = undefined;
      R.current.scene = undefined;
      R.current.controls = undefined;
    };
  }, [glEpoch]);

  // Keep the render-loop ref in sync with the selected model. The rAF tick
  // lives in a mount-only effect, so a bare `model` capture there goes stale
  // after a model switch (wrong stats label, wrong window.__studio.model).
  useEffect(() => {
    R.current.model = model;
  }, [model]);

  // ---------- quality application ----------
  useEffect(() => {
    const { renderer, sun } = R.current;
    if (!renderer || !sun) return;
    /* The resolution ladder is a multiple of the canvas box, not of the screen. Capping it at
       the device pixel ratio made the control a no-op on a DPR 1 display: measured there, the
       backing store stayed 1224x420 and the triangle count and frame rate did not move at low,
       medium or high, so only the shadow half of the control did anything. High now renders at
       2x and the browser downsamples it, medium at 1.5x, low at 1x; on a DPR 3 phone the same
       ladder is below native, which is the direction a quality control should move. */
    renderer.setPixelRatio(level === 'high' ? 2 : level === 'medium' ? 1.5 : 1);
    renderer.shadowMap.enabled = level !== 'low';
    sun.castShadow = level !== 'low';
    if (level !== 'low')
      sun.shadow.mapSize.set(level === 'high' ? 1024 : 512, level === 'high' ? 1024 : 512);
    sun.shadow.map?.dispose();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (sun.shadow as any).map = null;
    if (quality === 'auto') R.current.autoCheckUntil = performance.now() + 3000;
  }, [level, quality, glEpoch]);

  // ---------- model load (model or effective LOD change) ----------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { THREE, scene } = R.current;
      if (!THREE || !scene) return;
      // remove previous car, freeing geometry, materials AND their textures
      if (R.current.car) {
        scene.remove(R.current.car);
        disposeObjectDeep(R.current.car);
        R.current.car = undefined;
        R.current.paintMats = [];
        R.current.origWheelNodes = [];
      }
      if (R.current.wheelClones) {
        scene.remove(R.current.wheelClones);
        disposeObjectDeep(R.current.wheelClones);
        R.current.wheelClones = undefined;
      }
      setBusy(true);
      // Publish the in-flight state immediately: the stats tick only runs once a second, so
      // a reader could otherwise sample while a load is still in flight and see the previous
      // model's geometries beside the new one. This changes only what the viewer reports.
      R.current.inFlight += 1;
      if (window.__studio) window.__studio.inFlight = R.current.inFlight;
      const t0 = performance.now();
      const LOD_NAMES = ['high', 'medium', 'low'] as const;
      const url = `/models/${model}.${LOD_NAMES[effLod]}.glb`;
      let loaded;
      try {
        setLoadError(null);
        setProgress(0);
        loaded = await loadGlb(url, { onProgress: (p) => setProgress(p.ratio) });
      } catch (e) {
        // A failed load shows the reason instead of a blank canvas.
        setLoadError(e instanceof Error ? e.message : String(e));
        setProgress(null);
        setBusy(false);
        R.current.inFlight = Math.max(0, R.current.inFlight - 1);
        if (window.__studio) window.__studio.inFlight = R.current.inFlight;
        return;
      }
      setProgress(null);
      const gltf = { scene: loaded.scene };
      if (cancelled) {
        // loaded but already superseded: free what we parsed before dropping it
        loaded.dispose();
        R.current.inFlight = Math.max(0, R.current.inFlight - 1);
        if (window.__studio) window.__studio.inFlight = R.current.inFlight;
        return;
      }
      R.current.loadMs = Math.round(performance.now() - t0);
      R.current.glbBytes = loaded.bytes;
      R.current.effLod = effLod;
      const car = new THREE.Group();
      car.add(gltf.scene);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const size = box.getSize(new THREE.Vector3());
      const s = 4.6 / Math.max(size.x, size.z);
      car.scale.setScalar(s);
      const b2 = new THREE.Box3().setFromObject(car);
      const c = b2.getCenter(new THREE.Vector3());
      car.position.set(-c.x, -b2.min.y, -c.z);
      let tris = 0;
      const paintMats: import('three').MeshPhysicalMaterial[] = [];
      const wheelNodes: import('three').Object3D[] = [];
      car.traverse((o) => {
        const m = o as import('three').Mesh;
        if (!m.isMesh) return;
        tris +=
          (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
        m.castShadow = true;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          const n = (mat.name || '').toLowerCase();
          if (/shadow/.test(n)) {
            m.visible = false; // baked shadow quad replaced by real shadows
          } else if (/body/.test(n) && !/glass|optics/.test(n)) {
            // normalise to MeshPhysicalMaterial so clearcoat always works
            let phys = mat as import('three').MeshPhysicalMaterial;
            if (!(phys as unknown as { isMeshPhysicalMaterial?: boolean }).isMeshPhysicalMaterial) {
              const std = mat as import('three').MeshStandardMaterial;
              phys = new THREE.MeshPhysicalMaterial({
                color: std.color.clone(),
                map: std.map ?? null,
                metalness: std.metalness,
                roughness: std.roughness,
                metalnessMap: std.metalnessMap ?? null,
                roughnessMap: std.roughnessMap ?? null,
                aoMap: std.aoMap ?? null,
              });
              phys.name = mat.name;
              m.material = phys;
              mat.dispose(); // replaced standard material no longer needed
            }
            paintMats.push(phys);
          }
        }
        const namedLikeWheel =
          /^(wh_|wheel_)/i.test(m.name) || /^(wh_|wheel_)/i.test(o.parent?.name ?? '');
        // Some exports group the whole car under a "Wheel_" node (suv.lod*). A mesh is
        // only a wheel when its material is not a body/glass/optics material.
        const matNames = mats.map((x) => (x.name || '').toLowerCase()).join(' ');
        if (namedLikeWheel && !/body|glass|optics/.test(matNames)) {
          wheelNodes.push(m);
        }
      });
      R.current.tris = tris;
      R.current.paintMats = paintMats;
      /* A body material with a colour map is a photo of a painted surface: multiplying a
         colour into it tints the photo and leaves the car the colour it was photographed
         (measured on the SUV: Gloss red renders as dark grey). The control is disabled for
         those models instead of pretending. */
      setPaintable(paintMats.some((m) => !(m as unknown as { map?: unknown }).map));
      R.current.origWheelNodes = wheelNodes;
      R.current.car = car;
      scene.add(car);
      R.current.loads += 1;
      R.current.inFlight = Math.max(0, R.current.inFlight - 1);
      if (window.__studio) {
        window.__studio.loads = R.current.loads;
        window.__studio.inFlight = R.current.inFlight;
      }
      setBusy(false);
    })().catch((e) => console.error('studio load failed', e));
    return () => {
      cancelled = true;
    };
  }, [model, effLod, rendererReady, glEpoch]);

  // ---------- paint ----------
  useEffect(() => {
    if (!paintable) return;
    const p = PAINTS[paint];
    for (const m of R.current.paintMats) {
      m.color.set(p.color);
      m.metalness = p.metal;
      m.roughness = p.rough;
      m.clearcoat = p.cc;
      m.clearcoatRoughness = p.ccRough;
      m.needsUpdate = true;
    }
  }, [paint, busy, paintable]);

  // ---------- wheels ----------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { THREE, scene, car, origWheelNodes } = R.current;
      if (!THREE || !scene || !car) return;
      // remove previous clones, restore originals
      if (R.current.wheelClones) {
        scene.remove(R.current.wheelClones);
        disposeObjectDeep(R.current.wheelClones);
        R.current.wheelClones = undefined;
      }
      origWheelNodes.forEach((n) => (n.visible = true));
      if (wheels === 'original' || origWheelNodes.length === 0) {
        R.current.wheelStats = { clones: 0, triangles: 0, spread: 0 };
        return;
      }
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const loader = new GLTFLoader();
      /* Anchors come from the geometry, not from a box around it. The original wheel meshes
         group all four wheels into one mesh per material, so a single box around them is the
         whole car and its centre is the middle of the car: mirroring that centre put all four
         clones inside the body (measured on coupe: clones within 0.08 m of the centre line,
         the arches left empty and Aero and Five-spoke rendering pixel-identically). Each
         wheel is found instead by bucketing the vertices of the original wheel meshes by the
         sign of their x and z: one bucket per corner. */
      car.updateMatrixWorld(true);
      const buckets = new Map<string, import('three').Box3>();
      const vertex = new THREE.Vector3();
      for (const node of origWheelNodes) {
        node.traverse((o) => {
          const mesh = o as import('three').Mesh;
          if (!mesh.isMesh || !mesh.geometry) return;
          const pos = mesh.geometry.attributes.position as
            import('three').BufferAttribute | undefined;
          if (!pos) return;
          for (let i = 0; i < pos.count; i += 1) {
            vertex.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
            /* A vertex on the centre line belongs to no corner; it cannot be one wheel. */
            if (Math.abs(vertex.x) < 0.05 || Math.abs(vertex.z) < 0.05) continue;
            const key = `${vertex.x < 0 ? 'L' : 'R'}${vertex.z < 0 ? 'B' : 'F'}`;
            const box = buckets.get(key) ?? new THREE.Box3();
            box.expandByPoint(vertex);
            buckets.set(key, box);
          }
        });
      }
      const anchors = [...buckets.values()]
        .map((box) => ({
          centre: box.getCenter(new THREE.Vector3()),
          diameter: box.getSize(new THREE.Vector3()).y,
        }))
        .filter((a) => a.diameter > 0.05);
      if (anchors.length === 0) {
        /* No wheel geometry to hang a replacement on: keep the car's own wheels rather than
           hide them and show nothing. */
        return;
      }
      origWheelNodes.forEach((n) => (n.visible = false));
      const gltf = await loader.loadAsync(`/models/wheel-${wheels}.glb`);
      if (cancelled) {
        disposeObjectDeep(gltf.scene);
        return;
      }
      const cloneDiameter = new THREE.Box3()
        .setFromObject(gltf.scene)
        .getSize(new THREE.Vector3()).y;
      const group = new THREE.Group();
      for (const anchor of anchors) {
        const w = gltf.scene.clone(true);
        /* The wheel file is authored at its own size, centred on its origin, so one scalar
           fits it to the wheel it replaces and its centre goes where the old wheel's was. */
        w.scale.setScalar(anchor.diameter / (cloneDiameter || 0.83));
        w.position.copy(anchor.centre);
        if (anchor.centre.x < 0) w.rotation.y = Math.PI;
        w.traverse((o) => {
          const m = o as import('three').Mesh;
          if (m.isMesh) m.castShadow = true;
        });
        group.add(w);
      }
      R.current.wheelClones = group;
      scene.add(group);
      {
        let triangles = 0;
        group.traverse((o) => {
          const m = o as import('three').Mesh;
          if (!m.isMesh || !m.geometry) return;
          const index = m.geometry.index;
          triangles += (index ? index.count : m.geometry.attributes.position.count) / 3;
        });
        const centres = group.children.map((c) => c.position.clone());
        let spread = 0;
        for (let i = 0; i < centres.length; i += 1)
          for (let j = i + 1; j < centres.length; j += 1)
            spread = Math.max(spread, centres[i].distanceTo(centres[j]));
        /* Published on the viewer's read-only numbers surface so the wheel-mount test can
           assert where the wheels went instead of guessing from pixels: how many clones, how
           far apart the two furthest are, and how much geometry they carry. */
        R.current.wheelStats = {
          clones: group.children.length,
          triangles: Math.round(triangles),
          spread: +spread.toFixed(3),
        };
      }
    })().catch((e) => console.error('wheel swap failed', e));
    return () => {
      cancelled = true;
    };
  }, [wheels, busy]);

  // ---------- HDRI environment ----------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { THREE, scene } = R.current;
      if (!THREE || !scene) return;
      const { RGBELoader } = await import('three/examples/jsm/loaders/RGBELoader.js');
      const res = window.innerWidth >= 768 ? '2k' : '1k';
      const file =
        env === 'studio'
          ? `photo_studio_01_${res}.hdr`
          : `kloofendal_48d_partly_cloudy_puresky_${res}.hdr`;
      const tex = await new RGBELoader().loadAsync(`/hdri/${file}`);
      if (cancelled) {
        tex.dispose();
        return;
      }
      tex.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = tex;
      scene.background = tex;
      scene.backgroundBlurriness = 0.4;
      scene.backgroundIntensity = 0.3;
      scene.environmentIntensity = 0.9;
      R.current.envTex?.dispose();
      R.current.envTex = tex;
    })().catch((e) => console.error('hdri load failed', e));
    return () => {
      cancelled = true;
    };
  }, [env, R.current.renderer, glEpoch]);

  // ---------- measure panel data ----------
  useEffect(() => {
    if (!measureOn) return;
    const id = setInterval(() => {
      const r = R.current;
      if (r.frameTimes.length < 30) return;
      const ft = [...r.frameTimes];
      const fpsList = ft.slice(1).map((d) => 1000 / d);
      const sorted = [...fpsList].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      const worst = sorted[0];
      const oneLow = sorted[Math.max(0, Math.floor(sorted.length * 0.01))];
      setMeasure({
        userAgent: navigator.userAgent,
        gpu: R.current.gpu ?? 'not available',
        devicePixelRatio: window.devicePixelRatio,
        model,
        lod: r.effLod,
        glbBytes: r.glbBytes,
        timeToFirstFrameMs: r.tff,
        medianFps: Math.round(median * 10) / 10,
        worstFps: Math.round(worst * 10) / 10,
        onePercentLowFps: Math.round(oneLow * 10) / 10,
        qualityChosen: level,
        seconds: Math.min(20, Math.round((performance.now() - r.mountTime - r.tff) / 1000)),
      });
      if (r.measureDone) clearInterval(id);
    }, 500);
    return () => clearInterval(id);
  }, [measureOn, model, level]);

  const copy = useCallback(async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, []);

  const onCanvasKey = useCallback((e: React.KeyboardEvent) => {
    const { camera, controls } = R.current;
    if (!camera || !controls) return;
    const step = 0.12;
    const off = camera.position.clone().sub(controls.target);
    const sph = {
      r: off.length(),
      theta: Math.atan2(off.x, off.z),
      phi: Math.acos(off.y / off.length()),
    };
    if (e.key === 'ArrowLeft') sph.theta -= step;
    else if (e.key === 'ArrowRight') sph.theta += step;
    else if (e.key === 'ArrowUp') sph.phi = Math.max(0.15, sph.phi - step);
    else if (e.key === 'ArrowDown') sph.phi = Math.min(Math.PI / 2 - 0.06, sph.phi + step);
    else return;
    e.preventDefault();
    camera.position.set(
      controls.target.x + sph.r * Math.sin(sph.phi) * Math.sin(sph.theta),
      controls.target.y + sph.r * Math.cos(sph.phi),
      controls.target.z + sph.r * Math.sin(sph.theta),
    );
    controls.update();
  }, []);

  /* Standard 3: the interior preset buttons live outside the canvas, so they reach the
     camera through one window event. Same camera/controls the keyboard handler moves. */
  useEffect(() => {
    const onPreset = (e: Event) => {
      const detail = (e as CustomEvent<{ position: number[]; target: number[]; fov?: number }>)
        .detail;
      const { camera, controls } = R.current;
      if (!camera || !controls || !detail) return;
      const [x, y, z] = detail.position;
      const [tx, ty, tz] = detail.target;
      camera.position.set(x, y, z);
      controls.target.set(tx, ty, tz);
      if (typeof detail.fov === 'number') {
        camera.fov = detail.fov;
        camera.updateProjectionMatrix();
      }
      controls.update();
    };
    window.addEventListener('gap:preset', onPreset);
    return () => window.removeEventListener('gap:preset', onPreset);
  }, []);

  // Phase A: the manifest gives the model's bounding box, so the six named presets work
  // even for a model that has no camera_presets rows yet. The database rows, when they
  // exist, are rendered separately and win because a stored position beats a computed one.
  useEffect(() => {
    let alive = true;
    loadAssetManifest()
      .then((m) => {
        const v = findVehicle(m, model);
        if (!alive || !v) return;
        const lvl = effLod === 0 || effLod === 1 ? effLod : 2;
        setBounds(lodFor(v, lvl).bounds);
      })
      .catch(() => setBounds(null));
    return () => {
      alive = false;
    };
  }, [model, effLod]);

  const sel = { padding: '4px 8px', borderRadius: 6, border: '1px solid #94a3b8' } as const;
  /* The fallback presets sit on the light page beside the selects, so they take the
     same control styling as those selects rather than the dark panel's button look. */
  const presetBtn = {
    ...sel,
    background: '#fff',
    color: '#0f172a',
    font: 'inherit',
    fontSize: '0.85rem',
    cursor: 'pointer',
  } as const;
  const posterSrc = `/models/poster-${model}.webp`;

  return (
    <div>
      {!labels.storedPresets && (
        <ul className="preset-list" data-camera-presets="fallback">
          {DEFAULT_CAMERA_PRESETS.map((p) => (
            <li key={p.code}>
              <button
                type="button"
                style={{
                  ...presetBtn,
                  borderColor: presetCode === p.code ? '#e23a0b' : '#94a3b8',
                  opacity: bounds ? 1 : 0.5,
                }}
                data-preset={p.code}
                data-kind={p.kind}
                aria-pressed={presetCode === p.code}
                disabled={!bounds}
                onClick={() => {
                  setPresetCode(p.code);
                  if (!bounds) return;
                  const cam = resolveCamera(p, bounds);
                  window.dispatchEvent(
                    new CustomEvent('gap:preset', {
                      detail: { position: cam.position, target: cam.target, fov: cam.fov },
                    }),
                  );
                }}
              >
                {p.code === '360' ? '360' : (labels.presetCodes[p.code] ?? p.code)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {progress !== null && (
        <p data-load-progress={Math.round(progress * 100)}>
          {labels.loading} {Math.round(progress * 100)}%
        </p>
      )}
      {loadError && (
        <p data-load-error="1" role="alert">
          {loadError}
        </p>
      )}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 12 }}>
        <label>
          {labels.model}{' '}
          <select style={sel} value={model} onChange={(e) => setModel(e.target.value as ModelId)}>
            <option value="coupe">{labels.coupe}</option>
            <option value="suv">{labels.suv}</option>
            <option value="test_sport_001">{labels.testSport}</option>
            <option value="test_suv_001">{labels.testSuv}</option>
          </select>
        </label>
        <label>
          {labels.paint}{' '}
          <select
            style={sel}
            value={paint}
            disabled={!paintable}
            onChange={(e) => setPaint(Number(e.target.value))}
          >
            {PAINTS.map((p, i) => (
              <option key={p.key} value={i}>
                {labels.paints[p.key] ?? p.key}
              </option>
            ))}
          </select>
        </label>
        <label>
          {labels.wheels}{' '}
          <select style={sel} value={wheels} onChange={(e) => setWheels(e.target.value as Wheels)}>
            <option value="original">{labels.wheelOriginal}</option>
            <option value="aero">{labels.wheelAero}</option>
            <option value="spoke">{labels.wheelSpoke}</option>
          </select>
        </label>
        <label>
          {labels.env}{' '}
          <select style={sel} value={env} onChange={(e) => setEnv(e.target.value as Env)}>
            <option value="studio">{labels.envStudio}</option>
            <option value="outdoor">{labels.envOutdoor}</option>
          </select>
        </label>
        <label>
          {labels.quality}{' '}
          <select
            style={sel}
            value={quality}
            onChange={(e) => setQuality(e.target.value as Quality)}
          >
            <option value="auto">{labels.qAuto}</option>
            <option value="low">{labels.qLow}</option>
            <option value="medium">{labels.qMedium}</option>
            <option value="high">{labels.qHigh}</option>
          </select>
        </label>
        <label>
          {labels.lod}{' '}
          <select
            style={sel}
            value={String(lodSel)}
            onChange={(e) => setLodSel(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
          >
            <option value="auto">{labels.lodAuto}</option>
            {([0, 1, 2] as const).map((n) => (
              <option key={n} value={n}>
                {[labels.qHigh, labels.qMedium, labels.qLow][n]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!paintable && (
        <p className="note" data-no-paint="1">
          {labels.noPaint}
        </p>
      )}
      {glState === null ? (
        <>
          <div
            ref={mount}
            role="img"
            aria-label={labels.viewerLabel}
            tabIndex={0}
            onKeyDown={onCanvasKey}
            style={{ width: '100%', height: 420, borderRadius: 12, overflow: 'hidden' }}
          />
          <p style={{ margin: '6px 0 0', fontSize: 14, opacity: 0.8 }}>{labels.canvasHint}</p>
          <p aria-live="polite" dir="ltr">
            {busy ? labels.loading : stats} — {labels.active}: {level}
          </p>
        </>
      ) : (
        <div data-testid="studio-webgl-fallback">
          {/* static poster: a rendered still of the repo's own CC-BY model, no
            third-party asset; localized message explains the fallback */}
          <img
            src={posterSrc}
            alt={model === 'coupe' ? labels.coupe : labels.suv}
            style={{ width: '100%', height: 420, objectFit: 'cover', borderRadius: 12 }}
          />
          <p role="status">{glState === 'lost' ? labels.contextLost : labels.webglUnavailable}</p>
        </div>
      )}
      {measureOn && glState === null && (
        <section
          aria-label={labels.measureTitle}
          style={{ border: '1px solid #94a3b8', borderRadius: 8, padding: 12, marginTop: 12 }}
        >
          <h2 style={{ marginTop: 0 }}>{labels.measureTitle}</h2>
          {!measure || measure.seconds < 20 ? <p>{labels.measuring}</p> : null}
          {measure && (
            <>
              <pre
                dir="ltr"
                style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontSize: 12 }}
              >
                {JSON.stringify(measure, null, 2)}
              </pre>
              <button style={sel} onClick={() => copy(JSON.stringify(measure))}>
                {labels.copyJson}
              </button>{' '}
              <button
                style={sel}
                onClick={() =>
                  copy(
                    [
                      measure.userAgent,
                      measure.gpu,
                      measure.devicePixelRatio,
                      measure.model,
                      measure.lod,
                      measure.glbBytes,
                      measure.timeToFirstFrameMs,
                      measure.medianFps,
                      measure.worstFps,
                      measure.onePercentLowFps,
                      measure.qualityChosen,
                    ].join('\t'),
                  )
                }
              >
                {labels.copyRow}
              </button>{' '}
              {copied && <span>{labels.copied}</span>}
            </>
          )}
        </section>
      )}
    </div>
  );
}
