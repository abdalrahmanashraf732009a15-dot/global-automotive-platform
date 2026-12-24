/**
 * Objaverse as a model provider (phase 01).
 *
 * Why this exists next to the Sketchfab provider rather than replacing it:
 *
 *   - Sketchfab's search and metadata are public and need no token, but its *download*
 *     endpoint answers 401 without one. The owner's Sketchfab API token is in the secret
 *     store, and the token is a credential this script must not read; the browser sign-in
 *     path is closed (the saved password is refused, see the phase-01 report). So the
 *     Sketchfab provider can still search and describe, and it cannot fetch a file here.
 *   - Objaverse is Allen AI's public mirror of ~800k CC-licensed Sketchfab models: the same
 *     objects, the same authors, the same licence slugs, downloadable over plain HTTPS from
 *     the Hugging Face mirror with no account at all. It is the same pool, reached through a
 *     door that does not need the owner's credential.
 *
 * The provider therefore returns the same candidate shape run-batch.mjs already gates:
 * a provider uid, a title, an author, a source page, a licence block and a GLB URL. The
 * licence comes from the Sketchfab API for that uid, so the licence on the row is the
 * licence Sketchfab publishes for the model, not a field we invented.
 *
 * Object paths are not derivable from the uid with the shard function the Objaverse
 * library uses, so the provider resolves them from the dataset's own object-paths index,
 * cached once on disk.
 */
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';

const HF = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main';
const SKETCHFAB = 'https://api.sketchfab.com/v3';

const UA = {
  'User-Agent':
    'vision-catalogue/1.0 (+https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform)',
};

async function fetchJson(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}

async function fetchBuffer(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

function cacheFile(cacheDir, name) {
  mkdirSync(cacheDir, { recursive: true });
  return join(cacheDir, name);
}

/** uid -> glbs/<shard>/<uid>.glb, from the dataset's own index. */
export async function objectPaths({ cacheDir = 'data/models/.cache' } = {}) {
  const path = cacheFile(cacheDir, 'object-paths.json');
  if (!existsSync(path)) {
    const gz = await fetchBuffer(`${HF}/object-paths.json.gz`);
    writeFileSync(path, gunzipSync(gz));
  }
  return JSON.parse(readFileSync(path, 'utf8'));
}

/**
 * The uids in one LVIS category.
 *
 * LVIS categories are the dataset's own annotation of what each object is, so "car" here
 * means the annotators called it a car — not that the title happens to contain the word.
 */
export async function categoryUids(
  category = 'car_(automobile)',
  { cacheDir = 'data/models/.cache' } = {},
) {
  const path = cacheFile(cacheDir, 'lvis-annotations.json');
  if (!existsSync(path)) {
    const gz = await fetchBuffer(`${HF}/lvis-annotations.json.gz`);
    writeFileSync(path, gunzipSync(gz));
  }
  const annotations = JSON.parse(readFileSync(path, 'utf8'));
  const uids = annotations[category];
  if (!Array.isArray(uids)) {
    throw new Error(`no LVIS category "${category}" (have ${Object.keys(annotations).length})`);
  }
  return uids;
}

/**
 * The licence slug Sketchfab publishes for a uid.
 *
 * Metadata is cached on disk per uid. The public API rate-limits a batch that asks for a
 * few hundred objects in a row, and a cached answer is the same answer: the licence of a
 * model does not change between two runs of the gate.
 */
export async function modelDetail({ uid, cacheDir = 'data/models/.cache' }) {
  const cached = cacheFile(join(cacheDir, 'metadata'), `${uid}.json`);
  if (existsSync(cached)) return JSON.parse(readFileSync(cached, 'utf8'));
  let model;
  for (let attempt = 0; ; attempt += 1) {
    try {
      model = await fetchJson(`${SKETCHFAB}/models/${uid}`);
      break;
    } catch (e) {
      if (!/answered 429/.test(e.message) || attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
  }
  const licence = model.license ?? {};
  const detail = {
    provider: 'objaverse',
    uid,
    title: model.name ?? 'untitled',
    author: model.user?.displayName ?? 'unknown',
    authorUrl: model.user?.profileUrl ?? null,
    sourceUrl: model.viewerUrl ?? `https://sketchfab.com/3d-models/${uid}`,
    licence: {
      slug: licence.slug ?? null,
      label: licence.label ?? null,
      url: licence.url ?? null,
    },
    tags: (model.tags ?? []).map((t) => t.name).filter(Boolean),
    faceCount: model.faceCount ?? null,
    vertexCount: model.vertexCount ?? null,
    isDownloadable: Boolean(model.isDownloadable),
    description: model.description ?? '',
  };
  mkdirSync(join(cacheDir, 'metadata'), { recursive: true });
  writeFileSync(cached, JSON.stringify(detail, null, 2));
  return detail;
}

/** The same candidate shape the Sketchfab provider hands to the gate. */
export function toCandidate(detail) {
  return {
    provider: 'objaverse',
    uid: detail.uid,
    title: detail.title,
    author: detail.author,
    authorUrl: detail.authorUrl,
    sourceUrl: detail.sourceUrl,
    licence: detail.licence,
    tags: detail.tags,
    faceCount: detail.faceCount,
    likeCount: 0,
    modelYear: null,
    description: detail.description,
  };
}

/**
 * Download one GLB from the public mirror.
 *
 * It writes to `destination` and returns the byte count. Nothing is inferred from the
 * listing: the caller inspects the file it got.
 */
export async function downloadGlb({ uid, paths, destination }) {
  const path = paths?.[uid];
  if (!path) throw new Error(`no object path for ${uid}`);
  const res = await fetch(`${HF}/${path}`, { headers: UA });
  if (!res.ok) throw new Error(`${HF}/${path} answered ${res.status}`);
  if (!res.body) throw new Error('no response body');
  await new Promise((resolve, reject) => {
    const out = createWriteStream(destination);
    res.body.pipeTo(
      new WritableStream({
        write(chunk) {
          out.write(Buffer.from(chunk));
        },
        close() {
          out.end(resolve);
        },
        abort(reason) {
          out.destroy();
          reject(reason);
        },
      }),
    );
  });
  return existsSync(destination) ? readFileSync(destination).length : 0;
}
