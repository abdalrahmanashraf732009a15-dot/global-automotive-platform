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
import { isSnapshotDataUrlWithinCap, snapshotPixelRatio } from '@/lib/3d/studio-limits';
import { materialGroup, type MaterialGroup, type StageParams } from '@/lib/3d/studio-stage';

declare global {
  interface Window {
    __studio?: Record<string, number | string>;
  }
}

type Quality = 'auto' | 'low' | 'medium' | 'high';
/** A model the viewer can load: the two Stage 02 placeholders and the two procedural test vehicles. */
type ModelId = 'coupe' | 'suv' | 'mazda-3-hatchback' | 'test_sport_001' | 'test_suv_001';
type Wheels = 'original' | 'aero' | 'spoke';
type Env = 'studio' | 'outdoor';

// The body finishes, from lib/3d/studio-config: the configurator's swatches and the
// paint applied here are the same table, so a swatch cannot promise a colour the
// renderer does not have.
const PAINTS = BODY_PAINTS;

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

/**
 * Applies the design stage's paint + material-group tints to a set of
 * materials. Used both by the stage effect (displayed car) and by the
 * load effect (replacement car, before the atomic swap), so a swapped-in
 * car never flashes its shipped colours.
 */
function applyStageMaterials(
  paintMats: import('three').MeshPhysicalMaterial[],
  groupMats: Partial<Record<MaterialGroup, import('three').Material[]>>,
  st: StageParams,
) {
  for (const m of paintMats) {
    m.color.set(st.paintColor);
    m.metalness = st.finish.metal;
    m.roughness = st.finish.rough;
    m.clearcoat = st.finish.clearcoat;
    m.clearcoatRoughness = st.finish.clearcoatRough;
    m.needsUpdate = true;
  }
  const tint = (
    group: MaterialGroup,
    color: string,
    opts: { rough?: number; opacity?: number; emissive?: number } = {},
  ) => {
    for (const mat of groupMats[group] ?? []) {
      const m = mat as import('three').MeshStandardMaterial;
      if (opts.emissive !== undefined) {
        if (m.emissive) {
          m.emissive.set(color);
          m.emissiveIntensity = opts.emissive;
        }
      } else if (m.color) {
        m.color.set(color);
      }
      if (opts.rough !== undefined && 'roughness' in m) m.roughness = opts.rough;
      if (opts.opacity !== undefined) {
        m.transparent = opts.opacity < 0.99;
        m.opacity = opts.opacity;
      }
      m.needsUpdate = true;
    }
  };
  tint('rim', st.rimColor, { rough: st.rimRough });
  tint('tyre', st.tyreColor, { rough: st.tyreRough });
  tint('glass', '#10161f', { opacity: st.glassOpacity, rough: 0.08 });
  tint('lights', st.lightsColor, { emissive: st.lightsIntensity });
  tint('interior', st.interiorColor, { rough: 0.8 });
  tint('grille', st.grilleColor, { rough: st.grilleRough });
  tint('splitter', st.splitterColor, { rough: st.splitterRough });
  tint('bumper', st.bumperColor, { rough: st.bumperRough });
  tint('exhaust', st.exhaustColor, { rough: st.exhaustRough });
}

type Props = {
  /**
   * The viewer's own control strip: presets, the model/paint/wheels/lod selects and the
   * drag hint. On the studio replica those are the only controls, so they stay. The
   * build page drives the same state from its own panels, so it turns this off rather
   * than showing two sets of controls for one renderer (WP46).
   */
  chrome?: boolean;
  /** Body chosen in the studio chooser; the viewer must open on it. */
  initialModel?: 'coupe' | 'suv' | 'mazda-3-hatchback';
  /**
   * Controlled requested model: changing it loads the new car into this
   * same viewer (no remount), and the car already on screen stays until
   * the new one has loaded completely. The approved studio passes this
   * instead of keying the viewer by model, which used to throw the old
   * car away before the new one was even fetched.
   */
  model?: 'coupe' | 'suv' | 'mazda-3-hatchback';
  /**
   * Requested vs displayed model, for the owner's title/credit/stats/
   * download name: those must name the car actually on screen, never a
   * requested car that is still loading or failed to load.
   */
  onModelStateChange?: (state: {
    requestedModel: ModelId;
    displayedModel: ModelId | null;
    loading: boolean;
    loadError: boolean;
  }) => void;
  /**
   * Approved-design stage parameters: when present the design panel drives
   * the real model (paint/finish/glass/lights/wheels/environment/lighting)
   * and the canvas is transparent so the page's generated backdrop shows
   * through. Null/absent keeps the viewer's own controls in charge.
   */
  stage?: StageParams | null;
  /** Real model facts for the info panel: triangles and GLB bytes as loaded. */
  onModelStats?: (stats: { triangles: number; bytes: number }) => void;
  /** True while WebGL is unavailable/lost, so panels can disable dead controls. */
  onGlStateChange?: (unavailable: boolean) => void;
  /**
   * A replacement-wheel GLB failed to load: the previous wheels stay on the
   * car and the design owner reverts its selection to this design.
   */
  onWheelDesignFailed?: (previous: Wheels) => void;
  labels: {
    model: string;
    lod: string;
    coupe: string;
    suv: string;
    mazda3: string;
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
    /** Retry button beside the load-failure message. */
    retry: string;
    /** Shown when a replacement-wheel GLB failed; previous wheels remain. */
    wheelLoadFailed: string;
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

export default function StudioViewer({
  labels,
  chrome = true,
  initialModel,
  model: modelProp,
  stage = null,
  onModelStats,
  onGlStateChange,
  onWheelDesignFailed,
  onModelStateChange,
}: Props) {
  const stageRef = useRef<StageParams | null>(stage);
  stageRef.current = stage;
  const statsRef = useRef(onModelStats);
  statsRef.current = onModelStats;
  const glStateChangeRef = useRef(onGlStateChange);
  glStateChangeRef.current = onGlStateChange;
  const wheelFailedRef = useRef(onWheelDesignFailed);
  wheelFailedRef.current = onWheelDesignFailed;
  const modelStateRef = useRef(onModelStateChange);
  modelStateRef.current = onModelStateChange;
  const mount = useRef<HTMLDivElement>(null);
  /* Requested vs displayed, kept apart on purpose: `model` is what was
     asked for (select, chooser, share link); `displayed` is the car
     actually in the scene, swapped atomically only after the new GLB
     has loaded, parsed and been measured. A failed switch therefore
     leaves the previous car, its credit, its stats and its bounds
     exactly as they were, beside the retry message. */
  const [model, setModel] = useState<ModelId>(modelProp ?? initialModel ?? 'coupe');
  const [displayed, setDisplayed] = useState<{ model: ModelId; lod: number } | null>(null);
  const displayedRef = useRef<{ model: ModelId; lod: number } | null>(null);
  /* The credit for the model on screen, from the licence register (order 068 §6): a model
     whose licence asks for attribution shows it beside the model, and a model with no
     register record shows nothing rather than an invented credit. It names
     the displayed model only — crediting a car that failed to load while
     another is on screen would be a false attribution. */
  const credit = displayed ? creditFor(displayed.model) : null;
  const [lodSel, setLodSel] = useState<'auto' | number>('auto');
  const [paint, setPaint] = useState(0);
  const [wheels, setWheels] = useState<Wheels>('original');
  const [env, setEnv] = useState<Env>('studio');
  const [quality, setQuality] = useState<Quality>('auto');
  const [autoLevel, setAutoLevel] = useState<'high' | 'medium' | 'low'>('high');
  const [stats, setStats] = useState('');
  const [busy, setBusy] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadRetry, setLoadRetry] = useState(0);
  const busyRef = useRef(true);
  busyRef.current = busy;
  const loadErrorRef = useRef(false);
  loadErrorRef.current = loadError;
  const [wheelError, setWheelError] = useState(false);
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
  const paintRef = useRef(paint);
  paintRef.current = paint;
  const interiorColourRef = useRef(interiorColour);
  interiorColourRef.current = interiorColour;
  const hydrated = useRef(false);
  /* The stats line ("coupe Low: 5,450 tris, load 933 ms, 1 fps") is developer telemetry:
     it names LOD levels, triangle counts and frame rates to a visitor. Behind ?debug=1
     (or NEXT_PUBLIC_STUDIO_DEBUG=1) it stays available for the measurement work. */
  const [debug, setDebug] = useState(false);
  const debugRef = useRef(false);
  /* The last wheel design that actually loaded, per model: a failed swap
     reverts to it instead of leaving the car wheel-less. */
  const lastGoodWheels = useRef<{ model: ModelId; design: Wheels }>({
    model: initialModel ?? 'coupe',
    design: 'original',
  });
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
    /** Stage material groups (glass/tyre/rim/lights/trim…) for the design panel. */
    groupMats: Partial<Record<MaterialGroup, import('three').Material[]>>;
    origWheelNodes: import('three').Object3D[];
    hiddenByWheelSwap?: import('three').Object3D[];
    wheelClones?: import('three').Object3D;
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
    interiorMats: [],
    groupMats: {},
    origWheelNodes: [],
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
    debugRef.current = q.get('debug') === '1' || process.env.NEXT_PUBLIC_STUDIO_DEBUG === '1';
    setDebug(debugRef.current);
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
        /* alpha so the design stage can show the page backdrop through the
           canvas; with a scene background set (viewer mode) it stays opaque. */
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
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
      scene.background = stageRef.current ? null : new THREE.Color('#1A1D24');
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
      if (stageRef.current) {
        /* Night-hall rim light: two blue edge lights from behind the car
           so the silhouette separates from the dark backdrop the way the
           approved studio shot does. Design stage only; the plain viewer
           keeps its neutral light. */
        for (const x of [-5, 5]) {
          const rim = new THREE.DirectionalLight('#3d8bff', 2.6);
          rim.position.set(x, 2.2, -4.5);
          scene.add(rim);
        }
        const under = new THREE.PointLight('#2f7bff', 12, 9, 1.8);
        under.position.set(0, 0.25, 2.6);
        scene.add(under);
        /* Neon floor ring around the turntable disc. */
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(3.28, 3.42, 96),
          new THREE.MeshBasicMaterial({
            color: '#4da3ff',
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.012;
        scene.add(ring);
      }
      // ground: dark disc + a shadow-catcher plane just above it
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(stageRef.current ? 3.4 : 7, 48),
        new THREE.MeshStandardMaterial({
          color: stageRef.current ? '#0d1730' : '#0A0C10',
          roughness: stageRef.current ? 0.35 : 0.9,
          metalness: stageRef.current ? 0.4 : 0,
          transparent: Boolean(stageRef.current),
          opacity: stageRef.current ? 0.58 : 1,
        }),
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
            model: R.current.model ?? displayedRef.current?.model ?? model,
            lod: R.current.effLod,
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
          /* The stats line is debug-only telemetry: updating its state every
             second re-rendered the whole viewer for a line nobody sees. */
          if (debugRef.current) {
            setStats(
              `${R.current.model ?? displayedRef.current?.model ?? model} ${['High', 'Medium', 'Low'][R.current.effLod]}: ${Math.round(R.current.tris).toLocaleString()} tris, load ${R.current.loadMs} ms, ${fps} fps`,
            );
          }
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
      /* No material/bounds references survive the renderer: a restored
         context must not tint disposed materials or frame the new
         scene from the dead model's bounds while it reloads. */
      R.current.paintMats = [];
      R.current.interiorMats = [];
      R.current.groupMats = {};
      R.current.origWheelNodes = [];
      R.current.hiddenByWheelSwap = [];
      R.current.fitBounds = undefined;
      controls?.dispose();
      rnd?.dispose();
      rnd?.forceContextLoss();
      rnd?.domElement.remove();
      R.current.renderer = undefined;
      R.current.scene = undefined;
      R.current.controls = undefined;
    };
  }, [glEpoch]);

  useEffect(() => {
    glStateChangeRef.current?.(glState !== null);
  }, [glState]);

  /* Controlled requested model (approved studio car switch): follow the
     prop into the same viewer instead of remounting it. */
  useEffect(() => {
    if (modelProp && modelProp !== model) setModel(modelProp);
  }, [modelProp]);

  useEffect(() => {
    modelStateRef.current?.({
      requestedModel: model,
      displayedModel: displayed?.model ?? null,
      loading: busy,
      loadError,
    });
  }, [model, displayed, busy, loadError]);

  /* R.current.model is the displayed model, written only by the atomic
     swap in the load effect: the stats tick and window.__studio must
     never name a requested car that is not on screen yet. */

  // The configuration lives in the query string, so a design survives a reload, a Back
  // and a link sent to someone else. replaceState, so it adds no history entries.
  useEffect(() => {
    if (stageRef.current) return; // design share links own the URL there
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
    if (stageRef.current) {
      /* The design owner passed the model and design as props (share link
         ?car=&d=): stale viewer params (v/p/w) must not override them. */
      hydrated.current = true;
      return;
    }
    const q = new URLSearchParams(window.location.search);
    const v = q.get('v');
    if (
      !modelProp &&
      (v === 'coupe' || v === 'suv' || v === 'test_sport_001' || v === 'test_suv_001')
    )
      setModel(v);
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
  }, [level, quality, glEpoch, rendererReady]);

  // ---------- model load (requested model or effective LOD change) ----------
  /* The previous car stays on screen until the requested one has fully
     loaded, parsed, had its materials classified and its fit bounds
     measured — all in locals. Only then does one synchronous swap
     replace car/materials/bounds/stats/displayed together and dispose
     the old car. A failure at any point before the swap (download,
     parse, bounds, materials) leaves the displayed car untouched and
     shows the retry message beside it; nothing at the start of this
     effect removes or disposes what is on screen. */
  useEffect(() => {
    let cancelled = false;
    /* Cancelling actually stops the download now, not only its
       application: switching models quickly used to stack whole GLB
       downloads competing with the one on screen. Thirty seconds is the
       ceiling for a hung request, after which the retry state shows
       instead of «loading» forever. */
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    const requested = model;
    let counted = false;
    let pendingCar: import('three').Group | null = null;
    let pendingLoaded: { dispose: () => void } | null = null;
    let swapped = false;
    (async () => {
      /* Loading state first, even before the renderer exists (context
         restore): download/snapshot stay closed until the swap. */
      setBusy(true);
      setLoadError(false);
      setProgress(null);
      const { THREE, scene } = R.current;
      if (!THREE || !scene) return;
      /* Publish the in-flight state immediately: the stats tick only runs
         once a second, so a reader could otherwise sample while a load is
         still in flight. This changes only what the viewer reports; the
         displayed car's stats/tris/bytes stay until the swap. */
      R.current.inFlight += 1;
      counted = true;
      if (window.__studio) window.__studio.inFlight = R.current.inFlight;
      const t0 = performance.now();
      const LOD_NAMES = ['high', 'medium', 'low'] as const;
      /* The manifest owns where a model lives: an absolute url, or a file under its
         baseUrl, or - when the manifest does not describe this model - the local
         convention the committed models use. No host is assumed here. */
      /* The Mazda ships one file (high): without the manifest the
         conventional medium/low path is a 404 for a model that exists,
         so its local fallback is the high file at every level, and the
         level recorded is the one actually loaded. */
      let url = `/models/${requested}.${requested === 'mazda-3-hatchback' ? 'high' : LOD_NAMES[effLod]}.glb`;
      let actualLod = requested === 'mazda-3-hatchback' ? 0 : effLod;
      try {
        const manifest = await loadAssetManifest();
        const vehicle = findVehicle(manifest, requested);
        const level = effLod === 1 || effLod === 2 ? effLod : 0;
        const entry = vehicle ? lodFor(vehicle, level) : undefined;
        if (entry) {
          url = assetUrl(entry, manifest);
          actualLod = entry.level;
        }
      } catch {
        /* no manifest, or it does not describe this model: keep the local path */
      }
      if (cancelled) return;
      setProgress(0);
      const loaded = await loadGlb(url, {
        signal: controller.signal,
        onProgress: (p) => {
          if (!cancelled) setProgress(p.ratio);
        },
      });
      pendingLoaded = loaded;
      if (cancelled) return;
      setProgress(null);
      /* Build the replacement entirely in locals: normalise, classify
         materials, measure the fit box. The displayed car, its
         materials and its bounds are not touched here. */
      const car = new THREE.Group();
      pendingCar = car;
      car.add(loaded.scene);
      const box = new THREE.Box3().setFromObject(loaded.scene);
      const size = box.getSize(new THREE.Vector3());
      const s = 4.6 / Math.max(size.x, size.z);
      car.scale.setScalar(s);
      const b2 = new THREE.Box3().setFromObject(car);
      const c = b2.getCenter(new THREE.Vector3());
      car.position.set(-c.x, -b2.min.y, -c.z);
      let tris = 0;
      const paintMats: import('three').MeshPhysicalMaterial[] = [];
      const interiorMats: import('three').Material[] = [];
      const groupMats: Partial<Record<MaterialGroup, import('three').Material[]>> = {};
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
          /* Stage groups: recorded per model in studio-stage (the Mazda's
             generic Material.xxx names included). A material shared by
             several meshes is tinted once, through every mesh it paints. */
          const group = materialGroup(requested, mat.name || '');
          if (group && group !== 'paint') {
            const list = (groupMats[group] ??= []);
            if (!list.includes(mat)) list.push(mat);
          }
          /* The interior tint targets the interior material by name: the coupe ships
             Interior_Azura_Black_0, the test vehicles a material called interior. */
          if (/interior/.test(n) || /interior/.test(meshName) || group === 'interior')
            interiorMats.push(mat);
          if (/shadow/.test(n)) {
            m.visible = false; // baked shadow quad replaced by real shadows
          } else if (group === 'paint' || (/body/.test(n) && !/glass|optics/.test(n))) {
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
        /* The Mazda names nothing: its four tyre meshes are the wheel
           anchors (rim/hub meshes at the same corners hide with them via
           the corner test in the wheel-swap effect). */
        const isTyreMesh = mats.some((x) => materialGroup(requested, x.name || '') === 'tyre');
        if ((namedLikeWheel && !/body|glass|optics/.test(matNames)) || isTyreMesh) {
          wheelNodes.push(m);
        }
      });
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
        const bb = new THREE.Box3().setFromObject(m);
        const meshSize = bb.getSize(new THREE.Vector3());
        const kept =
          shown(m) && meshSize.y >= 0.2 && !/shadow|ground|plane|floor|body_shell/i.test(m.name);
        if (debug)
          rows.push({
            n: m.name || '(noname)',
            s: [meshSize.x, meshSize.y, meshSize.z].map((v) => Number(v.toFixed(2))),
            v: shown(m),
            in: kept,
          });
        if (kept) meshBox.union(bb);
      });
      if (debug) console.log('FITBOX', JSON.stringify(rows));
      /* An empty measured box resets fitBounds at the swap instead of
         leaving the previous car's bounds framing the new one. */
      let fitBounds: AssetBounds | undefined;
      if (!meshBox.isEmpty()) {
        const mn = meshBox.min;
        const mx = meshBox.max;
        fitBounds = {
          min: [mn.x, mn.y, mn.z],
          max: [mx.x, mx.y, mx.z],
          size: [mx.x - mn.x, mx.y - mn.y, mx.z - mn.z],
        };
      }
      /* Paint/design the replacement before it is shown, so the swap
         never flashes the GLB's shipped colours. The effects re-apply
         on busy flipping false with the latest values. */
      const st = stageRef.current;
      if (st) {
        applyStageMaterials(paintMats, groupMats, st);
      } else {
        const p = PAINTS[paintRef.current];
        for (const m of paintMats) {
          m.color.set(p.color);
          m.metalness = p.metal;
          m.roughness = p.rough;
          m.clearcoat = p.cc;
          m.clearcoatRoughness = p.ccRough;
          m.needsUpdate = true;
        }
        const colour = interiorColourAt(interiorColourRef.current);
        if (colour) {
          for (const m of interiorMats) {
            const mat = m as import('three').MeshStandardMaterial;
            if (!mat.color) continue;
            /* Record the shipped colour before tinting, or the interior
               effect would capture the tint as the base and clearing
               the tint later would keep it. */
            const ud = mat.userData as { studioBaseColor?: string; studioTint?: string | null };
            if (!ud.studioBaseColor)
              ud.studioBaseColor = `#${mat.color.getHexString()}`.toLowerCase();
            ud.studioTint = colour.key;
            mat.color.set(colour.color);
          }
        }
      }
      if (cancelled) return;
      /* ---- atomic swap: everything that names or draws the displayed
         car changes together, in one synchronous step ---- */
      const oldCar = R.current.car;
      const oldWheelClones = R.current.wheelClones;
      R.current.car = car;
      R.current.paintMats = paintMats;
      R.current.interiorMats = interiorMats;
      R.current.groupMats = groupMats;
      R.current.origWheelNodes = wheelNodes;
      R.current.hiddenByWheelSwap = [];
      R.current.wheelClones = undefined;
      R.current.fitBounds = fitBounds;
      R.current.tris = tris;
      R.current.glbBytes = loaded.bytes;
      R.current.effLod = actualLod;
      R.current.loadMs = Math.round(performance.now() - t0);
      R.current.model = requested;
      scene.add(car);
      if (oldWheelClones) {
        scene.remove(oldWheelClones);
        disposeObjectDeep(oldWheelClones);
      }
      if (oldCar && oldCar !== car) {
        scene.remove(oldCar);
        disposeObjectDeep(oldCar);
      }
      swapped = true;
      pendingCar = null;
      pendingLoaded = null;
      const nextDisplayed = { model: requested, lod: actualLod };
      displayedRef.current = nextDisplayed;
      setDisplayed(nextDisplayed);
      /* The new car's wheel anchors are originals again: a wheel design
         that was good on the previous car is not yet good on this one. */
      lastGoodWheels.current = { model: requested, design: 'original' };
      fittedRef.current = false;
      fitAspectRef.current = stageAspectRef.current();
      fitRef.current();
      R.current.loads += 1;
      if (window.__studio) window.__studio.loads = R.current.loads;
      setLoadError(false);
      setBusy(false);
      statsRef.current?.({ triangles: Math.round(tris), bytes: loaded.bytes });
    })()
      .catch((e) => {
        if (cancelled) return;
        console.error('studio load failed', e);
        /* A failure before the swap — download, parse, bounds or
           materials — keeps the previous car on screen with its stats
           and credit; only the retry state is new. The half-built
           replacement is freed, never shown. */
        if (!swapped) {
          if (pendingCar) disposeObjectDeep(pendingCar);
          else pendingLoaded?.dispose();
          setProgress(null);
          setLoadError(true);
          setBusy(false);
        }
      })
      .finally(() => {
        clearTimeout(timer);
        if (counted) {
          R.current.inFlight = Math.max(0, R.current.inFlight - 1);
          if (window.__studio) window.__studio.inFlight = R.current.inFlight;
        }
        /* A superseded load that never swapped frees what it parsed. */
        if (cancelled && !swapped) {
          if (pendingCar) disposeObjectDeep(pendingCar);
          else pendingLoaded?.dispose();
        }
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [model, effLod, rendererReady, glEpoch, loadRetry]);

  // ---------- paint ----------
  useEffect(() => {
    if (stageRef.current) return; // the design stage owns paint there
    const p = PAINTS[paint];
    for (const m of R.current.paintMats) {
      m.color.set(p.color);
      m.metalness = p.metal;
      m.roughness = p.rough;
      m.clearcoat = p.cc;
      m.clearcoatRoughness = p.ccRough;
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
    if (stageRef.current) return; // the design stage owns the interior tint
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
    if (stageRef.current) return; // the design stage owns exposure
    const { renderer } = R.current;
    if (!renderer) return;
    renderer.toneMappingExposure = clampExposure(exposure);
  }, [exposure, rendererReady, glEpoch]);

  // ---------- design stage (approved studio) ----------
  /* Applies the panel's design to the real model: paint colour + finish,
     glass opacity, lamp emissive, interior/trim tints, rim/tyre shades,
     exposure, key light and reflection intensity. Runs on every design
     change and again after a model load (busy flips false). */
  useEffect(() => {
    const st = stage;
    if (!st) return;
    const { renderer, scene, sun, paintMats, groupMats } = R.current;
    applyStageMaterials(paintMats, groupMats, st);
    if (renderer) renderer.toneMappingExposure = st.lighting.exposure;
    if (sun) {
      sun.intensity = st.lighting.sunIntensity * st.env.sun;
      sun.color.set(st.lighting.sunColor);
    }
    if (scene) {
      scene.background = null;
      scene.environmentIntensity = st.env.envIntensity;
    }
    /* Replacement-wheel clones carry their own rim material. */
    R.current.wheelClones?.traverse((o) => {
      const m = o as import('three').Mesh;
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (/rim/i.test(mat.name)) {
          const std = mat as import('three').MeshStandardMaterial;
          std.color.set(st.rimColor);
          std.roughness = st.rimRough;
          std.needsUpdate = true;
        }
        if (/tire|tyre/i.test(mat.name)) {
          const std = mat as import('three').MeshStandardMaterial;
          std.color.set(st.tyreColor);
          std.roughness = st.tyreRough;
          std.needsUpdate = true;
        }
      }
    });
  }, [stage, busy, rendererReady]);

  // ---------- wheels ----------
  const wheelDesign = stage ? stage.wheelDesign : wheels;
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    (async () => {
      const { THREE, scene, car, origWheelNodes } = R.current;
      if (!THREE || !scene || !car || !displayed) return;
      const restoreOriginals = () => {
        for (const n of R.current.hiddenByWheelSwap ?? []) n.visible = true;
        R.current.hiddenByWheelSwap = [];
        origWheelNodes.forEach((n) => (n.visible = true));
      };
      const removeClones = () => {
        if (R.current.wheelClones) {
          scene.remove(R.current.wheelClones);
          disposeObjectDeep(R.current.wheelClones);
          R.current.wheelClones = undefined;
        }
      };
      if (wheelDesign === 'original') {
        removeClones();
        restoreOriginals();
        lastGoodWheels.current = { model: displayed?.model ?? model, design: 'original' };
        setWheelError(false);
        return;
      }
      /* Load the replacement BEFORE touching what is on the car: hiding the
         originals first meant a failed GLB left a wheel-less car with the
         new design still selected and no message. */
      let gltf: { scene: import('three').Group };
      let anchors: { center: import('three').Vector3; diameter: number }[];
      let diameter: number;
      try {
        if (origWheelNodes.length === 0) throw new Error('no wheel anchors');
        car.updateMatrixWorld(true);
        anchors = origWheelNodes.map((n) => {
          const box = new THREE.Box3().setFromObject(n);
          return {
            center: box.getCenter(new THREE.Vector3()),
            diameter: box.getSize(new THREE.Vector3()).y,
          };
        });
        diameter = Math.max(...anchors.map((a) => a.diameter));
        if (!diameter) throw new Error('no wheel anchors');
        /* Through loadGlb so the swap can be cancelled and timed out:
           a hung wheel file used to leave the new design selected over
           the old wheels with no message at all. */
        const loadedWheel = await loadGlb(`/models/wheel-${wheelDesign}.glb`, {
          signal: controller.signal,
        });
        gltf = { scene: loadedWheel.scene as import('three').Group };
      } catch (e) {
        if (cancelled) return;
        console.error('wheel swap failed', e);
        /* Previous wheels (originals or clones) are still on the car; say so
           and revert the selection to the design actually shown. */
        setWheelError(true);
        const previous =
          lastGoodWheels.current.model === displayed?.model
            ? lastGoodWheels.current.design
            : 'original';
        if (previous !== wheelDesign) {
          if (stageRef.current) wheelFailedRef.current?.(previous);
          else setWheels(previous);
        }
        return;
      }
      if (cancelled) {
        disposeObjectDeep(gltf.scene);
        return;
      }
      const scale = diameter / 0.83; // wheel GLBs are 0.83 units across
      /* The wheel GLB's axle is +x; a car whose length runs along x (the
         Mazda) needs the axle turned to z. */
      const carSize = new THREE.Box3().setFromObject(car).getSize(new THREE.Vector3());
      const axleAlongZ = carSize.x > carSize.z;
      const group = new THREE.Group();
      for (const a of anchors) {
        const w = gltf.scene.clone(true);
        w.scale.setScalar(scale);
        w.position.copy(a.center);
        if (axleAlongZ) w.rotation.y = Math.PI / 2;
        w.traverse((o) => {
          const m = o as import('three').Mesh;
          if (m.isMesh) m.castShadow = true;
        });
        group.add(w);
      }
      /* Clones share geometry/materials with gltf.scene, so it is not
         disposed here; disposing the clones frees them. */
      /* Swap only now that the replacement exists: hide the original corner
         hardware (tyre, rim, hub, disc) so it does not poke through. */
      restoreOriginals();
      const hidden: import('three').Object3D[] = [];
      car.traverse((o) => {
        const m = o as import('three').Mesh;
        if (!m.isMesh || !m.visible) return;
        const box = new THREE.Box3().setFromObject(m);
        const c = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const atCorner = anchors.some(
          (a) => Math.hypot(c.x - a.center.x, c.z - a.center.z) < diameter * 0.42,
        );
        if (atCorner && size.y < diameter * 1.15 && c.y < diameter * 1.05) {
          m.visible = false;
          hidden.push(m);
        }
      });
      R.current.hiddenByWheelSwap = hidden;
      removeClones();
      R.current.wheelClones = group;
      scene.add(group);
      lastGoodWheels.current = { model: displayed?.model ?? model, design: wheelDesign };
      setWheelError(false);
      /* Re-apply rim/tyre colours to the fresh clones. */
      if (stageRef.current) {
        const st = stageRef.current;
        group.traverse((o) => {
          const m = o as import('three').Mesh;
          if (!m.isMesh) return;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            const std = mat as import('three').MeshStandardMaterial;
            /* Colour AND roughness: fresh clones otherwise kept the
               GLB's sheen under the design's colour until the next
               stage change happened to re-apply it. */
            if (/rim/i.test(mat.name)) {
              std.color.set(st.rimColor);
              std.roughness = st.rimRough;
              std.needsUpdate = true;
            }
            if (/tire|tyre/i.test(mat.name)) {
              std.color.set(st.tyreColor);
              std.roughness = st.tyreRough;
              std.needsUpdate = true;
            }
          }
        });
      }
    })()
      .catch((e) => console.error('wheel swap failed', e))
      .finally(() => clearTimeout(timer));
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [wheelDesign, busy, displayed]);

  // ---------- HDRI environment ----------
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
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
      /* Fetched with a signal so a hung HDRI times out into the error
         state (previous environment kept) instead of leaving the body
         near-black with no message. */
      const hdriRes = await fetch(`/hdri/${file}`, { signal: controller.signal });
      if (!hdriRes.ok) throw new Error(`hdri ${file}: HTTP ${hdriRes.status}`);
      const parsed = new RGBELoader().parse(await hdriRes.arrayBuffer());
      const tex = new THREE.DataTexture(
        parsed.data as unknown as Uint16Array<ArrayBuffer>,
        parsed.width,
        parsed.height,
        THREE.RGBAFormat,
        parsed.type,
      );
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      if (cancelled) {
        tex.dispose();
        return;
      }
      tex.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = tex;
      if (stageRef.current) {
        /* Design stage: the HDRI is reflections only; the visible backdrop
           is the page's generated night-city scene behind the canvas. */
        scene.background = null;
        scene.environmentIntensity = stageRef.current.env.envIntensity;
      } else {
        scene.background = tex;
        scene.backgroundBlurriness = 0.4;
        scene.backgroundIntensity = 0.3;
        scene.environmentIntensity = 0.9;
      }
      R.current.envTex?.dispose();
      R.current.envTex = tex;
      setEnvError(false);
    })()
      .catch((e) => {
        if (cancelled) return;
        setEnvError(true);
        console.error('hdri load failed', e);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [env, rendererReady, glEpoch]);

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
        model: displayedRef.current?.model ?? model,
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
    const r = off.length();
    if (!r) return;
    const sph = {
      r,
      theta: Math.atan2(off.x, off.z),
      /* Clamp: floating point can push y/r a hair past 1 near the
         poles, and acos of that is NaN — the camera would vanish. */
      phi: Math.acos(Math.min(1, Math.max(-1, off.y / r))),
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
      controls.target.z + sph.r * Math.sin(sph.phi) * Math.cos(sph.theta),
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

  const viewerReadyOnce = useRef(false);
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
      /* Fit from the measured mesh box (fitCamera), not the manifest box:
         the manifest bounds are the file's raw units, and resolving a
         preset from them put the camera inside the normalised Mazda. */
      fitRef.current();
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
      const { renderer, scene, camera, car } = R.current;
      /* No loaded model (still loading, load failed, or context lost) means
         an empty stage: refuse instead of succeeding with a blank capture. */
      /* While a switch is loading or has failed, the picture would
         name/show a car the design no longer claims: refuse instead
         of exporting the previous car under the new design. */
      if (
        !renderer ||
        !scene ||
        !camera ||
        !car ||
        busyRef.current ||
        loadErrorRef.current ||
        renderer.getContext().isContextLost()
      ) {
        window.dispatchEvent(
          new CustomEvent('gap:snapshot:result', {
            detail: {
              dataUrl: '',
              error: busyRef.current
                ? 'model-loading'
                : loadErrorRef.current
                  ? 'model-load-failed'
                  : car
                    ? 'no-renderer'
                    : 'no-model',
            },
          }),
        );
        return;
      }
      const previous = renderer.getPixelRatio();
      let dataUrl = '';
      let error = '';
      let width = 0;
      let height = 0;
      try {
        /* Capped ratio (studio-limits): a large stage scales down to the
           snapshot edge/pixel ceiling instead of exporting an unbounded
           PNG; a normal stage keeps the render ratio unchanged. */
        const cssWidth = renderer.domElement.clientWidth || renderer.domElement.width / previous;
        const cssHeight = renderer.domElement.clientHeight || renderer.domElement.height / previous;
        renderer.setPixelRatio(snapshotPixelRatio(cssWidth, cssHeight, RENDER_SETTINGS.pixelRatio));
        renderer.render(scene, camera);
        width = renderer.domElement.width;
        height = renderer.domElement.height;
        dataUrl = renderer.domElement.toDataURL('image/png');
        if (!isSnapshotDataUrlWithinCap(dataUrl)) {
          /* Inside the dimension cap but past the encoded-size cap:
             refused, so no consumer downloads or stores it. */
          dataUrl = '';
          error = 'snapshot-too-large';
        }
      } catch (e) {
        error = e instanceof Error ? e.message : 'render-failed';
      } finally {
        renderer.setPixelRatio(previous);
        renderer.render(scene, camera);
      }
      window.dispatchEvent(
        new CustomEvent('gap:snapshot:result', {
          detail: { dataUrl, error, width, height },
        }),
      );
    };
    window.addEventListener('gap:set-design', onSetDesign);
    window.addEventListener('gap:snapshot', onSnapshot);
    if (!viewerReadyOnce.current) {
      viewerReadyOnce.current = true;
      /* The panel may have read a design link before this chunk mounted; tell
         it the listener exists so it can push that design now. Once only:
         re-announcing would undo a compare view showing the factory car. */
      window.dispatchEvent(new CustomEvent('gap:viewer-ready'));
    }
    return () => {
      window.removeEventListener('gap:set-design', onSetDesign);
      window.removeEventListener('gap:snapshot', onSnapshot);
    };
  }, [applyPresetCode]);

  /* Outward: a panel reads the design the renderer is actually showing, so a change
     made with the viewer's own swatches appears in the build panel too. */
  const outwardOnce = useRef(false);
  useEffect(() => {
    if (!hydrated.current) return;
    if (!outwardOnce.current) {
      /* Mount defaults are not a visitor change: reporting them overwrote a
         design the panel had just read from a share link. */
      outwardOnce.current = true;
      return;
    }
    window.dispatchEvent(
      new CustomEvent('gap:design-changed', {
        detail: { model, paint, wheels, env, exposure, interiorColour },
      }),
    );
  }, [model, paint, wheels, env, exposure, interiorColour]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('gap:capabilities', {
        detail: {
          model: displayed?.model ?? model,
          hasInterior,
          ready: Boolean(bounds) && Boolean(displayed),
        },
      }),
    );
  }, [model, displayed, hasInterior, bounds]);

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
      const found =
        DEFAULT_CAMERA_PRESETS.find((p) => p.code === code) ?? DEFAULT_CAMERA_PRESETS[0];
      /* Preset azimuths assume the car's length runs along z. A model whose
         length runs along x (the Mazda) needs every azimuth turned a
         quarter, or "side" lands on the rear bumper at close range. */
      const preset =
        b.size[0] > b.size[2] ? { ...found, azimuthDeg: found.azimuthDeg - 90 } : found;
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
  /* Bounds/interior describe the displayed car: they switch only when
     the displayed model does (the atomic swap), never at request time,
     so a loading or failed switch keeps framing and gating the car
     that is actually on screen. */
  useEffect(() => {
    let alive = true;
    /* Previous model's bounds must not frame or gate the new displayed
       car while its manifest entry loads. */
    setBounds(null);
    boundsRef.current = null;
    setHasInterior(false);
    if (!displayed) return;
    loadAssetManifest()
      .then((m) => {
        const v = findVehicle(m, displayed.model);
        if (!alive || !v) return;
        const lvl = displayed.lod === 0 || displayed.lod === 1 ? displayed.lod : 2;
        const lod = lodFor(v, lvl);
        setBounds(lod.bounds);
        boundsRef.current = lod.bounds;
        setHasInterior(lod.nodes.some((n) => n.role === 'interior'));
      })
      .catch(() => {
        /* Manifest unreachable: presets stay disabled rather than
           framing from another model's bounds; the measured fitBounds
           still frames the displayed car. */
        if (alive) setBounds(null);
      });
    return () => {
      alive = false;
    };
  }, [displayed]);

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
  /* Only the coupe and SUV have a poster still. Showing the coupe's image
     under the Mazda's (or a test model's) name was a wrong-car fallback. */
  /* Poster/label name the displayed car; before the first load lands
     they name the requested one (there is no previous car to keep). */
  const shownModel = displayed?.model ?? model;
  const posterSrc =
    shownModel === 'coupe' || shownModel === 'suv' ? `/models/poster-${shownModel}.webp` : null;
  const modelLabel =
    shownModel === 'mazda-3-hatchback'
      ? labels.mazda3
      : shownModel === 'coupe'
        ? labels.coupe
        : shownModel === 'suv'
          ? labels.suv
          : shownModel === 'test_sport_001'
            ? labels.testSport
            : labels.testSuv;
  const glUnavailable = glState !== null;

  return (
    <div className="studio-viewer">
      {chrome && !labels.storedPresets && (
        <ul className="preset-list" data-camera-presets="fallback">
          {DEFAULT_CAMERA_PRESETS.map((p) => {
            /* Interior views exist only for a model that has interior geometry, and no
               preset does anything once the model itself failed to load. */
            /* A failed switch leaves the displayed car fully usable:
               presets only die when nothing is displayed at all. */
            const unavailable =
              glUnavailable ||
              !bounds ||
              (!displayed && loadError) ||
              (p.kind === 'interior' && !hasInterior);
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
      {chrome && !labels.storedPresets && !hasInterior && (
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
          <button type="button" style={presetBtn} onClick={() => setLoadRetry((x) => x + 1)}>
            {labels.retry}
          </button>
        </p>
      )}
      {wheelError && (
        <p data-wheel-error="1" role="alert">
          {labels.wheelLoadFailed}
        </p>
      )}
      {chrome && (
        <aside className="studio-panel" aria-label={labels.paint}>
          <div className="studio-fields">
            <label>
              {labels.model}{' '}
              <select
                style={sel}
                disabled={glUnavailable}
                value={model}
                onChange={(e) => setModel(e.target.value as ModelId)}
              >
                <option value="coupe">{labels.coupe}</option>
                <option value="suv">{labels.suv}</option>
                <option value="mazda-3-hatchback">{labels.mazda3}</option>
                <option value="test_sport_001">{labels.testSport}</option>
                <option value="test_suv_001">{labels.testSuv}</option>
              </select>
            </label>
            <label>
              {labels.paint}{' '}
              <select
                style={sel}
                disabled={glUnavailable || Boolean(stage)}
                value={paint}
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
              <select
                style={sel}
                disabled={glUnavailable || Boolean(stage)}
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
              <select
                style={sel}
                disabled={glUnavailable}
                value={env}
                onChange={(e) => setEnv(e.target.value as Env)}
              >
                <option value="studio">{labels.envStudio}</option>
                <option value="outdoor">{labels.envOutdoor}</option>
              </select>
            </label>
            <label>
              {labels.quality}{' '}
              <select
                style={sel}
                disabled={glUnavailable}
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
                disabled={glUnavailable}
                value={String(lodSel)}
                onChange={(e) =>
                  setLodSel(e.target.value === 'auto' ? 'auto' : Number(e.target.value))
                }
              >
                <option value="auto">{labels.lodAuto}</option>
                {([0, 1, 2] as const).map((n) => (
                  <option key={n} value={n} disabled={model === 'mazda-3-hatchback' && n !== 0}>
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
          {/* Interactive orbit surface, not an image: role=img hid the
              keyboard interaction from assistive tech. A labelled group
              described by the arrow-key hint says what it is and how
              to drive it. */}
          <div
            className="studio-stage"
            ref={mount}
            role="group"
            aria-label={labels.viewerLabel}
            aria-describedby="studio-canvas-hint"
            tabIndex={0}
            onKeyDown={onCanvasKey}
          />
          {chrome ? (
            <p id="studio-canvas-hint" style={{ margin: '6px 0 0', fontSize: 14, opacity: 0.8 }}>
              {labels.canvasHint}
            </p>
          ) : (
            /* Design mode shows the drag hint visually; the keyboard
               hint still reaches screen readers. */
            <p id="studio-canvas-hint" className="sr-only">
              {labels.canvasHint}
            </p>
          )}
          {envError && (
            <p role="status" data-env-error="1">
              {labels.envFailed}
            </p>
          )}
          {busy && (
            <p aria-live="polite" dir="ltr">
              {labels.loading}
            </p>
          )}
          {/* Stats belong to the displayed car and survive a failed
              switch; with nothing displayed there are no stats to claim. */}
          {displayed && !busy && debug && (
            <p aria-live="polite" dir="ltr" data-debug-stats="1">
              {stats} — {labels.active}: {level}
            </p>
          )}
        </>
      ) : (
        <div data-testid="studio-webgl-fallback">
          {/* Static poster only when it is this model's own still; otherwise
              no image rather than another car's. Controls above are disabled
              and the message explains why. */}
          {posterSrc ? (
            <img
              src={posterSrc}
              alt={modelLabel}
              style={{ width: '100%', height: 420, objectFit: 'cover', borderRadius: 12 }}
            />
          ) : null}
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
