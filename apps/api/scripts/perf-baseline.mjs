/**
 * Stage 03 (J7): API performance baselines. Runs autocannon against a locally
 * running API backed by a LOCAL seeded PostgreSQL, and writes the results to
 * docs/measurements/api-perf-s03.json. These numbers are LOCAL MACHINE
 * measurements, not production.
 */
import autocannon from 'autocannon';
import { cpus, totalmem, platform, release } from 'node:os';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const base = process.env.API_BASE ?? 'http://127.0.0.1:4001';
const CONNECTIONS = [1, 10, 50];
const DURATION = Number(process.env.PERF_SECONDS ?? 8);

const run = (url, connections) =>
  new Promise((ok, fail) => {
    const inst = autocannon({ url, connections, duration: DURATION, pipelining: 1 }, (err, res) =>
      err ? fail(err) : ok(res),
    );
    autocannon.track(inst, { renderProgressBar: false });
  });

const main = async () => {
  const list = await fetch(`${base}/vehicles`).then((r) => r.json());
  const id = list.items[0].id;
  const targets = [
    { name: 'GET /vehicles (list, 5 rows)', url: `${base}/vehicles` },
    { name: 'GET /vehicles/:id (detail)', url: `${base}/vehicles/${id}` },
  ];
  const rows = [];
  for (const t of targets) {
    for (const c of CONNECTIONS) {
      const res = await run(t.url, c);
      rows.push({
        endpoint: t.name,
        url: t.url.replace(base, ''),
        connections: c,
        seconds: DURATION,
        requestsPerSecond: Math.round(res.requests.average),
        latencyMs: {
          p50: res.latency.p50,
          p95: res.latency.p97_5, // autocannon has no exact p95 bucket; p97.5 is the nearest, conservative
          p99: res.latency.p99,
          max: res.latency.max,
        },
        non2xx: res.non2xx,
        errors: res.errors,
        totalRequests: res.requests.total,
      });
      console.log(
        `${t.name} @ ${c} conns: ${rows.at(-1).requestsPerSecond} req/s, p50 ${res.latency.p50} ms, p95 ${res.latency.p95} ms, p99 ${res.latency.p99} ms, non2xx ${res.non2xx}`,
      );
    }
  }
  const cpu = cpus();
  const out = {
    label: 'LOCAL MACHINE',
    note: 'Measured on the development sandbox with a local PostgreSQL 16 and a local API process. Not production.',
    measuredAt: new Date().toISOString(),
    machine: {
      platform: `${platform()} ${release()}`,
      cpu: cpu[0]?.model ?? 'unknown',
      cpuCount: cpu.length,
      memoryGb: Math.round((totalmem() / 1024 ** 3) * 10) / 10,
      node: process.version,
    },
    tool: 'autocannon (npm, MIT)',
    p95Note:
      'autocannon has no exact p95 bucket; the p95 fields hold its p97.5 value (conservative).',
    rows,
  };
  const path = resolve(process.cwd(), '../../docs/measurements/api-perf-s03.json');
  writeFileSync(path, JSON.stringify(out, null, 2) + '\n');
  console.log(`wrote ${path}`);
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
