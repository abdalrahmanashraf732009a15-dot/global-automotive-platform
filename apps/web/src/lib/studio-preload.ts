/**
 * Starts the studio's downloads when the visitor presses the launch control, in parallel
 * with the three.js chunk the viewer is fetched as.
 *
 * Without this the asset requests cannot begin until the chunk has downloaded and parsed,
 * because the viewer is what asks for them. On a slow link that serialises the whole wait:
 * the chunk first, then the model and the environment. The bytes are the same; only the
 * order changes.
 *
 * A download is kept per URL, single-use, with its progress, so a viewer that opens on a
 * different configuration simply fetches what it needs and nothing is fetched twice.
 */
import type { LoadProgress } from './glb-loader';
import { initialStudioConfig, studioGlbUrl, studioHdriUrl } from './studio-config';

type Download = {
  promise: Promise<ArrayBuffer>;
  progress: LoadProgress;
  listeners: Set<(progress: LoadProgress) => void>;
};

const inFlight = new Map<string, Download>();

function start(url: string): Download {
  const hit = inFlight.get(url);
  if (hit) return hit;
  const download: Download = {
    promise: Promise.resolve(new ArrayBuffer(0)),
    progress: { loaded: 0, total: null, ratio: null },
    listeners: new Set(),
  };
  const report = (loaded: number, total: number | null) => {
    download.progress = { loaded, total, ratio: total ? loaded / total : null };
    for (const listener of download.listeners) listener(download.progress);
  };
  download.promise = (async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`asset ${url}: HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length')) || null;
    if (!res.body) {
      const whole = await res.arrayBuffer();
      report(whole.byteLength, total ?? whole.byteLength);
      return whole;
    }
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      chunks.push(value);
      loaded += value.byteLength;
      report(loaded, total);
    }
    const out = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return out.buffer;
  })();
  /* A download nobody takes must not surface as an unhandled rejection; the viewer reports
     the failure itself when it takes the promise. */
  download.promise.catch(() => {});
  inFlight.set(url, download);
  return download;
}

/** Starts the model and the environment the viewer is about to open with. */
export function preloadStudioAssets(search: string = window.location.search): void {
  const config = initialStudioConfig(search);
  start(studioGlbUrl(config.model, config.lod));
  start(studioHdriUrl(config.env, config.envRes));
}

/**
 * The download already in flight for that URL, or undefined. Taking it hands over the
 * progress it has and every update after this point, and removes it so nothing is reused.
 */
export function takePreload(
  url: string,
  onProgress?: (progress: LoadProgress) => void,
): { promise: Promise<ArrayBuffer> } | undefined {
  const download = inFlight.get(url);
  if (!download) return undefined;
  inFlight.delete(url);
  if (onProgress) {
    onProgress(download.progress);
    download.listeners.add(onProgress);
    download.promise.catch(() => {}).finally(() => download.listeners.delete(onProgress));
  }
  return { promise: download.promise };
}
