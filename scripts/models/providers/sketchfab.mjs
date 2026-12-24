/**
 * The Sketchfab Data API adapter (order 056, WP46).
 *
 * Three calls, no SDK: search, model detail, and the signed download URLs. The token is
 * read from the environment (`SKETCHFAB_TOKEN`) and never logged; the download URL it
 * returns is signed and short-lived, so it is used immediately and never stored.
 *
 * What this adapter deliberately does not do: it does not decide anything. Licence,
 * brand, mesh and score are gate.mjs and score.mjs, so the same rules apply to any other
 * provider added later.
 */

const API = 'https://api.sketchfab.com/v3';

function auth(token) {
  if (!token) throw new Error('SKETCHFAB_TOKEN is not set');
  return { Authorization: `Token ${token}` };
}

/**
 * One JSON GET, with the one retry that matters.
 *
 * The Data API answers 429 when a batch runs faster than its budget: measured on
 * 2026-12-16, a 26-model batch lost 87 detail/download calls to it. A single paced retry
 * turns those into models instead of rejections; anything else is raised as it is.
 */
async function getJson(url, token, { timeoutMs = 30000, attempt = 0 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { headers: auth(token), signal: controller.signal });
    if (response.status === 429 && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
      return await getJson(url, token, { timeoutMs, attempt: attempt + 1 });
    }
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText} for ${url.replace(/\?.*$/, '')}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One page of search results.
 *
 * `downloadable=true` is passed to the API rather than filtered afterwards: a model that
 * cannot be downloaded can never be inspected, and the gate refuses it anyway.
 */
export async function searchModels({
  token,
  query,
  count = 24,
  cursor = null,
  sortBy = null,
  licence = null,
}) {
  const params = new URLSearchParams({
    type: 'models',
    q: query,
    downloadable: 'true',
    count: String(count),
    ...(cursor ? { cursor } : {}),
    ...(sortBy ? { sort_by: sortBy } : {}),
    ...(licence ? { license: licence } : {}),
  });
  const body = await getJson(`${API}/search?${params}`, token);
  return { results: body.results ?? [], next: body.next ?? null };
}

export async function modelDetail({ token, uid }) {
  return getJson(`${API}/models/${uid}`, token);
}

/** Signed download URLs: `glb` is the one this pipeline uses. */
export async function downloadUrls({ token, uid }) {
  return getJson(`${API}/models/${uid}/download`, token);
}

/** Download the GLB to `destination`. Returns the byte count written. */
export async function downloadGlb({ token, uid, destination }) {
  const urls = await downloadUrls({ token, uid });
  const url = urls?.glb?.url;
  if (!url) throw new Error(`no GLB in the download response for ${uid}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`download failed: ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  const { writeFileSync } = await import('node:fs');
  writeFileSync(destination, buffer);
  return buffer.byteLength;
}

/**
 * A search result and a detail response are different shapes; this maps both into the
 * flat candidate the gate reads, so one adapter's quirks stop here.
 */
export function toCandidate(model) {
  const text = [model.name, ...(model.tags ?? []).map((t) => t.name ?? t)].join(' ');
  const yearMatch = text.match(/\b(19[5-9]\d|20[0-4]\d)\b/);
  return {
    provider: 'sketchfab',
    uid: model.uid,
    title: model.name ?? 'untitled',
    author: model.user?.displayName ?? model.user?.username ?? 'unknown',
    authorUrl: model.user?.profileUrl ?? null,
    sourceUrl: model.viewerUrl ?? `https://sketchfab.com/3d-models/${model.uid}`,
    tags: (model.tags ?? []).map((t) => t.name ?? t).filter(Boolean),
    description: model.description ?? '',
    likeCount: model.likeCount ?? 0,
    viewCount: model.viewCount ?? 0,
    staffPicked: Boolean(model.staffpickedAt),
    downloadable: Boolean(model.isDownloadable),
    faceCount: model.faceCount ?? null,
    vertexCount: model.vertexCount ?? null,
    licence: model.license ?? null,
    modelYear: yearMatch ? Number(yearMatch[1]) : null,
    genericBody: /\bgeneric\b|\bconcept\b|\bunbranded\b/i.test(text),
  };
}
