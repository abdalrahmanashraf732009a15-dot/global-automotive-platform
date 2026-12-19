// Uploads the built catalogue to a Hugging Face dataset repo over git (stable paths, free hosting).
//   node upload.mjs [--repo vision-3d-catalogue] [--batch 25] [--dry]
// Files: models/<id>.{high,medium,low,full}.glb and renders/<id>_{hero,inside}.jpg
// Records what was uploaded in state.json (uploaded: {path, sha256, at}) so a rerun only sends new files.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = '/home/sandbox/work/3d';
const HF = '/home/sandbox/work/hf';
const args = process.argv.slice(2);
const arg = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : d;
};
const REPO = arg('--repo', 'vision-3d-catalogue');
const BATCH = Number(arg('--batch', '25'));
const DRY = args.includes('--dry');
const STATE = path.join(ROOT, 'state.json');
const state = JSON.parse(fs.readFileSync(STATE, 'utf8'));
const save = () => {
  const t = STATE + '.tmp';
  fs.writeFileSync(t, JSON.stringify(state));
  fs.renameSync(t, STATE);
};

function token() {
  const dir = '/home/sandbox/.vault';
  const hit = fs.readdirSync(dir).find((d) => /hugging-face-write-token/i.test(d));
  if (!hit) return null;
  return fs.readFileSync(path.join(dir, hit, 'password'), 'utf8').trim();
}
const TOK = token();
if (!TOK && !DRY) {
  console.error(JSON.stringify({ error: 'no Hugging Face write token in the vault' }));
  process.exit(2);
}

const remote = `https://user:${TOK}@huggingface.co/datasets/${REPO}`;
const git = (a, cwd = HF) =>
  execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

if (!fs.existsSync(path.join(HF, '.git'))) {
  if (DRY) {
    console.error('would clone', REPO);
    process.exit(0);
  }
  fs.mkdirSync(HF, { recursive: true });
  git(['clone', remote, '.']);
  try {
    git(['lfs', 'install', '--local']);
  } catch {
    /* lfs optional at these sizes */
  }
}

const pending = Object.values(state.models).filter(
  (m) => m.status === 'accepted' && m.lods && m.chosen,
);
let sent = 0,
  batchFiles = [];
for (const m of pending) {
  const files = [
    ...m.lods.map((l) => [path.join(ROOT, 'models', l.file), `models/${l.file}`, l.sha256]),
    m.full
      ? [path.join(ROOT, 'models', m.full.file), `models/${m.full.file}`, m.full.sha256]
      : null,
    [path.join(ROOT, 'out', `${m.id}_hero.jpg`), `renders/${m.id}_hero.jpg`, null],
    [path.join(ROOT, 'out', `${m.id}_inside.jpg`), `renders/${m.id}_inside.jpg`, null],
  ].filter(Boolean);

  const todo = files.filter(
    ([src, dst]) => fs.existsSync(src) && !(m.uploaded || []).some((u) => u.path === dst),
  );
  if (!todo.length) continue;
  if (DRY) {
    console.error('would upload', m.id, todo.map((t) => t[1]).join(' '));
    continue;
  }
  for (const [src, dst] of todo) {
    fs.mkdirSync(path.dirname(path.join(HF, dst)), { recursive: true });
    fs.copyFileSync(src, path.join(HF, dst));
    batchFiles.push(dst);
  }
  m.uploaded = [
    ...(m.uploaded || []),
    ...todo.map(([, dst]) => ({ path: dst, at: new Date().toISOString() })),
  ];
  save();
  sent++;
  if (sent % BATCH === 0) {
    git(['add', '-A']);
    try {
      git([
        '-c',
        'user.name=Instinct agent',
        '-c',
        'user.email=agent@instinct.local',
        'commit',
        '-qm',
        `add ${batchFiles.length} catalogue files`,
      ]);
    } catch {
      /* the commit is best-effort: a batch with nothing new to commit still has to push */
    }
    git(['push', 'origin', 'HEAD:main']);
    batchFiles = [];
  }
}
if (!DRY && batchFiles.length) {
  git(['add', '-A']);
  try {
    git([
      '-c',
      'user.name=Instinct agent',
      '-c',
      'user.email=agent@instinct.local',
      'commit',
      '-qm',
      `add ${batchFiles.length} catalogue files`,
    ]);
  } catch {
    /* the commit is best-effort: a batch with nothing new to commit still has to push */
  }
  git(['push', 'origin', 'HEAD:main']);
}
console.log(
  JSON.stringify({
    models: sent,
    repo: REPO,
    baseUrl: `https://huggingface.co/datasets/${REPO}/resolve/main/`,
  }),
);
