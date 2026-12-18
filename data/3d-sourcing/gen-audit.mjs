// Fetch the source page metadata (title, description, tags, dates) for every accepted model so the
// generation can be judged from the source itself, never from the demand list's years.
import fs from 'node:fs';
const TOKEN = fs
  .readFileSync('/home/sandbox/.vault/sketchfab-api-token-8b1d5d/password', 'utf8')
  .trim();
const state = JSON.parse(fs.readFileSync('state.json', 'utf8'));
const out = fs.existsSync('gen-audit.json')
  ? JSON.parse(fs.readFileSync('gen-audit.json', 'utf8'))
  : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const todo = Object.values(state.models).filter(
  (m) => m.status === 'accepted' && m.chosen && !out[m.id],
);
for (const m of todo) {
  const uid = m.chosen.uid;
  const r = await fetch(`https://api.sketchfab.com/v3/models/${uid}`, {
    headers: { Authorization: `Token ${TOKEN}` },
  });
  if (r.status === 429) {
    console.log('429, stopping');
    break;
  }
  if (!r.ok) {
    out[m.id] = { uid, error: `http ${r.status}` };
    continue;
  }
  const j = await r.json();
  out[m.id] = {
    uid,
    title: j.name,
    published: (j.publishedAt || '').slice(0, 10),
    created: (j.createdAt || '').slice(0, 10),
    tags: (j.tags || []).map((t) => t.name || t).slice(0, 12),
    desc: String(j.description || '')
      .replace(/\s+/g, ' ')
      .slice(0, 700),
  };
  fs.writeFileSync('gen-audit.json', JSON.stringify(out, null, 1));
  await sleep(900);
}
console.log('fetched', Object.keys(out).length);
