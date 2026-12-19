'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { chooseInitialLod } from '@/lib/lod-policy';
import { isWebGLAvailable } from '@/lib/webgl';
import { loadGlb } from '@/lib/glb-loader';
import {
  DEFAULT_CAMERA_PRESETS,
  refitCamera,
  resolveCamera,
  type CameraPresetCode,
} from '@/lib/camera-presets';
import {
  assetUrl,
  findVehicle,
  loadAssetManifest,
  lodFor,
  type AssetBounds,
} from '@/lib/asset-manifest';
import { creditFor, creditLine } from '@/lib/model-credit';
import {
  BODY_PAINTS,
  EXPOSURE_DEFAULT,
  clampExposure,
  interiorColourAt,
} from '@/lib/3d/studio-config';
import { RENDER_SETTINGS } from '@/lib/3d/part-catalog';

declare global {
  interface Window {
    __studio?: Record<string, number | string>;
  }
}

type Quality = 'auto' | 'low' | 'medium' | 'high';
/**
 * A model the viewer can load: the Stage 02 placeholders, the procedural test
 * vehicles, and any id in the asset manifest (the catalogue ships 101 of them).
 */
type ModelId = 'coupe' | 'suv' | 'test_sport_001' | 'test_suv_001' | (string & {});
type Wheels = 'original' | 'aero' | 'spoke';
type Env = 'studio' | 'outdoor';

// 6 paints: 4 gloss, 1 metallic, 1 matte. Applied to every material materialRole() calls paint.
/* A catalogue car is a decimated mesh: its panels are large flat facets, and a
   mirror-like clearcoat turns each facet into a hard white highlight that reads as
   unpainted bodywork. The clearcoat is kept (paint should look like paint) but
   softened, and the environment reflection is dialled back, so a facet reflects a
   gradient instead of a white block. */
const PAINT_ENV = 0.45;
/* Reflection strength follows the mesh, not the paint. A high LOD's curved panels
   carry a highlight as a gradient; the same paint on a decimated LOD turns each big
   facet into a flat white block. So the lighter the LOD, the flatter the finish:
   roughness up, environment reflection down. General rule, no per-car tuning. */
const LOD_GLOSS = [
  { rough: 1.0, env: PAINT_ENV },
  { rough: 1.15, env: 0.34 },
  { rough: 1.4, env: 0.22 },
];
// The body finishes, from lib/3d/studio-config: the configurator's swatches and the
// paint applied here are the same table, so a swatch cannot promise a colour the
// renderer does not have.
const PAINTS = BODY_PAINTS;

/* What a material IS, decided from the material itself rather than from its name.
 *
 * The name is a hint and nothing more. An exported LOD calls its panels whatever the
 * modeller typed: the Corolla's shell is "body", its door skins are "grey" and
 * "steel2", a bumper strip is "material". Matching the name for /body/ painted one
 * material and left the rest their original colour, which is what read as white
 * patches on a painted car.
 *
 *   glass   transparent, or named like glass: rendered see-through, never painted
 *   skip    lights, rubber, brakes, plates, chrome, interior trim (by name); and by
 *           property anything emissive, textured, near-black (tyres, seals) or
 *           near-white (lamp lenses)
 *   paint   everything else that is an opaque, untextured, mid-tone surface
 */
const GLASS_NAME = /glass|windscreen|windshield|window|screen|optic/i;
const LAMP_NAME = /light|lamp|emissive/i;
const NEVER_PAINT =
  /(?:^|[^a-z])(?:shadow|ground|plane|floor|tyre|tire|rubber|brake|disc|caliper|plate|badge|logo|decal|chrome|interior|seat|leather|dash|stitch|fabric|carpet)/;
const ALWAYS_PAINT = /body|paint|shell/;

export type MaterialRole = 'paint' | 'glass' | 'lamp' | 'skip';

export function materialRole(mat: import('three').Material): MaterialRole {
  const n = (mat.name || '').toLowerCase();
  const std = mat as import('three').MeshStandardMaterial;
  if (LAMP_NAME.test(n)) return 'lamp';
  if (GLASS_NAME.test(n)) return 'glass';
  if (NEVER_PAINT.test(n)) return 'skip';
  if (std.transparent || (std.opacity ?? 1) < 0.99) return 'glass';
  if (ALWAYS_PAINT.test(n)) return 'paint';
  /* A textured surface is real geometry with its detail in the map, and the paint
     colour multiplies that map. Leaving it out is what kept the white slivers along
     the door shut lines on a painted car. */
  if (std.map) return 'paint';
  const c = std.color;
  if (!c) return 'skip';
  /* Only near-black is excluded, and that is the tyre/seal case. A light surface is
     NOT a reason to skip: white bodywork is paint too, and the X5 exports a panel
     material literally named WHITE that stayed white on a red car until this bound
     went away. Lamps are already excluded by name, above. */
  const luma = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return luma >= 0.02 ? 'paint' : 'skip';
}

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
  /**
   * The viewer's own control strip: presets, the model/paint/wheels/lod selects and the
   * drag hint. On the studio replica those are the only controls, so they stay. The
   * build page drives the same state from its own panels, so it turns this off rather
   * than showing two sets of controls for one renderer (WP46).
   */
  chrome?: boolean;
  /**
   * The model the page was opened on (`?model=`), resolved by the server. The viewer
   * starts on it instead of the test coupe, so a catalogue card opens the car it
   * names rather than a generic one.
   */
  initialModel?: string;
  /**
   * Display names for the models the page can open, keyed by manifest id. The select
   * shows the car's name; without this it would print the raw id
   * (`chevrolet-silverado--new`) in a control a visitor reads.
   */
  models?: { id: string; name: string }[];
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
    /** Shown when the model itself could not be fetched or parsed. */
    loadFailed: string;
    /** Shown when the environment map failed but the car still renders. */
    envFailed: string;
    /** Shown beside the interior presets when the model has no interior geometry. */
    noInterior: string;
    webglUnavailable: string;
    contextLost: string;
    /** Localised names for the fallback camera presets, keyed by preset code. */
    presetCodes: Record<string, string>;
    /** True when the page rendered the stored camera presets, so the fallback row stays out of the way. */
    storedPresets: boolean;
    /** Accessible name of the canvas: on an Arabic page it must not be the English literal. */
    viewerLabel: string;
    /** Shown inside the stage while the model is on its way, with the progress beside it. */
    loadingStage?: string;
    /** The label in front of the detail level the viewer actually has on screen. */
    detail?: string;
    /** The control that asks for the same model again after a failed load. */
    retry?: string;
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

export default function StudioViewer({ labels, chrome = true, initialModel, models }: Props) {
  const mount = useRef<HTMLDivElement>(null);
  /* ?model=<manifest id> opens the studio on a catalogue car: the catalogue grid links
     straight here, and an id the manifest does not know falls back to the test coupe.
     A page that resolved the id on the server passes it as `initialModel`, so the car is
     on screen from the first render instead of after the query string is read. */
  const [model, setModel] = useState<ModelId>(() => {
    if (initialModel) return initialModel;
    if (typeof window === 'undefined') return 'coupe';
    return new URLSearchParams(window.location.search).get('model') || 'coupe';
  });
  /* The name a visitor reads. A catalogue id is an identifier, not a car name. */
  const modelName = models?.find((m) => m.id === model)?.name ?? null;
  const [loadedLod, setLoadedLod] = useState<number | null>(null);
  /* Bumped by the retry control: the load effect depends on it, so asking again is the
     same code path as a first attempt rather than a second loader beside it. */
  const [reloadKey, setReloadKey] = useState(0);
  /* The credit for the model on screen, from the licence register (order 068 §6): a model
     whose licence asks for attribution shows it beside the model, and a model with no
     register record shows nothing rather than an invented credit. */
  const credit = creditFor(model);
  const [lodSel, setLodSel] = useState<'auto' | number>('auto');
  const [paint, setPaint] = useState(0);
  const [wheels, setWheels] = useState<Wheels>('original');
  const [env, setEnv] = useState<Env>('studio');
  const [quality, setQuality] = useState<Quality>('auto');
  const [autoLevel, setAutoLevel] = useState<'high' | 'medium' | 'low'>('high');
  const [stats, setStats] = useState('');
  const [busy, setBusy] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bounds, setBounds] = useState<AssetBounds | null>(null);
  const boundsRef = useRef<AssetBounds | null>(null);
  const fittedRef = useRef(false);
  /* The aspect the current fit was computed for. The canvas is sized by the
     renderer, so the first fit can land before the stage's final CSS size exists
     (a phone stage whose height comes from aspect-ratio), and a fit computed for
     the wrong aspect leaves the car small. The render loop refits when it drifts. */
  const fitAspectRef = useRef(0);
  const fitRef = useRef<() => void>(() => {});
  const presetRef = useRef<CameraPresetCode>('360');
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
  // The environment map is optional for rendering and mandatory for looking right:
  // without it the body renders almost black (measured), so its failure is shown.
  const [envError, setEnvError] = useState(false);
  // Whether the model in the manifest has interior geometry at all. The interior
  // camera presets are only offered when it does, because a camera that moves into
  // a shell with nothing inside is a control that pretends to be a feature.
  const [hasInterior, setHasInterior] = useState(false);
  /* WP46: the two controls the configurator adds to the renderer itself. Exposure is
     tone-mapping exposure (the lighting panel's slider); the interior colour tints the
     interior material the model ships with. Both are plain values the renderer reads,
     so they cannot drift from what is on screen. */
  const [exposure, setExposure] = useState(EXPOSURE_DEFAULT);
  const [interiorColour, setInteriorColour] = useState<string | null>(null);
  const hydrated = useRef(false);
  /* The stats line ("coupe Low: 5,450 tris, load 933 ms, 1 fps") is developer telemetry:
     it names LOD levels, triangle counts and frame rates to a visitor. Behind ?debug=1
     (or NEXT_PUBLIC_STUDIO_DEBUG=1) it stays available for the measurement work. */
  const [debug, setDebug] = useState(false);
  const wroteOnce = useRef(false);

  const R = useRef<{
    THREE?: Three;
    renderer?: import('three').WebGLRenderer;
    scene?: import('three').Scene;
    camera?: import('three').PerspectiveCamera;
    controls?: import('three/examples/jsm/controls/OrbitControls.js').OrbitControls;
    sun?: import('three').DirectionalLight;
    car?: import('three').Group;
    /* The box the camera fits: measured from the loaded meshes, not the manifest. */
    fitBounds?: AssetBounds;
    paintMats: import('three').MeshPhysicalMaterial[];
    /** Materials whose mesh or material name says interior: the interior tint recolours these. */
    interiorMats: import('three').Material[];
    origWheelNodes: import('three').Object3D[];
    wheelClones?: import('three').Object3D;
    envTex?: import('three').Texture;
    tris: number;
    loadMs: number;
    model?: string;
    glbBytes: number;
    effLod: number;
    /* The LOD the geometry on screen was built from. It trails effLod while a
       switch is loading, and it is what the triangle count belongs to. */
    loadedLod: number;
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
    interiorMats: [],
    origWheelNodes: [],
    tris: 0,
    loadMs: 0,
    glbBytes: 0,
    effLod: 0,
    loadedLod: 0,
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
    setDebug(q.get('debug') === '1' || process.env.NEXT_PUBLIC_STUDIO_DEBUG === '1');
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
      R.current.THREE = THREE;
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
            loadedLod: R.current.loadedLod,
            loadMs: R.current.loadMs,
            ttfMs: R.current.tff,
            triangles: Math.round(R.current.tris),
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
            `${R.current.model ?? model} ${['High', 'Medium', 'Low'][R.current.loadedLod]}: ${Math.round(R.current.tris).toLocaleString()} tris, load ${R.current.loadMs} ms, ${fps} fps`,
          );
        }
        /* One fit as soon as both the canvas and the model's bounds exist: the
           bounds can arrive before the renderer is built, so a single effect on
           the bounds alone would run too early and never again. */
        if (R.current.camera && boundsRef.current) {
          const a = stageAspectRef.current();
          const drift =
            Math.abs(a - fitAspectRef.current) > 0.015 * Math.max(a, fitAspectRef.current);
          if (!fittedRef.current || drift) {
            fittedRef.current = true;
            fitAspectRef.current = a;
            fitRef.current();
          }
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

  // The configuration lives in the query string, so a design survives a reload, a Back
  // and a link sent to someone else. replaceState, so it adds no history entries.
  useEffect(() => {
    if (!hydrated.current) return;
    if (!wroteOnce.current) {
      wroteOnce.current = true;
      return;
    }
    const q = new URLSearchParams(window.location.search);
    q.set('v', model);
    q.set('p', String(paint));
    q.set('w', wheels);
    q.set('e', env);
    q.set('q', quality);
    q.set('l', String(lodSel));
    window.history.replaceState(null, '', `${window.location.pathname}?${q.toString()}`);
  }, [model, paint, wheels, env, quality, lodSel]);

  // Read that configuration once, after the device policy has picked its defaults and
  // before anything writes the URL back.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const v = q.get('v');
    if (v === 'coupe' || v === 'suv' || v === 'test_sport_001' || v === 'test_suv_001') setModel(v);
    const p = Number(q.get('p'));
    if (Number.isInteger(p) && p >= 0 && p < PAINTS.length) setPaint(p);
    const w = q.get('w');
    if (w === 'original' || w === 'aero' || w === 'spoke') setWheels(w);
    const e = q.get('e');
    if (e === 'studio' || e === 'outdoor') setEnv(e);
    const qq = q.get('q');
    if (qq === 'auto' || qq === 'low' || qq === 'medium' || qq === 'high') setQuality(qq);
    const l = q.get('l');
    if (l === 'auto' || l === '0' || l === '1' || l === '2')
      setLodSel(l === 'auto' ? 'auto' : Number(l));
    hydrated.current = true;
  }, []);

  // ---------- quality application ----------
  useEffect(() => {
    const { renderer, sun } = R.current;
    if (!renderer || !sun) return;
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(
      level === 'high' ? Math.min(dpr, 2) : level === 'medium' ? Math.min(dpr, 1.5) : 1,
    );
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
      /* Nothing is on screen while a new file loads: the detail line must not keep
         naming the level of the model that was just removed. */
      setLoadedLod(null);
      // Publish the in-flight state immediately: the stats tick only runs once a second, so
      // a reader could otherwise sample while a load is still in flight and see the previous
      // model's geometries beside the new one. This changes only what the viewer reports.
      R.current.inFlight += 1;
      if (window.__studio) window.__studio.inFlight = R.current.inFlight;
      const t0 = performance.now();
      const LOD_NAMES = ['high', 'medium', 'low'] as const;
      /* The manifest is the authority on where a file lives: a catalogue hosted on a
         dataset repo carries a baseUrl and the LOD loads from there, while a model the
         app ships itself resolves to /models. An entry that carries an absolute `url`
         wins over both (order 073 merge). */
      const manifest = await loadAssetManifest().catch(() => null);
      const vehicle = manifest ? findVehicle(manifest, model) : undefined;
      const lodEntry = vehicle
        ? lodFor(vehicle, (effLod === 0 || effLod === 1 ? effLod : 2) as 0 | 1 | 2)
        : undefined;
      const url = lodEntry
        ? assetUrl(lodEntry, manifest ?? undefined)
        : `/models/${model}.${LOD_NAMES[effLod]}.glb`;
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
      /* A source file whose own axes are not glTF's Y-up arrives on its side or on its
         back. The correction is data in the manifest, applied here before anything is
         measured, so the fit, the shadows and the wheels all use the upright box. The
         imported file is never edited. */
      const fix = vehicle?.rotationFix;
      if (fix) {
        gltf.scene.rotation.set(
          THREE.MathUtils.degToRad(fix.x ?? 0),
          THREE.MathUtils.degToRad(fix.y ?? 0),
          THREE.MathUtils.degToRad(fix.z ?? 0),
        );
        gltf.scene.updateMatrixWorld(true);
      }
      car.add(gltf.scene);
      const box = new THREE.Box3().setFromObject(gltf.scene, true);
      const size = box.getSize(new THREE.Vector3());
      const s = 4.6 / Math.max(size.x, size.z);
      car.scale.setScalar(s);
      const b2 = new THREE.Box3().setFromObject(car, true);
      const c = b2.getCenter(new THREE.Vector3());
      car.position.set(-c.x, -b2.min.y, -c.z);
      let tris = 0;
      const paintMats: import('three').MeshPhysicalMaterial[] = [];
      const interiorMats: import('three').Material[] = [];
      const wheelNodes: import('three').Object3D[] = [];
      car.traverse((o) => {
        const m = o as import('three').Mesh;
        if (!m.isMesh) return;
        tris +=
          (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
        m.castShadow = true;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        const meshName = (m.name || '').toLowerCase();
        for (const mat of mats) {
          const n = (mat.name || '').toLowerCase();
          /* The interior tint targets the interior material by name: the coupe ships
             Interior_Azura_Black_0, the test vehicles a material called interior. */
          if (/interior/.test(n) || /interior/.test(meshName)) interiorMats.push(mat);
          if (/shadow/.test(n)) {
            m.visible = false; // baked shadow quad replaced by real shadows
            continue;
          }
          const role = materialRole(mat);
          /* These exports bake the lighting into emissive: the Corolla's shell carries
             emissive #949494 over a #707070 base, which is why unpainted panels glow
             pale grey and read as white. A lamp keeps its emissive; everything else
             has it cleared, so the render shows the paint colour and not the bake. */
          if (role !== 'lamp') {
            const std = mat as import('three').MeshStandardMaterial;
            if (std.emissive && std.emissive.getHex() !== 0x000000) {
              std.emissive.setHex(0x000000);
              std.needsUpdate = true;
            }
          }
          if (role === 'glass') {
            /* Opaque glass is what makes an exported car look broken: the windows
               read as white panels. One rule for every model, no per-car tuning. */
            const g = mat as import('three').MeshStandardMaterial;
            g.transparent = true;
            g.opacity = 0.34;
            g.depthWrite = false;
            g.roughness = 0.06;
            g.metalness = 0;
            g.needsUpdate = true;
            continue;
          }
          if (role !== 'paint') continue;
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
            if (Array.isArray(m.material)) m.material[mats.indexOf(mat)] = phys;
            else m.material = phys;
            mat.dispose(); // replaced standard material no longer needed
          }
          paintMats.push(phys);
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
      /* The count above belongs to the file that actually loaded, which is not always
         the level the viewer asked for: a LOD held back as unavailable falls back to a
         better one, and the stats line has to name the one on screen. */
      R.current.loadedLod = lodEntry ? lodEntry.level : effLod;
      setLoadedLod(R.current.loadedLod);
      R.current.paintMats = paintMats;
      R.current.origWheelNodes = wheelNodes;
      R.current.interiorMats = interiorMats;
      R.current.car = car;
      /* The declared box in the manifest and the model on screen are not the same
         size: the viewer normalises every model to the same longest side. Meshes only,
         so a ground plane, a light or an empty cannot stretch the box the camera
         frames. This box is what the fit measures from now on. */
      const meshBox = new THREE.Box3();
      car.updateMatrixWorld(true);
      /* The box the camera frames is the car, not everything in the file. A mesh
         counts when the visitor can see it, when its name is not the ground, the
         shadow or the body shell, and when it has height to be part of a car at all
         (measured: the shadow plane is 2.64 x 0 x 4.6 against a 1.37 x 0.84 x 3.3
         body, and Box3 counts hidden children). */
      const shown = (o: import('three').Object3D) => {
        let n: import('three').Object3D | null = o;
        while (n && n !== car) {
          if (!n.visible) return false;
          n = n.parent;
        }
        return true;
      };
      const debug = new URLSearchParams(window.location.search).has('debug');
      const rows: { n: string; s: number[]; v: boolean; in: boolean }[] = [];
      car.traverse((o) => {
        const m = o as import('three').Mesh;
        if (!m.isMesh || !m.geometry) return;
        const bb = new THREE.Box3().setFromObject(m, true);
        const size = bb.getSize(new THREE.Vector3());
        const kept =
          shown(m) && size.y >= 0.2 && !/shadow|ground|plane|floor|body_shell/i.test(m.name);
        if (debug)
          rows.push({
            n: m.name || '(noname)',
            s: [size.x, size.y, size.z].map((v) => Number(v.toFixed(2))),
            v: shown(m),
            in: kept,
          });
        if (kept) meshBox.union(bb);
      });
      if (debug) console.log('FITBOX', JSON.stringify(rows));
      if (!meshBox.isEmpty()) {
        const mn = meshBox.min;
        const mx = meshBox.max;
        R.current.fitBounds = {
          min: [mn.x, mn.y, mn.z],
          max: [mx.x, mx.y, mx.z],
          size: [mx.x - mn.x, mx.y - mn.y, mx.z - mn.z],
        };
      }
      fitRef.current();
      scene.add(car);
      if (debug) {
        const roles = new Map<string, string>();
        car.traverse((o) => {
          const mm = o as import('three').Mesh;
          if (!mm.isMesh) return;
          const arr = Array.isArray(mm.material) ? mm.material : [mm.material];
          for (const x of arr) {
            const nm = x.name || '(unnamed)';
            if (!roles.has(nm)) roles.set(nm, materialRole(x));
          }
        });
        console.log('MATROLES', JSON.stringify([...roles.entries()]));
        console.log('PAINTMATS', JSON.stringify(paintMats.map((x) => x.name)));
        (window as unknown as { __studioDebug?: unknown }).__studioDebug = {
          THREE,
          car,
          scene,
          camera: R.current.camera,
          renderer: R.current.renderer,
          paintMats: R.current.paintMats,
        };
      }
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
  }, [model, effLod, rendererReady, glEpoch, reloadKey]);

  // ---------- paint ----------
  useEffect(() => {
    const p = PAINTS[paint];
    const gloss = LOD_GLOSS[R.current.effLod ?? 0] ?? LOD_GLOSS[0];
    for (const m of R.current.paintMats) {
      m.color.set(p.color);
      m.metalness = p.metal;
      m.roughness = Math.min(1, p.rough * gloss.rough);
      m.clearcoat = p.cc;
      m.clearcoatRoughness = p.ccRough;
      m.envMapIntensity = gloss.env;
      m.needsUpdate = true;
    }
  }, [paint, busy]);

  // ---------- interior colour (WP46) ----------
  /* The model ships one interior material. Tinting it is a real change to the render, and
     it is the only interior customisation the project can show: there is no seat or trim
     geometry to swap, which is why "seats and trim" is a blocked feature.

     The effect also runs on every load, so it only touches a material whose colour is
     actually different from the one asked for. `needsUpdate` makes three recompile the
     shader, and writing it unconditionally cost two recompiles per model switch — most of
     the time the 20-switch leak test spends, which timed out in CI at 180 s. */
  useEffect(() => {
    const colour = interiorColourAt(interiorColour);
    const wantedKey = colour?.key ?? null;
    for (const m of R.current.interiorMats) {
      const mat = m as import('three').MeshStandardMaterial;
      if (!mat.color) continue;
      const ud = mat.userData as { studioBaseColor?: string; studioTint?: string | null };
      const current = `#${mat.color.getHexString()}`.toLowerCase();
      if (!ud.studioBaseColor) {
        ud.studioBaseColor = current;
        ud.studioTint = null;
      }
      const wanted = (colour ? colour.color : ud.studioBaseColor).toLowerCase();
      if (current === wanted) {
        ud.studioTint = wantedKey;
        continue;
      }
      mat.color.set(wanted);
      mat.needsUpdate = true;
      ud.studioTint = wantedKey;
    }
  }, [interiorColour, busy]);

  // ---------- exposure (WP46) ----------
  useEffect(() => {
    const { renderer } = R.current;
    if (!renderer) return;
    renderer.toneMappingExposure = clampExposure(exposure);
  }, [exposure, rendererReady, glEpoch]);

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
      if (wheels === 'original' || origWheelNodes.length === 0) return;
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const loader = new GLTFLoader();
      // anchors from the original wheel meshes (world space, after normalisation)
      car.updateMatrixWorld(true);
      const box = new THREE.Box3();
      origWheelNodes.forEach((n) => box.expandByObject(n));
      const c = box.getCenter(new THREE.Vector3());
      const diameter = box.getSize(new THREE.Vector3()).y;
      const scale = diameter / 2 / 0.415;
      origWheelNodes.forEach((n) => (n.visible = false));
      const gltf = await loader.loadAsync(`/models/wheel-${wheels}.glb`);
      if (cancelled) {
        disposeObjectDeep(gltf.scene);
        return;
      }
      const group = new THREE.Group();
      // mirror the single anchor across x=0 and z=0 to get all four corners
      for (const sx of [1, -1])
        for (const sz of [1, -1]) {
          const w = gltf.scene.clone(true);
          w.scale.setScalar(scale);
          w.position.set(c.x * sx, c.y, c.z * sz);
          if (sx < 0) w.rotation.y = Math.PI;
          w.traverse((o) => {
            const m = o as import('three').Mesh;
            if (m.isMesh) m.castShadow = true;
          });
          group.add(w);
        }
      R.current.wheelClones = group;
      scene.add(group);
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
      /* 1k on every screen: the environment map is blurred reflections behind a
         tone-mapped body, and the 2k file is 6.4 MB against 1.6 MB for a difference
         that was not visible at 1440 px (measured: same frame, see the phase E report). */
      const res = '1k';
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
      setEnvError(false);
    })().catch((e) => {
      setEnvError(true);
      console.error('hdri load failed', e);
    });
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
      const [tx, ty, tz] = detail.target;
      const fov = typeof detail.fov === 'number' ? detail.fov : camera.fov;
      const b = boundsRef.current;
      /* A stored row fixes the angle; the distance is refitted to this stage so the
         car fills it instead of sitting small in the middle. */
      const fitted = b
        ? refitCamera(
            { position: detail.position as [number, number, number], target: [tx, ty, tz], fov },
            b,
            stageAspect(),
          )
        : { position: detail.position as [number, number, number], target: [tx, ty, tz], fov };
      camera.fov = fitted.fov;
      camera.updateProjectionMatrix();
      camera.position.set(fitted.position[0], fitted.position[1], fitted.position[2]);
      controls.target.set(tx, ty, tz);
      controls.update();
    };
    window.addEventListener('gap:preset', onPreset);
    return () => window.removeEventListener('gap:preset', onPreset);
  }, []);

  /* ---------- the configurator's control surface (WP46) ----------
     The studio's build page is a separate client tree, so it drives this renderer the
     same way the preset buttons do: one window event per intent. Nothing here replaces
     the viewer's own controls; it opens a second door onto the same state. */
  const applyPresetCode = useCallback(
    (code: CameraPresetCode) => {
      const preset = DEFAULT_CAMERA_PRESETS.find((p) => p.code === code);
      if (!preset) return;
      /* An interior camera in a model with no interior geometry is the control that
         pretends to be a feature, so the code is ignored rather than applied. */
      if (preset.kind === 'interior' && !hasInterior) return;
      setPresetCode(code);
      presetRef.current = code;
      const b = boundsRef.current;
      if (!b) return;
      const cam = resolveCamera(preset, b);
      window.dispatchEvent(
        new CustomEvent('gap:preset', {
          detail: { position: cam.position, target: cam.target, fov: cam.fov },
        }),
      );
    },
    [hasInterior],
  );

  useEffect(() => {
    type DesignDetail = {
      model?: ModelId;
      paint?: number;
      wheels?: Wheels;
      env?: Env;
      exposure?: number;
      interiorColour?: string | null;
      camera?: CameraPresetCode;
    };
    const onSetDesign = (e: Event) => {
      const d = (e as CustomEvent<DesignDetail>).detail;
      if (!d) return;
      if (d.model) setModel(d.model);
      if (
        typeof d.paint === 'number' &&
        Number.isInteger(d.paint) &&
        d.paint >= 0 &&
        d.paint < PAINTS.length
      ) {
        setPaint(d.paint);
      }
      if (d.wheels) setWheels(d.wheels);
      if (d.env) setEnv(d.env);
      if (typeof d.exposure === 'number') setExposure(clampExposure(d.exposure));
      if (d.interiorColour !== undefined) setInteriorColour(d.interiorColour);
      if (d.camera) applyPresetCode(d.camera);
    };
    /* The render export. One frame at the render settings' pixel ratio, read back
       straight after the draw: the canvas has no preserveDrawingBuffer, so the pixels
       are only there inside the same task as the render. */
    const onSnapshot = () => {
      const { renderer, scene, camera } = R.current;
      if (!renderer || !scene || !camera) {
        window.dispatchEvent(
          new CustomEvent('gap:snapshot:result', { detail: { dataUrl: '', error: 'no-renderer' } }),
        );
        return;
      }
      const previous = renderer.getPixelRatio();
      let dataUrl = '';
      let error = '';
      try {
        renderer.setPixelRatio(RENDER_SETTINGS.pixelRatio);
        renderer.render(scene, camera);
        dataUrl = renderer.domElement.toDataURL('image/png');
      } catch (e) {
        error = e instanceof Error ? e.message : 'render-failed';
      } finally {
        renderer.setPixelRatio(previous);
        renderer.render(scene, camera);
      }
      window.dispatchEvent(
        new CustomEvent('gap:snapshot:result', {
          detail: {
            dataUrl,
            error,
            width: renderer.domElement.width,
            height: renderer.domElement.height,
          },
        }),
      );
    };
    window.addEventListener('gap:set-design', onSetDesign);
    window.addEventListener('gap:snapshot', onSnapshot);
    return () => {
      window.removeEventListener('gap:set-design', onSetDesign);
      window.removeEventListener('gap:snapshot', onSnapshot);
    };
  }, [applyPresetCode]);

  /* Outward: a panel reads the design the renderer is actually showing, so a change
     made with the viewer's own swatches appears in the build panel too. */
  useEffect(() => {
    if (!hydrated.current) return;
    window.dispatchEvent(
      new CustomEvent('gap:design-changed', {
        detail: { model, paint, wheels, env, exposure, interiorColour },
      }),
    );
  }, [model, paint, wheels, env, exposure, interiorColour]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('gap:capabilities', {
        detail: { model, hasInterior, ready: Boolean(bounds) && !loadError },
      }),
    );
  }, [model, hasInterior, bounds, loadError]);

  /* The stage's own aspect ratio, read from the live canvas. */
  const stageAspect = useCallback(() => {
    const el = R.current.renderer?.domElement;
    if (!el || !el.clientHeight) return 16 / 9;
    return el.clientWidth / el.clientHeight;
  }, []);
  /* The render loop runs inside an effect that closes over refs, not over this
     callback, so the loop reads the aspect through a ref. */
  const stageAspectRef = useRef(stageAspect);

  /* Frame the model so it fills a constant share of the stage, whatever the model's
     size and whatever the stage's shape. Runs when the model's bounds arrive and on
     every resize; a stored camera row still wins over this when the visitor picks it. */
  const fitCamera = useCallback(
    (code: CameraPresetCode = presetRef.current) => {
      const { camera, controls } = R.current;
      const b = R.current.fitBounds ?? boundsRef.current;
      if (!camera || !controls || !b) return false;
      const preset =
        DEFAULT_CAMERA_PRESETS.find((p) => p.code === code) ?? DEFAULT_CAMERA_PRESETS[0];
      const aspect = stageAspect();
      const cam = refitCamera(resolveCamera(preset, b, undefined, aspect), b, aspect);
      /* A car is bottom heavy in frame: the sills and the near wheel project below the
         box centre while the roof leaves air above it, so aiming at the centre cut the
         bumper at the bottom edge. Camera and aim drop together into the body. */
      const drop = b.size[1] * 0.12;
      camera.position.set(cam.position[0], cam.position[1] - drop, cam.position[2]);
      controls.target.set(cam.target[0], cam.target[1] - drop, cam.target[2]);
      camera.fov = cam.fov;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      controls.update();
      return true;
    },
    [stageAspect],
  );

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
        const lod = lodFor(v, lvl);
        setBounds(lod.bounds);
        boundsRef.current = lod.bounds;
        setHasInterior(lod.nodes.some((n) => n.role === 'interior'));
      })
      .catch(() => setBounds(null));
    return () => {
      alive = false;
    };
  }, [model, effLod]);

  /* The stage changes size when the window does (and the stage is the whole width
     of a phone), so the renderer is resized with it and the camera refits. Without
     this the canvas kept the size it was born with. */
  useEffect(() => {
    const el = mount.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const { renderer } = R.current;
      if (!renderer) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      const cam = R.current.camera;
      if (cam) {
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
      }
      fitCamera();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitCamera]);

  /* Fit whenever the bounds change (a different model, a different LOD). */
  useEffect(() => {
    if (!bounds) return;
    boundsRef.current = bounds;
    /* The canvas may not exist yet when the bounds arrive, so the flag records
       whether the fit actually happened; the render loop retries until it does. */
    fittedRef.current = fitCamera();
  }, [bounds, fitCamera]);

  useEffect(() => {
    fitRef.current = () => fitCamera();
    stageAspectRef.current = stageAspect;
  }, [fitCamera, stageAspect]);

  const sel = {
    padding: '4px 8px',
    borderRadius: 'var(--gap-radius-sm)',
    border: '1px solid var(--gap-line-strong)',
  } as const;
  /* The fallback presets sit on the light page beside the selects, so they take the
     same control styling as those selects rather than the dark panel's button look. */
  const presetBtn = {
    ...sel,
    background: 'var(--gap-surface)',
    color: 'var(--gap-fg)',
    font: 'inherit',
    fontSize: '0.85rem',
    cursor: 'pointer',
  } as const;
  const posterSrc = `/models/poster-${model}.webp`;

  return (
    <div className="studio-viewer">
      {chrome && !labels.storedPresets && (
        <ul className="preset-list" data-camera-presets="fallback">
          {DEFAULT_CAMERA_PRESETS.map((p) => {
            /* Interior views exist only for a model that has interior geometry, and no
               preset does anything once the model itself failed to load. */
            const unavailable =
              !bounds || Boolean(loadError) || (p.kind === 'interior' && !hasInterior);
            return (
              <li key={p.code}>
                <button
                  type="button"
                  style={{
                    ...presetBtn,
                    /* Identity tokens, not literals: the selected preset used to be
                       painted with the previous red. */
                    borderColor:
                      presetCode === p.code ? 'var(--gap-accent-text)' : 'var(--gap-line-strong)',
                    opacity: unavailable ? 0.5 : 1,
                  }}
                  data-preset={p.code}
                  data-kind={p.kind}
                  aria-pressed={presetCode === p.code}
                  disabled={unavailable}
                  aria-describedby={
                    p.kind === 'interior' && !hasInterior ? 'studio-no-interior' : undefined
                  }
                  onClick={() => {
                    setPresetCode(p.code);
                    presetRef.current = p.code;
                    if (unavailable) return;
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
            );
          })}
        </ul>
      )}
      {!labels.storedPresets && !hasInterior && (
        <p id="studio-no-interior" className="note" data-no-interior="1">
          {labels.noInterior}
        </p>
      )}
      {progress !== null && (
        <p data-load-progress={Math.round(progress * 100)}>
          {labels.loading} {Math.round(progress * 100)}%
        </p>
      )}
      {loadError && (
        <p data-load-error="1" role="alert">
          {labels.loadFailed}{' '}
          <span className="note" dir="ltr" style={{ fontSize: 13 }}>
            ({loadError})
          </span>
        </p>
      )}
      {chrome && (
        <aside className="studio-panel" aria-label={labels.paint}>
          <div className="studio-fields">
            <label>
              {labels.model}{' '}
              <select
                style={sel}
                value={model}
                onChange={(e) => setModel(e.target.value as ModelId)}
              >
                {/* A catalogue id from ?model= is not one of the four built-in entries, so it
                    gets its own option and the select shows the car that is actually loaded.
                    It prints the car's name: a manifest id is an identifier, and
                    `chevrolet-silverado--new` in a control is not a name a visitor reads. */}
                {!['coupe', 'suv', 'test_sport_001', 'test_suv_001'].includes(model) ? (
                  <option value={model}>{modelName ?? model}</option>
                ) : null}
                <option value="coupe">{labels.coupe}</option>
                <option value="suv">{labels.suv}</option>
                <option value="test_sport_001">{labels.testSport}</option>
                <option value="test_suv_001">{labels.testSuv}</option>
              </select>
            </label>
            <label>
              {labels.paint}{' '}
              <select style={sel} value={paint} onChange={(e) => setPaint(Number(e.target.value))}>
                {PAINTS.map((p, i) => (
                  <option key={p.key} value={i}>
                    {labels.paints[p.key] ?? p.key}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {labels.wheels}{' '}
              <select
                style={sel}
                value={wheels}
                onChange={(e) => setWheels(e.target.value as Wheels)}
              >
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
                onChange={(e) =>
                  setLodSel(e.target.value === 'auto' ? 'auto' : Number(e.target.value))
                }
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
        </aside>
      )}
      {glState === null ? (
        <>
          <div
            className="studio-stage-wrap"
            data-stage-status={loadError ? 'error' : busy ? 'loading' : 'ready'}
          >
            <div
              className="studio-stage"
              ref={mount}
              role="img"
              aria-label={labels.viewerLabel}
              tabIndex={0}
              onKeyDown={onCanvasKey}
            />
            {/* The canvas is appended into the stage above; this sits over it, so the
                box says what is happening instead of showing nothing: which model is
                loading and how far it has got, or why it failed and how to ask again. */}
            {(busy || loadError) && (
              <div
                className="studio-stage-status"
                role={loadError ? 'alert' : 'status'}
                aria-live={loadError ? 'assertive' : 'polite'}
              >
                {loadError ? (
                  <>
                    <p className="studio-stage-status-title">{labels.loadFailed}</p>
                    <p className="studio-stage-status-reason" dir="ltr">
                      {loadError}
                    </p>
                    {labels.retry ? (
                      <button
                        type="button"
                        className="studio-stage-retry"
                        onClick={() => setReloadKey((k) => k + 1)}
                      >
                        {labels.retry}
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    <p className="studio-stage-status-title">
                      {labels.loadingStage ?? labels.loading}
                      {progress !== null ? ` ${Math.round(progress * 100)}%` : ''}
                    </p>
                    {modelName ? (
                      <p className="studio-stage-status-reason" dir="ltr">
                        {modelName}
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            )}
          </div>
          {chrome && labels.detail ? (
            /* The select says what was asked for; this says what loaded. A LOD held back
               as unavailable falls back to another level, and "Detail: High" over a
               medium file is the kind of claim this line exists to stop. */
            <p
              className="studio-detail"
              data-detail-level={loadedLod === null ? 'loading' : loadedLod}
              style={{ margin: '6px 0 0', fontSize: 14, opacity: 0.8 }}
            >
              {labels.detail}:{' '}
              {loadedLod === null
                ? (labels.loadingStage ?? labels.loading)
                : [labels.qHigh, labels.qMedium, labels.qLow][loadedLod]}
            </p>
          ) : null}
          {chrome && (
            <p style={{ margin: '6px 0 0', fontSize: 14, opacity: 0.8 }}>{labels.canvasHint}</p>
          )}
          {envError && (
            <p role="status" data-env-error="1">
              {labels.envFailed}
            </p>
          )}
          {/* A failed load has no stats to report; the old "0 tris" line read as a claim. */}
          {!loadError && busy && (
            <p aria-live="polite" dir="ltr">
              {labels.loading}
            </p>
          )}
          {!loadError && !busy && debug && (
            <p aria-live="polite" dir="ltr" data-debug-stats="1">
              {stats} — {labels.active}: {level}
            </p>
          )}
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
      {credit && (
        <p className="studio-model-credit" data-model-credit={credit.id} dir="ltr">
          {creditLine(credit)} ·{' '}
          {credit.licenceUrl ? (
            <a href={credit.licenceUrl} rel="license noopener noreferrer" target="_blank">
              {credit.licence}
            </a>
          ) : (
            credit.licence
          )}
        </p>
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
