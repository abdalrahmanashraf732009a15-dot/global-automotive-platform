/**
 * GLB loading with progress, errors and a clean dispose (Phase A).
 *
 * StudioViewer already knows how to render a car; this module owns the part
 * that has to be right on a slow phone: byte progress while the file downloads,
 * a real error when the parse fails, and a dispose that frees geometry,
 * materials and textures on a swap.
 */
import type { Object3D } from 'three';

export interface LoadProgress {
  loaded: number;
  /** Content-Length when the server sent one, otherwise null. */
  total: number | null;
  /** loaded / total, or null when the size is unknown. */
  ratio: number | null;
}

export interface LoadGlbOptions {
  onProgress?: (progress: LoadProgress) => void;
  signal?: AbortSignal;
}

export interface LoadedGlb {
  scene: Object3D;
  bytes: number;
  dispose: () => void;
}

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

function disposeMaterial(mat: import('three').Material): void {
  const anyMat = mat as unknown as Record<string, unknown>;
  for (const key of MATERIAL_TEXTURE_KEYS) {
    const t = anyMat[key] as { isTexture?: boolean; dispose?: () => void } | null | undefined;
    if (t && t.isTexture && typeof t.dispose === 'function') t.dispose();
  }
  mat.dispose();
}

/** Frees every geometry, material and texture under a loaded root. */
export function disposeObjectDeep(root: Object3D): void {
  root.traverse((o) => {
    const m = o as import('three').Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    const mat = m.material as import('three').Material | import('three').Material[];
    (Array.isArray(mat) ? mat : [mat]).forEach(disposeMaterial);
  });
}

/**
 * Downloads a GLB and reports progress. Throws with the URL and the reason, so
 * the viewer can show a real message instead of a blank canvas.
 */
export async function fetchGlb(url: string, opts: LoadGlbOptions = {}): Promise<ArrayBuffer> {
  const res = await fetch(url, { signal: opts.signal });
  if (!res.ok) throw new Error(`GLB ${url}: HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || null;

  if (!res.body || !opts.onProgress) return res.arrayBuffer();

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      opts.onProgress({ loaded, total, ratio: total ? loaded / total : null });
    }
  }
  const out = new Uint8Array(loaded);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out.buffer;
}

/** Fetches, parses and returns a GLB with a dispose that frees it completely. */
export async function loadGlb(url: string, opts: LoadGlbOptions = {}): Promise<LoadedGlb> {
  const buf = await fetchGlb(url, opts);
  try {
    /* three's own decoder module, the same one MeasureRunner uses. The npm
       `meshoptimizer` package was wired here instead, and it does not decode these files:
       a meshopt GLB then parses without an error but produces sharded geometry. */
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.parseAsync(buf, '');
    return {
      scene: gltf.scene,
      bytes: buf.byteLength,
      dispose: () => disposeObjectDeep(gltf.scene),
    };
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    throw new Error(`GLB ${url}: could not parse (${reason})`);
  }
}
