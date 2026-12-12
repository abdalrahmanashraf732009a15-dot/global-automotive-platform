'use client';

/**
 * The studio stage: the car, rendered (WP7).
 *
 * It renders the DesignConfig it is given and nothing else: no controls live in here,
 * so the panel and the stage can never disagree about what is being shown.
 *
 * The renderer is deliberately plain three.js rather than @react-three/fiber: three is
 * already a dependency of this app (the measurement viewer uses it), and fiber and drei
 * are not, so adding them would be a dependency decision rather than a studio one. The
 * whole stage is about 400 lines of imperative three.js in two effects, which is less
 * code than the reconciler would take to configure for one scene.
 *
 * Everything that can be freed is freed on a model switch, because the studio's own
 * Playwright spec counts GPU memory across twenty switches (e2e/studio.spec.ts).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useEffect, useRef, useState } from 'react';
import { chooseInitialLod, type DeviceHints, type LodLevel } from '@/lib/lod-policy';
import { isWebGLAvailable } from '@/lib/webgl';
import { loadModel, loadWheel } from '@/lib/3d/loader';
import { applyMaterials, meshRole } from '@/lib/3d/materials';
import {
  modelFor,
  type DesignConfig,
  type Model3D,
  type StudioView,
  type WheelAsset,
} from '@/lib/3d/config';
import type { SentCommand } from './DesignProvider';

declare global {
  interface Window {
    /**
     * Published for the studio's Playwright specs: ready/lod/loads/inFlight are the
     * load state, geometries/textures are the renderer's own GPU counters. The specs
     * predate this viewer and read exactly these fields, so they keep measuring what
     * they were written to measure.
     */
    __studio?: Record<string, number | string>;
  }
}

export type CarViewerLabels = {
  loading: string;
  loadFailed: string;
  webglUnavailable: string;
  canvasHint: string;
  viewerLabel: string;
};

type Status = 'loading' | 'ready' | 'error' | 'webgl';

type Stage = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  keyLight: THREE.DirectionalLight;
  platform: THREE.Mesh;
  ring: THREE.Mesh;
  envTexture: THREE.Texture;
  carRoot: THREE.Object3D | null;
  carBox: THREE.Box3;
  parts: THREE.Object3D | null;
  wheelInstances: THREE.Object3D[];
  hiddenAnchors: THREE.Object3D[];
  wheelCache: Map<string, { scene: THREE.Object3D; radius: number }>;
  frame: number;
  loads: number;
  inFlight: number;
  lod: LodLevel;
  disposeModel: (() => void) | null;
};

function deviceHints(): DeviceHints {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { effectiveType?: string; saveData?: boolean };
  };
  const type = nav.connection?.effectiveType;
  const effectiveType: DeviceHints['effectiveType'] =
    type === 'slow-2g' || type === '2g' || type === '3g' || type === '4g' ? type : undefined;
  return {
    deviceMemory: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    effectiveType,
    saveData: nav.connection?.saveData,
  };
}

function lodFile(model: Model3D, lod: LodLevel): string {
  const key = String(lod) as '0' | '1' | '2';
  return model.files[key] ?? model.files['2'];
}

function publish(stage: Stage): void {
  const memory = stage.renderer.info.memory;
  window.__studio = {
    ready: stage.carRoot ? 1 : 0,
    lod: stage.lod,
    loads: stage.loads,
    inFlight: stage.inFlight,
    geometries: memory.geometries,
    textures: memory.textures,
  };
}

function frameCar(stage: Stage, view: StudioView, box: THREE.Box3): void {
  const size = new THREE.Vector3();
  const centre = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(centre);
  const longest = Math.max(size.x, size.y, size.z) || 1;

  if (view === 'interior') {
    /* Eye height at about the driver's head, looking forward along +Z, which is the
       direction every asset in the repository faces. */
    stage.camera.position.set(centre.x, box.max.y * 0.78, centre.z + size.z * 0.05);
    stage.controls.target.set(centre.x, box.max.y * 0.68, box.max.z);
    stage.camera.fov = 62;
    stage.controls.minDistance = 0.05;
    stage.controls.maxDistance = longest;
  } else {
    const distance = longest * 1.55;
    stage.camera.position.set(
      centre.x + distance * 0.62,
      centre.y + distance * 0.34,
      centre.z + distance * 0.82,
    );
    stage.controls.target.copy(centre);
    stage.camera.fov = 35;
    stage.controls.minDistance = longest * 0.55;
    stage.controls.maxDistance = longest * 3.2;
  }
  stage.camera.updateProjectionMatrix();
  stage.controls.update();
}

/**
 * The box of the car's own body shell, not of everything in the file.
 *
 * The scene box is wrong for placing parts: on the coupe it includes the ground shadow
 * plane and the roof antenna, so a wing placed off it floats above and behind the tail.
 * The body materials are the ones materials.ts already classifies, so the same rule that
 * paints the car decides where its body ends.
 */
function bodyBoxOf(root: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  const piece = new THREE.Box3();
  root.updateWorldMatrix(true, true);
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const isBody = materials.some((material) => meshRole(mesh.name, material.name ?? '') === 'body');
    if (!isBody) return;
    piece.setFromObject(mesh);
    if (!piece.isEmpty()) box.union(piece);
  });
  return box.isEmpty() ? new THREE.Box3().setFromObject(root) : box;
}

const PART_COLOUR = 0x14161a;

function partMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: PART_COLOUR, metalness: 0.4, roughness: 0.42 });
}

/**
 * The spoiler and the body kit are drawn here, in code, from the car's own bounding box.
 * They are illustrative shapes, not licensed product parts, and the panel says so: the
 * real parts arrive as licensed GLBs (M8). Drawing them procedurally is also what keeps
 * them free of third-party geometry.
 */
function buildParts(box: THREE.Box3, config: DesignConfig): THREE.Group | null {
  const size = new THREE.Vector3();
  const centre = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(centre);
  const group = new THREE.Group();
  group.name = 'studio-parts';
  const material = partMaterial();
  const add = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    group.add(mesh);
  };

  /* The deck height, not the roof: a wing sits on the boot lid, so it is placed off the
     rear of the body at about three quarters of the body's height, with the struts
     carrying it down to the panel. */
  const deckY = box.min.y + size.y * 0.74;
  const rearZ = box.min.z + size.z * 0.07;

  if (config.spoiler === 'lip') {
    add(size.x * 0.58, 0.05, 0.12, centre.x, deckY + 0.03, rearZ + 0.02);
  } else if (config.spoiler === 'wing') {
    const y = deckY + 0.16;
    add(size.x * 0.62, 0.035, 0.26, centre.x, y, rearZ);
    add(0.05, 0.16, 0.06, centre.x - size.x * 0.22, y - 0.08, rearZ);
    add(0.05, 0.16, 0.06, centre.x + size.x * 0.22, y - 0.08, rearZ);
  }

  if (config.bodyKit === 'street') {
    const skirtY = box.min.y + size.y * 0.16;
    add(0.06, 0.09, size.z * 0.5, centre.x - size.x * 0.5, skirtY, centre.z);
    add(0.06, 0.09, size.z * 0.5, centre.x + size.x * 0.5, skirtY, centre.z);
    add(size.x * 0.66, 0.06, 0.12, centre.x, box.min.y + size.y * 0.12, box.max.z - size.z * 0.03);
    add(size.x * 0.5, 0.07, 0.12, centre.x, box.min.y + size.y * 0.13, box.min.z + size.z * 0.03);
  }

  if (group.children.length === 0) {
    material.dispose();
    return null;
  }
  return group;
}

function clearParts(stage: Stage): void {
  if (!stage.parts) return;
  stage.scene.remove(stage.parts);
  stage.parts.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const material = mesh.material as THREE.Material | THREE.Material[];
    (Array.isArray(material) ? material : [material]).forEach((m) => m.dispose());
  });
  stage.parts = null;
}

function clearWheels(stage: Stage): void {
  /* The instances share geometry and materials with the cache, so removing them from
     the scene is all that is owed here; the cache is disposed once, on unmount. */
  for (const instance of stage.wheelInstances) instance.parent?.remove(instance);
  stage.wheelInstances = [];
  for (const anchor of stage.hiddenAnchors) anchor.visible = true;
  stage.hiddenAnchors = [];
}

async function applyWheels(
  stage: Stage,
  config: DesignConfig,
  model: Model3D,
  wheels: readonly WheelAsset[],
): Promise<void> {
  clearWheels(stage);
  if (!model.capabilities.wheels || config.wheels === 'original' || !stage.carRoot) return;
  const asset = wheels.find((w) => w.id === config.wheels);
  if (!asset) return;

  let wheel = stage.wheelCache.get(asset.file);
  if (!wheel) {
    const loaded = await loadWheel(asset.file);
    wheel = { scene: loaded.scene, radius: loaded.radius };
    stage.wheelCache.set(asset.file, wheel);
  }

  const anchors: THREE.Object3D[] = [];
  stage.carRoot.traverse((object) => {
    if (/^wheel_anchor_/i.test(object.name)) anchors.push(object);
  });

  const position = new THREE.Vector3();
  for (const anchor of anchors) {
    anchor.getWorldPosition(position);
    const clone = wheel.scene.clone(true);
    /* The wheel's own radius against the height of the axle it is going on: a car
       standing on the ground has its wheel centre exactly one radius up. */
    const scale = position.y > 0 ? position.y / wheel.radius : 1;
    clone.position.copy(position);
    clone.scale.setScalar(scale);
    clone.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) mesh.castShadow = true;
    });
    stage.scene.add(clone);
    stage.wheelInstances.push(clone);
    anchor.visible = false;
    stage.hiddenAnchors.push(anchor);
  }
}

export default function CarViewer({
  config,
  models,
  wheels,
  labels,
  command,
}: {
  config: DesignConfig;
  models: readonly Model3D[];
  wheels: readonly WheelAsset[];
  labels: CarViewerLabels;
  command?: SentCommand | null;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Stage | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadSeq, setLoadSeq] = useState(0);

  /* Build the renderer once. */
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (!isWebGLAvailable()) {
      setStatus('webgl');
      return;
    }

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth || 640, host.clientHeight || 420);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0c11);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
    camera.position.set(4, 2, 6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.target.set(0, 0.6, 0);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.6);
    keyLight.position.set(4, 7, 3);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0006;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x8fb4ff, 0.8);
    fillLight.position.set(-5, 3.5, -4);
    scene.add(fillLight);
    scene.add(new THREE.AmbientLight(0xffffff, 0.25));

    /* The platform and its ring are drawn, not photographed: they give the car a
       horizon and a reflection line, and they carry no information. */
    const platform = new THREE.Mesh(
      new THREE.CircleGeometry(1, 96),
      new THREE.MeshStandardMaterial({ color: 0x11151c, metalness: 0.2, roughness: 0.55 }),
    );
    platform.rotation.x = -Math.PI / 2;
    platform.position.y = -0.002;
    platform.receiveShadow = true;
    scene.add(platform);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 0.875, 128),
      new THREE.MeshBasicMaterial({ color: 0x2f7bff, transparent: true, opacity: 0.55 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.001;
    scene.add(ring);

    const stage: Stage = {
      renderer,
      scene,
      camera,
      controls,
      keyLight,
      platform,
      ring,
      envTexture,
      carRoot: null,
      carBox: new THREE.Box3(),
      parts: null,
      wheelInstances: [],
      hiddenAnchors: [],
      wheelCache: new Map(),
      frame: 0,
      loads: 0,
      inFlight: 0,
      lod: 2,
      disposeModel: null,
    };
    stageRef.current = stage;
    publish(stage);

    const animate = () => {
      stage.frame = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resize = () => {
      const width = host.clientWidth || 640;
      const height = host.clientHeight || 420;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    return () => {
      cancelAnimationFrame(stage.frame);
      observer.disconnect();
      controls.dispose();
      clearWheels(stage);
      clearParts(stage);
      for (const cached of stage.wheelCache.values()) {
        cached.scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.geometry.dispose();
          const material = mesh.material as THREE.Material | THREE.Material[];
          (Array.isArray(material) ? material : [material]).forEach((m) => m.dispose());
        });
      }
      stage.wheelCache.clear();
      if (stage.carRoot && stage.disposeModel) stage.disposeModel();
      stage.scene.remove(platform);
      platform.geometry.dispose();
      (platform.material as THREE.Material).dispose();
      stage.scene.remove(ring);
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
      envTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement);
      stageRef.current = null;
      delete window.__studio;
    };
  }, []);

  /* Load the model the design names. */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const model = modelFor(models, config.modelId);
    if (!model) {
      setStatus('error');
      setError(labels.loadFailed);
      return;
    }

    let cancelled = false;
    const lod = chooseInitialLod(deviceHints());
    stage.lod = lod;
    stage.inFlight = 1;
    setStatus('loading');
    setProgress(null);
    setError(null);
    publish(stage);

    loadModel(lodFile(model, lod), {
      onProgress: (p) => {
        if (!cancelled) setProgress(p.ratio);
      },
    })
      .then((loaded) => {
        if (cancelled) {
          loaded.dispose();
          return;
        }
        clearWheels(stage);
        clearParts(stage);
        if (stage.carRoot) {
          stage.scene.remove(stage.carRoot);
          stage.disposeModel?.();
        }
        loaded.scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        });
        stage.scene.add(loaded.scene);
        stage.carRoot = loaded.scene;
        stage.disposeModel = loaded.dispose;
        stage.carBox = bodyBoxOf(loaded.scene);

        const size = new THREE.Vector3();
        stage.carBox.getSize(size);
        const radius = Math.max(size.x, size.z) * 0.62 || 3;
        stage.platform.scale.setScalar(radius);
        stage.ring.scale.setScalar(radius);
        const shadow = stage.keyLight.shadow.camera;
        const extent = Math.max(size.x, size.z) * 0.9;
        shadow.left = -extent;
        shadow.right = extent;
        shadow.top = extent;
        shadow.bottom = -extent;
        shadow.updateProjectionMatrix();

        frameCar(stage, config.view, stage.carBox);
        stage.loads += 1;
        stage.inFlight = 0;
        setStatus('ready');
        setLoadSeq((n) => n + 1);
        publish(stage);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        stage.inFlight = 0;
        setStatus('error');
        setError(reason instanceof Error ? reason.message : labels.loadFailed);
        publish(stage);
      });

    return () => {
      cancelled = true;
    };
    // config.view is read for the first framing only; the apply effect handles changes.
  }, [config.modelId, models, labels.loadFailed]);

  /* Apply the design to whatever is loaded. */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !stage.carRoot || status !== 'ready') return;
    const model = modelFor(models, config.modelId);

    applyMaterials(stage.carRoot, config);

    clearParts(stage);
    const parts = buildParts(stage.carBox, config);
    if (parts) {
      stage.scene.add(parts);
      stage.parts = parts;
    }

    frameCar(stage, config.view, stage.carBox);

    if (model) {
      void applyWheels(stage, config, model, wheels).catch(() => {
        /* A wheel file that fails to load leaves the original wheels on the car: the
           stage keeps working, and the panel still shows what was chosen. */
      });
    }
    // status/loadSeq gate the effect; config carries the design.
  }, [config, status, loadSeq, models, wheels]);

  /* Commands from the page's toolbar: the stage owns the camera, so this is the only
     way the toolbar can move it. */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !command) return;
    const { camera, controls } = stage;
    if (command.command.kind === 'zoom') {
      const offset = new THREE.Vector3().subVectors(camera.position, controls.target);
      const length = Math.min(
        Math.max(offset.length() * (command.command.step > 0 ? 0.88 : 1.14), controls.minDistance),
        controls.maxDistance,
      );
      camera.position.copy(controls.target).add(offset.setLength(length));
      controls.update();
    } else if (command.command.kind === 'toggle-pan') {
      controls.enablePan = !controls.enablePan;
    } else {
      controls.autoRotate = !controls.autoRotate;
      controls.autoRotateSpeed = 1.4;
    }
  }, [command]);

  return (
    <div className="studio3d-canvas-wrap">
      <div
        ref={hostRef}
        className="studio3d-canvas"
        role="img"
        aria-label={labels.viewerLabel}
        data-studio-status={status}
      />
      {status === 'loading' && (
        <p className="studio3d-status" role="status">
          {labels.loading}
          {progress !== null ? ` ${Math.round(progress * 100)}%` : ''}
        </p>
      )}
      {status === 'webgl' && (
        <p className="studio3d-status" role="status">
          {labels.webglUnavailable}
        </p>
      )}
      {status === 'error' && (
        <p className="studio3d-status studio3d-status-error" role="status">
          {labels.loadFailed}
          {error ? <span className="studio3d-error-detail"> — {error}</span> : null}
        </p>
      )}
      {status === 'ready' && <p className="studio3d-hint">{labels.canvasHint}</p>}
    </div>
  );
}
