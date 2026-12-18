// Sketchfab helpers: search, download-info, sequential download with backoff.
import fs from 'node:fs';

const TOKEN = () =>
  fs.readFileSync('/home/sandbox/.vault/sketchfab-api-token-8b1d5d/password', 'utf8').trim();
const H = () => ({ Authorization: `Token ${TOKEN()}` });

export const ALLOWED = new Set([
  'CC0 Public Domain',
  'CC Attribution',
  'CC Attribution-ShareAlike',
]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export { sleep };

// a connect timeout must not kill the run: it is a network condition, not a verdict on a model
async function safeFetch(url, opts) {
  try {
    return await fetch(url, opts);
  } catch (e) {
    return {
      status: 0,
      ok: false,
      json: async () => ({}),
      error: String((e && e.cause && e.cause.code) || e.message || e),
    };
  }
}

export async function search(q, count = 24) {
  const url = `https://api.sketchfab.com/v3/search?type=models&q=${encodeURIComponent(q)}&downloadable=true&count=${count}&sort_by=-likeCount`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await safeFetch(url, { headers: H() });
    if (r.status === 429) {
      await sleep(3000 + attempt * 3000);
      continue;
    }
    if (!r.ok) return { error: `search ${r.status}` };
    if (!r.ok) return { error: `search ${r.status}` };
    if (!r.ok) return { error: `search ${r.status}` };
    const j = await r.json();
    return { results: j.results || [] };
  }
  return { rateLimited: true, error: 'search 429 after retries' };
}

export async function downloadInfo(uid) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await safeFetch(`https://api.sketchfab.com/v3/models/${uid}/download`, {
      headers: H(),
    });
    if (r.status === 429) return { rateLimited: true, error: 'download-info 429' };
    if (!r.ok) return { error: `download-info ${r.status}` };
    if (!r.ok) return { error: `download-info ${r.status}` };
    const j = await r.json();
    return { glb: j.glb || null, gltf: j.gltf || null, source: j.source || null };
  }
  return { rateLimited: true, error: 'download-info 429 after retries' };
}

export async function fetchTo(url, dest, maxBytes = 130e6) {
  const r = await safeFetch(url, { signal: AbortSignal.timeout(25000) });
  if (!r.ok) return { error: `get ${r.status}` };
  const len = Number(r.headers.get('content-length') || 0);
  if (len > maxBytes) return { error: `too large ${len}` };
  const buf = Buffer.from(await r.arrayBuffer());
  if (len && buf.length !== len) return { error: `short read ${buf.length}/${len}` };
  const tmp = dest + '.part';
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, dest);
  return { bytes: buf.length };
}
