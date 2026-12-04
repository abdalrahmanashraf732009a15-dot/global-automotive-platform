// pnpm doctor - checks the machine has what this repo needs and says what is missing.
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createConnection } from 'node:net';

const results = [];
const ok = (name, detail) => results.push(['OK  ', name, detail]);
const miss = (name, fix) => results.push(['MISS', name, fix]);
const warn = (name, fix) => results.push(['WARN', name, fix]);

function cmd(c) {
  try {
    return execSync(c, { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

const node = process.version;
const major = Number(node.slice(1).split('.')[0]);
major >= 22
  ? ok('Node ' + node, '>= 22')
  : miss('Node ' + node, 'install Node 22 (nvm install 22)');

const pm = cmd('pnpm --version');
pm
  ? ok('pnpm ' + pm, 'present')
  : miss('pnpm', 'corepack enable && corepack prepare pnpm@10.9.0 --activate');

const dk = cmd('docker --version');
dk
  ? ok(dk, 'docker compose up -d gives you PostgreSQL 16 + Redis 7')
  : warn(
      'docker',
      'optional: install Docker for the one-command database, or use any PostgreSQL 16',
    );

existsSync('.env')
  ? ok('.env', 'present')
  : miss('.env', 'cp .env.example .env and set JWT_ACCESS_SECRET');

async function port(p, name) {
  const open = await new Promise((res) => {
    const s = createConnection({ port: p, host: '127.0.0.1', timeout: 800 });
    s.on('connect', () => {
      s.end();
      res(true);
    });
    s.on('error', () => res(false));
    s.on('timeout', () => {
      s.destroy();
      res(false);
    });
  });
  results.push([open ? 'UP  ' : 'DOWN', name + ' :' + p, open ? 'reachable' : 'not reachable']);
}
await port(5432, 'PostgreSQL');
await port(6379, 'Redis');
await port(4000, 'API');
await port(3000, 'Web');

let bad = 0;
for (const [st, name, detail] of results) {
  console.log(`${st}  ${name} - ${detail}`);
  if (st === 'MISS') bad++;
}
process.exit(bad ? 1 : 0);
