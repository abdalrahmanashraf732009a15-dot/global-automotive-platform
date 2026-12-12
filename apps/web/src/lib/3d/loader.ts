/**
 * The studio's GLB loader (WP7): one GLTFLoader configured with the two decompressors
 * the pipeline uses, plus the wheel asset loader.
 *
 * Every model in apps/web/public/models requires EXT_meshopt_compression (the export
 * pipeline in tools/3d compresses with meshopt), so MeshoptDecoder is not optional here:
 * without it GLTFLoader refuses the file outright. Draco is wired for the licensed
 * assets that come next; none of the four shipped models uses it, so the decoder files
 * are deliberately not copied into public/ yet. The first Draco-compressed asset needs
 * three/examples/jsm/libs/draco/gltf/* served at DRACO_DECODER_PATH, and until then a
 * Draco file fails with a clear loader error instead of loading silently broken.
 *
 * Progress and disposal come from lib/glb-loader.ts, which the measurement viewer also
 * uses; this module is the studio's own configuration of it.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { disposeObjectDeep, fetchGlb, type LoadProgress } from '@/lib/glb-loader';

export const DRACO_DECODER_PATH = '/draco/';

export interface LoadModelOptions {
  onProgress?: (progress: LoadProgress) => void;
  signal?: AbortSignal;
}

export interface LoadedModel {
  scene: THREE.Object3D;
  bytes: number;
  dispose: () => void;
}

/** A configured loader. One per load is cheap; the decoders are module singletons. */
export function createGltfLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_DECODER_PATH);
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

async function parse(buffer: ArrayBuffer, url: string): Promise<THREE.Object3D> {
  try {
    const gltf = await createGltfLoader().parseAsync(buffer, '');
    return gltf.scene;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`GLB ${url}: could not parse (${reason})`);
  }
}

/** Downloads and parses one model file, with a dispose that frees it completely. */
export async function loadModel(url: string, options: LoadModelOptions = {}): Promise<LoadedModel> {
  const buffer = await fetchGlb(url, options);
  const scene = await parse(buffer, url);
  return {
    scene,
    bytes: buffer.byteLength,
    dispose: () => disposeObjectDeep(scene),
  };
}

export interface LoadedWheel {
  scene: THREE.Object3D;
  /** Wheel radius in the file's own units, used to scale it onto the car. */
  radius: number;
  dispose: () => void;
}

/**
 * Loads a wheel file and measures it. The radius comes from the geometry, not from a
 * constant: a wheel asset that is re-exported at another scale keeps fitting the car.
 */
export async function loadWheel(url: string, options: LoadModelOptions = {}): Promise<LoadedWheel> {
  const buffer = await fetchGlb(url, options);
  const scene = await parse(buffer, url);
  const box = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  box.getSize(size);
  const radius = Math.max(size.y, size.z) / 2;
  if (!(radius > 0)) {
    disposeObjectDeep(scene);
    throw new Error(`wheel ${url}: the file has no measurable size`);
  }
  return { scene, radius, dispose: () => disposeObjectDeep(scene) };
}
