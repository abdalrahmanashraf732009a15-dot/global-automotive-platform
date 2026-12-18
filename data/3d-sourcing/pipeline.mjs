// Sequential, resumable sourcing worker.
//   node pipeline.mjs --deadline 100 [--car <id>] [--stage A|B] [--max <n>]
// Stage A: car -> candidate pool with GLB sizes -> one or two generation buckets.
// Stage B: model -> download the largest passing candidate, inspect, render, decide.
// state.json is written after every change, so a killed shell loses nothing.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { search, downloadInfo, fetchTo, sleep, ALLOWED } from './lib/sf.mjs';
import { inspectGlb } from './lib/inspect.mjs';

const ROOT = '/home/sandbox/work/3d';
const CARS = JSON.parse(fs.readFileSync(path.join(ROOT, 'cars.json'), 'utf8'));
const STATE_PATH = path.join(ROOT, 'state.json');
const state = fs.existsSync(STATE_PATH)
  ? JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'))
  : { cars: {}, models: {} };
state.cars = state.cars || {};
state.models = state.models || {};
const LADDER_MIN = [15, 30, 60, 120];
function logReject(m, r) {
  state.rejectLog = state.rejectLog || [];
  state.rejectLog.push({
    car: m.car,
    slot: m.id,
    name: r.name,
    reason: r.reason,
    weight: !!r.weight,
    at: new Date().toISOString(),
  });
  if (state.rejectLog.length > 4000) state.rejectLog = state.rejectLog.slice(-4000);
}

function noteRateLimit(m) {
  const t = state.throttle || { step: 0, history: [] };
  t.step = Math.min((t.step || 0) + 1, LADDER_MIN.length);
  t.last429 = new Date().toISOString();
  t.history = [...(t.history || []).slice(-40), t.last429];
  t.nextProbeAt = Date.now() + LADDER_MIN[t.step - 1] * 60000;
  state.throttle = t;
  if (m) m.lastRateLimitedAt = t.last429;
}
function noteDownloadOk() {
  const t = state.throttle;
  if (t && (t.step || t.nextProbeAt)) {
    t.step = 0;
    t.nextProbeAt = 0;
    t.lastOk = new Date().toISOString();
  }
}
const save = () => {
  const tmp = STATE_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state));
  fs.renameSync(tmp, STATE_PATH);
};

const args = process.argv.slice(2);
const arg = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : d;
};
const DEADLINE = Number(arg('--deadline', '100')) * 1000;
const STAGE = arg('--stage', 'A');
const ONLY = arg('--car', null);
const MAX = Number(arg('--max', '100'));
const t0 = Date.now();
const left = () => DEADLINE - (Date.now() - t0);
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);

for (const d of ['glb', 'glb/keep', 'out', 'logs'])
  fs.mkdirSync(path.join(ROOT, d), { recursive: true });

const passes = (name, groups) => {
  const n = name.toLowerCase();
  return groups.every((alts) => alts.some((a) => n.includes(a)));
};
const yearOf = (name) => {
  const m = name.match(/(19[5-9]\d|20[0-3]\d)/);
  return m ? Number(m[1]) : null;
};

// ---------- stage A ----------
async function stageA(car) {
  const st = state.cars[car.id] || {
    id: car.id,
    car: car.car,
    tier: car.tier,
    rank: car.rank,
    status: 'pending',
  };
  state.cars[car.id] = st;

  if (!st.candidates) {
    const seen = new Map();
    for (const q of car.queries) {
      if (left() < 12000) {
        save();
        return 'timeout';
      }
      const res = await search(q);
      if (res.rateLimited) {
        st.rateLimitedAt = new Date().toISOString();
        st.lastError = 'search 429';
        await sleep(20000);
        continue;
      }
      if (res.error) {
        st.lastError = res.error;
        continue;
      }
      for (const r of res.results) {
        if (seen.has(r.uid)) continue;
        const label = (r.license && r.license.label) || '';
        const name = r.name || '';
        if (!ALLOWED.has(label)) continue;
        if (!passes(name, car.must)) continue;
        const arc = (r.archives && r.archives.glb) || {};
        seen.set(r.uid, {
          uid: r.uid,
          name,
          licence: label,
          faces: r.faceCount || 0,
          url: `https://sketchfab.com/models/${r.uid}`,
          author: (r.user && r.user.username) || '',
          year: yearOf(name),
          size: arc.size || 0,
          textures: arc.textureCount || 0,
          texRes: arc.textureMaxResolution || 0,
        });
      }
      await sleep(1000);
    }
    st.candidates = [...seen.values()];
    st.status = 'searched';
    save();
  }

  if (!st.candidates.length) {
    st.status = 'no_candidates';
    st.reason = 'no free, licence-passing, name-matching model on Sketchfab';
    save();
    return 'done';
  }

  st.target = st.candidates.map((c) => c.uid);

  let withSize = st.candidates
    .filter((c) => c.size > 0 && c.size <= 130e6)
    .sort((a, b) => b.size - a.size);
  // cheap prefilter from the archive metadata, before any download-URL call is spent:
  // a model with no textures renders as a clay shell, and one over the raw cap is a weight rejection anyway.
  st.prefiltered = {
    noTextures: withSize.filter((c) => !c.textures).length,
    overRawCap: withSize.filter((c) => c.size > 60e6).length,
    lowPoly: withSize.filter((c) => c.faces > 0 && c.faces < 80000).length,
  };
  withSize = withSize.filter(
    (c) => c.textures > 0 && c.size <= 60e6 && !(c.faces > 0 && c.faces < 80000),
  );
  if (!withSize.length) {
    st.status = 'no_candidates';
    st.reason = `no textured model within the 60 MB cap (${st.prefiltered.noTextures} geometry-only, ${st.prefiltered.overRawCap} over the cap)`;
    save();
    return 'done';
  }

  // scope: model years 2010-2027 for the main tier (undated models stay eligible)
  if (car.tier !== 'enthusiast') {
    const inWindow = withSize.filter((c) => !c.year || (c.year >= 2010 && c.year <= 2027));
    if (inWindow.length) withSize = inWindow;
  }
  if (!withSize.length) {
    st.status = 'no_candidates';
    st.reason = 'every candidate failed the size fetch or was over 130 MB';
    save();
    return 'done';
  }

  // Generation buckets. A slot is only honest if the models in it agree on a generation, so:
  // undated models are dropped (their generation cannot be verified from the source), and any group
  // whose model years span more than 4 years is split again at its largest gap until it does not.
  const undated = withSize.filter((c) => !c.year);
  const dated = withSize.filter((c) => c.year);
  st.generationAmbiguous = undated.length;
  const buckets = {};
  if (car.tier === 'enthusiast') {
    buckets.iconic = dated;
  } else {
    let groups = [dated];
    for (let guard = 0; guard < 6; guard++) {
      const next = [];
      let changed = false;
      for (const g of groups) {
        const years = [...new Set(g.map((c) => c.year))].sort((a, b) => a - b);
        if (years.length > 1 && years[years.length - 1] - years[0] > 4) {
          let best = 0,
            at = null;
          for (let i = 1; i < years.length; i++) {
            const gap = years[i] - years[i - 1];
            if (gap > best) {
              best = gap;
              at = years[i];
            }
          }
          next.push(
            g.filter((c) => c.year < at),
            g.filter((c) => c.year >= at),
          );
          changed = true;
        } else next.push(g);
      }
      groups = next.filter((g) => g.length);
      if (!changed) break;
    }
    groups.sort((a, b) => Math.min(...a.map((c) => c.year)) - Math.min(...b.map((c) => c.year)));
    groups.forEach((g, i) => {
      buckets[groups.length === 1 ? 'single' : i === 0 ? 'old' : i === 1 ? 'new' : `gen${i + 1}`] =
        g;
    });
  }
  if (!dated.length) {
    st.status = 'no_candidates';
    st.reason = `no model states its own year, so no generation could be verified (${undated.length} undated candidates)`;
    save();
    return 'done';
  }

  st.buckets = {};
  st.modelIds = [];
  for (const [key, list] of Object.entries(buckets)) {
    if (!list.length) continue;
    let pool = list;
    if (car.prefer && car.prefer.length) {
      const hit = list.filter((c) => car.prefer.some((p) => c.name.toLowerCase().includes(p)));
      if (!hit.length) {
        st.preferMiss = `no candidate matches the generation code ${car.prefer.join('/')}; ${list.length} other-generation candidates ignored`;
        continue;
      }
      pool = hit;
    }
    const ys = pool
      .map((c) => c.year)
      .filter(Boolean)
      .sort((a, b) => a - b);
    const label = ys.length ? `${ys[0]}-${ys[ys.length - 1]}` : 'year unstated';
    const mid = `${car.id}--${key}`;
    st.buckets[key] = { label, count: pool.length };
    st.modelIds.push(mid);
    if (!state.models[mid]) {
      state.models[mid] = {
        id: mid,
        carId: car.id,
        car: car.car,
        make: car.make,
        model: car.model,
        tier: car.tier,
        rank: car.rank,
        generation: key,
        years: label,
        status: 'pending',
        candidates: pool.map((c) => ({
          uid: c.uid,
          name: c.name,
          licence: c.licence,
          author: c.author,
          url: c.url,
          size: c.size,
          year: c.year,
          faces: c.faces,
        })),
      };
    }
  }
  st.status = 'split';
  save();
  return 'done';
}

// ---------- stage B ----------
const MIN_TRIS = 80000; // below this a car renders as a blocky toy, which the realism rule rejects

function decide(ins, r) {
  if (ins.tris < MIN_TRIS)
    return { ok: false, reason: `low-poly toy, ${ins.tris} triangles (under ${MIN_TRIS})` };
  if (!r || r.error)
    return { ok: false, reason: `render failed: ${String(r && r.error).slice(0, 120)}` };
  const h = r.hero || {},
    i = r.inside || {};
  if (h.whiteFlat > 0.55)
    return { ok: false, reason: `flat white shell in the render (whiteFlat ${h.whiteFlat})` };
  if ((h.hueBuckets || 0) < 2 && (h.meanSat || 0) < 0.04)
    return { ok: false, reason: `flat greyscale render (sat ${h.meanSat}, hues ${h.hueBuckets})` };
  if ((i.std || 0) < 0.05 || (i.mean || 0) < 0.05)
    return {
      ok: false,
      reason: `no interior visible through the glass (mean ${i.mean}, std ${i.std})`,
    };
  return { ok: true };
}

const dl = new Map();
function prefetch(c, carId) {
  if (!c || dl.has(c.uid)) return;
  const glb = path.join(ROOT, 'glb', `${c.uid}.glb`);
  if (fs.existsSync(glb) && fs.statSync(glb).size > 1000) return;
  dl.set(
    c.uid,
    (async () => {
      const info = await downloadInfo(c.uid);
      if (info.rateLimited) {
        noteRateLimit(null);
        return { error: 'rate limited' };
      }
      if (!info.glb || !info.glb.url) return { error: 'no glb archive' };
      return fetchTo(info.glb.url, glb);
    })().catch((e) => ({ error: String(e) })),
  );
}

// ---------- generation gate ----------
// The download budget is the scarcest resource: never queue a candidate whose own page does not
// state the model year or a chassis/generation code. Cached so a retry costs nothing.
const metaCache = path.join(ROOT, 'meta-cache.json');
const META = fs.existsSync(metaCache) ? JSON.parse(fs.readFileSync(metaCache, 'utf8')) : {};
function saveMeta() {
  fs.writeFileSync(metaCache, JSON.stringify(META));
}
async function meta(uid) {
  if (META[uid]) return META[uid];
  const tok = fs
    .readFileSync('/home/sandbox/.vault/sketchfab-api-token-8b1d5d/password', 'utf8')
    .trim();
  const r = await fetch(`https://api.sketchfab.com/v3/models/${uid}`, {
    headers: { Authorization: `Token ${tok}` },
  });
  if (r.status === 429) return { rateLimited: true };
  if (!r.ok) return { error: `meta ${r.status}` };
  const j = await r.json();
  META[uid] = {
    title: j.name || '',
    desc: String(j.description || '')
      .replace(/\s+/g, ' ')
      .slice(0, 1500),
    tags: (j.tags || []).map((t) => t.name || t),
  };
  saveMeta();
  return META[uid];
}
function genEvidence(md) {
  const text = `${md.title || ''} ${md.desc || ''} ${(md.tags || []).join(' ')}`;
  const years = [...new Set((text.match(/\b(19[4-9]\d|20[0-2]\d)\b/g) || []).map(Number))].sort();
  const codes = [...new Set(text.match(/\b(?:[A-Z]{1,3}\d{2,3}[A-Z]?|[A-Z]{2}\d[A-Z]?)\b/g) || [])];
  return { text: text.slice(0, 300), years, codes };
}

// A car row that names a generation (AE92, E70, W201, Mk2, 128) may only take a model whose own page
// states that same generation. A row without a code falls back to the slot's model-year window.
function carCodes(carName, modelName) {
  const out = new Set();
  // the model name itself is never a generation code: "Peugeot 2008" must not read 2008 as one
  const model = String(modelName || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  for (const t of String(carName || '').match(/\b[A-Za-z]{1,3}\d{1,4}[A-Za-z]?\b/g) || []) {
    if (t.toUpperCase() !== model) out.add(t.toUpperCase());
  }
  for (const t of String(carName || '').match(/\b\d{3,4}\b/g) || []) {
    if (t !== model) out.add(t);
  }
  return [...out];
}
function genGate(m, car, ev) {
  const text = String(ev.text || '').toLowerCase();
  const codes = carCodes(car.car, car.model);
  const tail = String(car.car || '').match(/^(.*\S)\s+([1-9])$/);
  if (tail) {
    const d = tail[2];
    const roman = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][Number(d)];
    const base = tail[1]
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, '');
    const esc = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\bmk\\s?${d}\\b|\\b${roman}\\b|${esc}\\s*${d}\\b`, 'i').test(text))
      codes.push(`Mk${d}`);
  }
  if (codes.length) {
    const hit = codes.some((c) => text.includes(c.toLowerCase()));
    if (!hit) {
      return {
        ok: false,
        why: `generation mismatch: the source page states ${(ev.codes || []).slice(0, 4).join('/') || 'no code'} and ${(ev.years || []).join('/') || 'no year'}, the row needs ${codes.join('/')}`,
      };
    }
  }
  const ym = String(m.years || '').match(/(\d{4})\s*-\s*(\d{4})/);
  if (!codes.length && ym) {
    const lo = Number(ym[1]);
    const hi = Number(ym[2]);
    if (hi - lo <= 12 && ev.years && ev.years.length) {
      const slack = hi - lo <= 3 ? 0 : 1;
      const inside = ev.years.some((y) => y >= lo - slack && y <= hi + slack);
      if (!inside)
        return {
          ok: false,
          why: `generation mismatch: source year(s) ${ev.years.join('/')} outside the row window ${lo}-${hi}`,
        };
    }
  }
  return { ok: true };
}

// A model name that is itself a four-digit number (Peugeot 2008/3008/5008, Mazda 323, Fiat 128) is easy
// to confuse with a model year: "2008 Peugeot 307" contains the token 2008 but is a 307. Strip the
// leading year token before checking the name.
function nameTokensOk(name, car) {
  const model = String((car && car.model) || '').trim();
  if (!/^(19|20)\d{2}$/.test(model)) return true;
  let t = String(name || '')
    .replace(/[_+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const parts = t.split(' ');
  if (parts.length > 1 && /^(19|20)\d{2}$/.test(parts[0])) parts.shift();
  t = parts.join(' ');
  return t.toLowerCase().includes(model.toLowerCase());
}

const acceptedUids = new Set(
  Object.values(state.models)
    .filter((x) => x.status === 'accepted' && x.chosen)
    .map((x) => x.chosen.uid),
);

const COMPONENT =
  /(\bbattery\b|\binterior\b|\bdashboard\b|cut-?away|\bsectioned\b|\bchassis\b|\bengine\b|\bmotor\b|\bgearbox\b|\bsuspension\b|body ?in ?white|\bmock-?up\b|\bblueprint\b|\bwheels?\b|\brims?\b|\btyres?\b|\btires?\b|\bbumper\b|\bgrille?\b)/i;
const SCAN =
  /(photo ?scan|raw ?scan|3d ?scan|photogrammetr|lidar|reality ?capture|drone capture|rusty|rusted|abandoned|junkyard|barn ?find|derelict|wreck)/i;
const VARIANT =
  /(\bamg\b|type ?r\b|\bgr\b|\bm[2-8]\b|\bnismo\b|\btrd\b|\bshelby\b|\babarth\b|\bjcw\b|\bsti\b|\bwrx\b|\braptor\b|dtm|hellcat|redeye|trackhawk|\btrx\b|spoon|brabus|\bgt[23]\b|\brs[3-7]\b|rally|race ?spec|tuned|modified|custom|widebody|body ?kit|stanced|lowered|offroad|off-road|lifted|roll ?cage|roll ?bar|safari|overland|monster ?truck|\bkit\b|rocket ?bunny|stance|tuned|swap|evolution|\bevo\b)/i;

function variantOf(name, carName) {
  const hit = name.match(VARIANT);
  if (!hit) return null;
  // a car whose own name carries the badge (Mitsubishi Lancer Evolution) is not a variant of itself
  return carName.toLowerCase().includes(hit[0].toLowerCase()) ? null : hit[0];
}

async function stageB(m) {
  m.rejected = m.rejected || [];
  m.tried = m.tried || [];
  const licRank = (c) =>
    c.licence === 'CC0 Public Domain' ? 0 : c.licence === 'CC Attribution' ? 1 : 2;
  const bad = (c) => (SCAN.test(c.name) || VARIANT.test(c.name) ? 1 : 0);
  const ordered = m.candidates
    .slice()
    .sort((a, b) => licRank(a) - licRank(b) || bad(a) - bad(b) || b.size - a.size);
  for (const c of ordered) {
    if (m.tried.includes(c.uid)) continue;
    const T = { t0: Date.now() };
    if (m.tried.length >= 6) break;
    if (variantOf(c.name, m.car)) {
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: 'performance or modified variant, not the stock car',
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: 'performance or modified variant, not the stock car',
      });
      m.tried.push(c.uid);
      save();
      continue;
    }
    if (SCAN.test(c.name)) {
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: 'photogrammetry scan / rusty or abandoned subject, not a stock 3D model',
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: 'photogrammetry scan / rusty or abandoned subject, not a stock 3D model',
      });
      m.tried.push(c.uid);
      save();
      continue;
    }
    if (
      /livery|sponsor|decal|sticker|police|taxi|ambulance|fire ?truck|rally|nascar|drift|limousine|hearse|stretch(ed)?\b|armou?red/i.test(
        c.name,
      )
    ) {
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: 'livery or marked vehicle in the model name, not stock',
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: 'livery or marked vehicle in the model name, not stock',
      });
      m.tried.push(c.uid);
      save();
      continue;
    }
    if (/(\band\b|&|\bpack\b|\bcollection\b|\bset\b|\bvs\b|\bbundle\b)/i.test(c.name)) {
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: 'multi-vehicle pack or collection, not a single car',
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: 'multi-vehicle pack or collection, not a single car',
      });
      m.tried.push(c.uid);
      save();
      continue;
    }
    // a race-class token in the model name is a variant unless the row itself is that car
    // (so "Porsche 911 GT3" stays, "McLaren 720S GT3X" does not)
    const RACE =
      /\b(gt3x?|gt4|gt2|gte|gtr|gt ?r|lm|cup|trophy|silhouette|trans ?am|dtm|nascar|rally|wrc|time attack|super trofeo)\b/i;
    if (RACE.test(c.name) && !RACE.test(m.car || '')) {
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: 'race version (race-class aero and livery), not the road car',
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: 'race version (race-class aero and livery), not the road car',
      });
      m.tried.push(c.uid);
      save();
      continue;
    }
    const isSeatMarque = /^seat\b/i.test(m.car || '');
    if (COMPONENT.test(c.name) || (!isSeatMarque && /\bseats?\b/i.test(c.name))) {
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: 'component or interior part, not a whole car',
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: 'component or interior part, not a whole car',
      });
      m.tried.push(c.uid);
      save();
      continue;
    }
    if (acceptedUids.has(c.uid)) {
      m.rejected.push({ uid: c.uid, name: c.name, reason: 'already used for another model' });
      logReject(m, { uid: c.uid, name: c.name, reason: 'already used for another model' });
      m.tried.push(c.uid);
      save();
      continue;
    }
    if (left() < 15000) {
      save();
      return 'timeout';
    }
    if (c.size > 60e6) {
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: `over the 60 MB raw cap (${(c.size / 1e6).toFixed(0)} MB)`,
        weight: true,
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: `over the 60 MB raw cap (${(c.size / 1e6).toFixed(0)} MB)`,
        weight: true,
      });
      m.tried.push(c.uid);
      save();
      continue;
    }

    if (left() < 26000) {
      save();
      return 'timeout';
    }
    if (!nameTokensOk(c.name, { model: m.model })) {
      const reason = `name mismatch: the source title reads as a year, not the model (row is ${m.model})`;
      m.rejected.push({ uid: c.uid, name: c.name, reason });
      logReject(m, { uid: c.uid, name: c.name, reason });
      m.tried.push(c.uid);
      save();
      continue;
    }
    const md = await meta(c.uid);
    if (md.rateLimited) {
      noteRateLimit(m);
      save();
      return 'timeout';
    }
    const ev = md.error ? null : genEvidence(md);
    if (ev && !ev.years.length && !ev.codes.length) {
      const reason =
        'generation ambiguous: the source page states no model year and no generation/chassis code';
      m.rejected.push({ uid: c.uid, name: c.name, reason });
      logReject(m, { uid: c.uid, name: c.name, reason });
      m.tried.push(c.uid);
      save();
      continue;
    }
    const MODTEXT =
      /\b(tuned|modified|custom|widebody|stanced|slammed|lowered|drift|rally|race ?spec|dtm|livery|decal|sponsor|forza|need for speed|nfs|gta|midnight club|asphalt|beamng|assetto)\b/i;
    if (ev && MODTEXT.test(ev.text)) {
      const hit = (ev.text.match(MODTEXT) || [])[0];
      const reason = `modified or game-rip subject in the source page text ("${hit}")`;
      m.rejected.push({ uid: c.uid, name: c.name, reason });
      logReject(m, { uid: c.uid, name: c.name, reason });
      m.tried.push(c.uid);
      save();
      continue;
    }
    if (ev && /(tiguan l\b|tucson l\b|long wheelbase|\blwb\b)/i.test(ev.text)) {
      const reason = 'long-wheelbase version (LWB), not the body sold in Egypt';
      m.rejected.push({ uid: c.uid, name: c.name, reason });
      logReject(m, { uid: c.uid, name: c.name, reason });
      m.tried.push(c.uid);
      save();
      continue;
    }
    if (ev) {
      const g = genGate(m, { car: m.car, model: m.model }, ev);
      if (!g.ok) {
        m.rejected.push({ uid: c.uid, name: c.name, reason: g.why });
        logReject(m, { uid: c.uid, name: c.name, reason: g.why });
        m.tried.push(c.uid);
        save();
        continue;
      }
    }
    const glb = path.join(ROOT, 'glb', `${c.uid}.glb`);
    if (!fs.existsSync(glb) || fs.statSync(glb).size < 1000) {
      // pace the download-URL calls: the account's budget looks like ~60 per hour, and bursts
      // that spend it in 20 minutes buy two hours of refusal. One a minute keeps it usable.
      const since = Date.now() - (state.lastDownloadCallAt || 0);
      if (since < 55000) await sleep(55000 - since);
      state.lastDownloadCallAt = Date.now();
      T.wait = Date.now() - T.t0;
      T.t1 = Date.now();
      const info = await downloadInfo(c.uid);
      m.attempts = (m.attempts || 0) + 1;
      if (info.rateLimited) {
        noteRateLimit(m);
        save();
        return 'timeout';
      }
      if (!info.glb || !info.glb.url) {
        // A 5xx from the download-info endpoint is the server failing, not the model: keep the
        // candidate for a later cycle instead of burning it. Four misses over separate cycles
        // and it is treated as genuinely gone.
        const transient = /5\d\d|timeout|fetch failed|ECONN|socket/i.test(info.error || '');
        if (transient && (m.transientMiss = (m.transientMiss || 0) + 1) < 4) {
          m.skipUntil = Date.now() + 15 * 60000;
          save();
          return 'skipped';
        }
        m.rejected.push({
          uid: c.uid,
          name: c.name,
          reason: `no glb archive (${info.error || 'none'})`,
        });
        logReject(m, {
          uid: c.uid,
          name: c.name,
          reason: `no glb archive (${info.error || 'none'})`,
        });
        m.tried.push(c.uid);
        save();
        continue;
      }
      let d;
      if (dl.has(c.uid)) {
        d = await dl.get(c.uid);
      } else {
        d = await fetchTo(info.glb.url, glb);
      }
      if (d.error && /40[13]/.test(d.error)) {
        // the signed S3 link from stage A has expired: mint a fresh one
        const fresh = await downloadInfo(c.uid);
        if (fresh.rateLimited) {
          state.cooldownUntil = Date.now() + 600000;
          save();
          return 'timeout';
        }
        if (fresh.glb && fresh.glb.url) {
          d = await fetchTo(fresh.glb.url, glb);
        }
      }
      if (d.error && /40[13]/.test(d.error)) {
        m.awaitingFreshUrl = true;
        noteRateLimit(m);
        save();
        return 'timeout';
      }
      if (!d.error) noteDownloadOk();
      if (d.error) {
        const transient = /get 5\d\d|timeout|fetch failed|ECONN|socket/i.test(d.error || '');
        if (transient && (m.transientMiss = (m.transientMiss || 0) + 1) < 4) {
          m.skipUntil = Date.now() + 15 * 60000;
          save();
          return 'skipped';
        }
        m.rejected.push({ uid: c.uid, name: c.name, reason: `download failed: ${d.error}` });
        logReject(m, { uid: c.uid, name: c.name, reason: `download failed: ${d.error}` });
        m.tried.push(c.uid);
        save();
        await sleep(2000);
        continue;
      }
      await sleep(1200);
    }
    if (!fs.existsSync(glb) || fs.statSync(glb).size < 1000) {
      if (d && /rate limited|no glb archive/i.test(d.error || '')) {
        noteRateLimit(m);
        save();
        return 'timeout';
      }
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: `download produced no file (${(d && d.error) || 'unknown'})`,
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: `download produced no file (${(d && d.error) || 'unknown'})`,
      });
      m.tried.push(c.uid);
      save();
      continue;
    }
    T.dl = Date.now() - (T.t1 || T.t0);
    T.t2 = Date.now();
    const ins = inspectGlb(glb);
    if (ins.error) {
      m.rejected.push({ uid: c.uid, name: c.name, reason: `bad glb: ${ins.error}` });
      logReject(m, { uid: c.uid, name: c.name, reason: `bad glb: ${ins.error}` });
      m.tried.push(c.uid);
      fs.rmSync(glb, { force: true });
      save();
      continue;
    }
    if (!ins.images || !ins.texMaterials) {
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: `geometry only: ${ins.images} textures, ${ins.texMaterials} textured materials`,
        tris: ins.tris,
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: `geometry only: ${ins.images} textures, ${ins.texMaterials} textured materials`,
        tris: ins.tris,
      });
      m.tried.push(c.uid);
      fs.rmSync(glb, { force: true });
      save();
      continue;
    }
    if (ins.animations > 0 || ins.skins > 0) {
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: `rigged/animated model (${ins.animations} animations, ${ins.skins} skins), renders exploded`,
        tris: ins.tris,
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: `rigged/animated model (${ins.animations} animations, ${ins.skins} skins), renders exploded`,
        tris: ins.tris,
      });
      m.tried.push(c.uid);
      fs.rmSync(glb, { force: true });
      save();
      continue;
    }
    if (ins.dims && ins.dims[2] > 0 && ins.dims[2] / ins.dims[0] < 0.04) {
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: `flat scene: bounding box ${ins.dims.map((x) => x.toFixed(2)).join('x')} (ground plane or blueprint)`,
        tris: ins.tris,
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: `flat scene: bounding box ${ins.dims.map((x) => x.toFixed(2)).join('x')}`,
        tris: ins.tris,
      });
      m.tried.push(c.uid);
      fs.rmSync(glb, { force: true });
      save();
      continue;
    }
    if (ins.nonTri > 0) {
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: `wireframe/line geometry in the model (${ins.nonTri} non-triangle primitives), renders with a mesh overlay`,
        tris: ins.tris,
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: `wireframe geometry (${ins.nonTri} non-triangle primitives)`,
        tris: ins.tris,
      });
      m.tried.push(c.uid);
      fs.rmSync(glb, { force: true });
      save();
      continue;
    }
    if (ins.dims && ins.dims[1] > 0 && ins.dims[0] / ins.dims[1] < 1.25) {
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: `not car-shaped: bounding box ${ins.dims.map((x) => x.toFixed(1)).join('x')} (length/width ${(ins.dims[0] / ins.dims[1]).toFixed(2)})`,
        tris: ins.tris,
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: `not car-shaped: bounding box ${ins.dims.map((x) => x.toFixed(1)).join('x')}`,
        tris: ins.tris,
      });
      m.tried.push(c.uid);
      fs.rmSync(glb, { force: true });
      save();
      continue;
    }
    if (ins.liveryNames) {
      m.rejected.push({
        uid: c.uid,
        name: c.name,
        reason: 'livery / sponsor / decal names in the mesh',
        tris: ins.tris,
      });
      logReject(m, {
        uid: c.uid,
        name: c.name,
        reason: 'livery / sponsor / decal names in the mesh',
        tris: ins.tris,
      });
      m.tried.push(c.uid);
      fs.rmSync(glb, { force: true });
      save();
      continue;
    }
    if (left() < 28000) {
      save();
      return 'timeout';
    }

    const prefix = path.join(ROOT, 'out', m.id);
    let r = null;
    const cacheFile = path.join(ROOT, 'out', `.cache-v2-${c.uid}.json`);
    if (fs.existsSync(cacheFile)) {
      r = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      for (const suffix of ['_hero.jpg', '_inside.jpg']) {
        const src = path.join(ROOT, 'out', `.cache-v2-${c.uid}${suffix}`);
        if (fs.existsSync(src)) fs.copyFileSync(src, prefix + suffix);
      }
    } else
      try {
        T.ins = Date.now() - (T.t2 || T.t0);
        T.t3 = Date.now();
        const out = execFileSync('node', [path.join(ROOT, 'render', 'render.mjs'), glb, prefix], {
          encoding: 'utf8',
          timeout: Math.max(25000, left() - 3000),
        });
        r = JSON.parse(out.trim().split('\n').pop());
      } catch (e) {
        r = { error: String(e.message || e).slice(0, 200) };
      }
    T.render = Date.now() - (T.t3 || T.t0);
    log(
      m.id,
      'timing',
      JSON.stringify({
        wait: T.wait ?? null,
        dl: T.dl ?? null,
        ins: T.ins ?? null,
        render: T.render ?? null,
        total: Date.now() - T.t0,
      }),
    );
    if (r && !r.error && !fs.existsSync(cacheFile)) {
      fs.writeFileSync(cacheFile, JSON.stringify(r));
      for (const suffix of ['_hero.jpg', '_inside.jpg']) {
        if (fs.existsSync(prefix + suffix))
          fs.copyFileSync(prefix + suffix, path.join(ROOT, 'out', `.cache-v2-${c.uid}${suffix}`));
      }
    }
    const verdict = decide(ins, r);
    // a second model of the same car must be a different generation: two accepted models whose
    // source years are within four years of each other are almost always the same generation.
    if (verdict.ok && ev && ev.years.length) {
      const twin = Object.values(state.models).find(
        (x) =>
          x.id !== m.id && x.status === 'accepted' && x.carId === m.carId && x.gen && x.gen.years,
      );
      if (twin) {
        const a = ev.years[0];
        const b = Number(String(twin.gen.years).slice(0, 4));
        if (Math.abs(a - b) <= 4) {
          const reason = `duplicate generation: ${twin.id} already holds this generation (${twin.chosen.name}, ${twin.gen.years})`;
          m.rejected.push({ uid: c.uid, name: c.name, reason });
          logReject(m, { uid: c.uid, name: c.name, reason });
          m.tried.push(c.uid);
          fs.rmSync(glb, { force: true });
          save();
          continue;
        }
      }
    }
    if (verdict.ok) {
      const kept = path.join(ROOT, 'glb', 'keep', `${c.uid}.glb`);
      const sha256 = crypto.createHash('sha256').update(fs.readFileSync(glb)).digest('hex');
      m.status = 'accepted';
      m.gen = ev
        ? {
            code: ev.codes[0] || null,
            years: ev.years.length ? `${ev.years[0]}-${ev.years[ev.years.length - 1]}` : null,
            evidence: `source page: "${ev.text.slice(0, 160)}"`,
            source: 'sketchfab title/description/tags',
          }
        : null;
      m.chosen = {
        uid: c.uid,
        name: c.name,
        licence: c.licence,
        author: c.author,
        url: c.url,
        size: c.size,
        tris: ins.tris,
        images: ins.images,
        year: c.year,
        hero: `${m.id}_hero.jpg`,
        inside: `${m.id}_inside.jpg`,
        sha256,
        sourceBytes: fs.statSync(glb).size,
        licenceType:
          c.licence === 'CC0 Public Domain'
            ? 'cc0'
            : c.licence === 'CC Attribution'
              ? 'cc-by'
              : 'cc-by-sa',
        shareAlike: c.licence === 'CC Attribution-ShareAlike',
        stats: { hero: r.hero, inside: r.inside, dims: r.model && r.model.size },
      };
      m.renders = true;
      fs.renameSync(glb, path.join(ROOT, 'glb', 'keep', `${c.uid}.glb`));
      m.tried.push(c.uid);
      acceptedUids.add(c.uid);
      save();
      log(m.id, 'ACCEPTED', c.name, (c.size / 1e6).toFixed(1) + 'MB', ins.tris + 'tris');
      return 'done';
    }
    m.rejected.push({
      uid: c.uid,
      name: c.name,
      reason: verdict.reason,
      tris: ins.tris,
      stats: { hero: r && r.hero, inside: r && r.inside },
    });
    logReject(m, {
      uid: c.uid,
      name: c.name,
      reason: verdict.reason,
      tris: ins.tris,
      stats: { hero: r && r.hero, inside: r && r.inside },
    });
    m.tried.push(c.uid);
    fs.rmSync(glb, { force: true });
    save();
    log(m.id, 'reject', c.name, '|', verdict.reason);
  }
  m.status = 'rejected';
  m.reason = `all ${m.tried.length} tried candidates failed the four rules`;
  save();
  log(m.id, 'no compliant model');
  return 'done';
}

// ---------- driver ----------
let done = 0;
if (STAGE === 'A') {
  const resumable = (c) => {
    const st = state.cars[c.id];
    return !st || st.status === 'pending' || (st.status === 'searched' && !st.modelIds);
  };
  const todo = CARS.filter((c) => (!ONLY || c.id === ONLY) && resumable(c)).sort(
    (a, b) => a.priority - b.priority,
  );
  for (const car of todo) {
    if (done >= MAX || left() < 22000) break;
    const r = await stageA(car);
    if (r === 'timeout') break;
    done++;
    await sleep(1200);
  }
} else {
  const todo = Object.values(state.models)
    .filter(
      (m) =>
        m.status === 'pending' &&
        (!ONLY || m.carId === ONLY) &&
        !(m.skipUntil && m.skipUntil > Date.now()),
    )
    .sort(
      (a, b) =>
        (a.prio ?? 1000 + a.rank) - (b.prio ?? 1000 + b.rank) || (a.generation === 'old' ? -1 : 1),
    );
  for (let i = 0; i < todo.length; i++) {
    const m = todo[i];
    if (done >= MAX || left() < 15000) break;
    // prefetch disabled: it doubles the burst rate on an endpoint that throttles per account
    const r = await stageB(m);
    if (r === 'timeout') break;
    if (r === 'skipped') continue;
    done++;
  }
}
save();
const c = (o, k) => Object.values(o).filter((x) => x.status === k).length;
console.log(
  JSON.stringify({
    stage: STAGE,
    processed: done,
    elapsed: Math.round((Date.now() - t0) / 1000),
    cars: {
      pending: c(state.cars, 'pending'),
      searched: c(state.cars, 'searched'),
      split: c(state.cars, 'split'),
      none: c(state.cars, 'no_candidates'),
    },
    models: {
      pending: c(state.models, 'pending'),
      accepted: c(state.models, 'accepted'),
      rejected: c(state.models, 'rejected'),
      total: Object.keys(state.models).length,
    },
  }),
);
