/**
 * Measure the critical API endpoints against a running API process.
 *
 * It is a measurement tool, not a benchmark harness with an opinion: it runs
 * autocannon against a fixed list of routes, reports what it saw, and refuses to
 * print a number it did not measure. If the API is not answering, it exits
 * non-zero and says so; there is no fallback estimate anywhere in this file.
 *
 *   pnpm --filter @gap/api exec tsx scripts/audit-api.ts \
 *     --base http://127.0.0.1:4010 --seconds 4 --connections 1,10 --out /tmp/audit.json
 *
 * Every number it prints comes from autocannon's own counters for this run on
 * this machine. autocannon has no exact p95 bucket, so the p95 column is its
 * p97.5 value; that is stated in the output rather than hidden.
 */
import autocannon from 'autocannon';
import { cpus, totalmem, platform, release } from 'node:os';
import { writeFileSync } from 'node:fs';

/** The two autocannon result fields this script reads, and nothing more. */
interface LoadResult {
  latency: { p50: number; p97_5: number; p99: number; max: number; mean: number };
  requests: { average: number; total: number };
  non2xx: number;
  errors: number;
}

interface Args {
  base: string;
  seconds: number;
  connections: number[];
  out: string | null;
  label: string;
}

function parseArgs(argv: string[]): Args {
  const get = (name: string, fallback?: string): string => {
    const i = argv.indexOf(`--${name}`);
    if (i === -1) {
      if (fallback === undefined) throw new Error(`--${name} is required`);
      return fallback;
    }
    const v = argv[i + 1];
    if (v === undefined) throw new Error(`--${name} needs a value`);
    return v;
  };
  return {
    base: get('base', 'http://127.0.0.1:4001').replace(/\/$/, ''),
    seconds: Number(get('seconds', '4')),
    connections: get('connections', '1,10')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0),
    out: argv.includes('--out') ? get('out') : null,
    label: get('label', 'unspecified'),
  };
}

interface Row {
  endpoint: string;
  path: string;
  connections: number;
  seconds: number;
  requestsPerSecond: number;
  latencyMs: { p50: number; p95: number; p99: number; max: number; mean: number };
  non2xx: number;
  errors: number;
  totalRequests: number;
}

function run(target: string, connections: number, seconds: number): Promise<LoadResult> {
  return new Promise((ok, fail) => {
    const inst = autocannon(
      { url: target, connections, duration: seconds, pipelining: 1 },
      (err: Error | null, res: LoadResult) => (err ? fail(err) : ok(res)),
    );
    autocannon.track(inst, { renderProgressBar: false, renderLatencyTable: false });
  });
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  // The API must be up before anything is measured. One failed probe stops the
  // run: a measurement of nothing is not a measurement.
  let probe: Response;
  try {
    probe = await fetch(`${args.base}/health`);
  } catch (err) {
    console.error(
      `cannot reach ${args.base}/health — nothing was measured. Start the API first.\n${String(err)}`,
    );
    process.exit(1);
  }
  if (!probe.ok) {
    console.error(`${args.base}/health answered ${probe.status} — nothing was measured.`);
    process.exit(1);
  }

  const list = (await (await fetch(`${args.base}/vehicles?take=20`)).json()) as {
    items: { id: string; makeSlug: string }[];
    total: number;
  };
  if (!list.items?.length) {
    console.error('GET /vehicles returned no rows — there is no detail id to measure.');
    process.exit(1);
  }
  const first = list.items[0];

  const targets = [
    { endpoint: 'GET /health', path: '/health' },
    { endpoint: 'GET /vehicles (default page)', path: '/vehicles' },
    { endpoint: 'GET /vehicles?take=20&skip=0', path: '/vehicles?take=20&skip=0' },
    { endpoint: 'GET /vehicles?make=<first>', path: `/vehicles?make=${first.makeSlug}` },
    { endpoint: 'GET /vehicles?q=perf', path: '/vehicles?q=perf' },
    { endpoint: 'GET /vehicles?minLevel=3', path: '/vehicles?minLevel=3' },
    { endpoint: 'GET /vehicles/:id', path: `/vehicles/${first.id}` },
  ];

  const rows: Row[] = [];
  for (const t of targets) {
    for (const connections of args.connections) {
      const res = await run(`${args.base}${t.path}`, connections, args.seconds);
      const row: Row = {
        endpoint: t.endpoint,
        path: t.path,
        connections,
        seconds: args.seconds,
        requestsPerSecond: Math.round(res.requests.average),
        latencyMs: {
          p50: res.latency.p50,
          p95: res.latency.p97_5,
          p99: res.latency.p99,
          max: res.latency.max,
          mean: Math.round(res.latency.mean * 10) / 10,
        },
        non2xx: res.non2xx,
        errors: res.errors,
        totalRequests: res.requests.total,
      };
      rows.push(row);
      console.log(
        `${row.endpoint.padEnd(36)} conns=${String(connections).padStart(2)} ` +
          `${String(row.requestsPerSecond).padStart(5)} req/s  p50 ${String(row.latencyMs.p50).padStart(4)} ms  ` +
          `p95 ${String(row.latencyMs.p95).padStart(4)} ms  p99 ${String(row.latencyMs.p99).padStart(4)} ms  ` +
          `non2xx ${row.non2xx}  errors ${row.errors}`,
      );
    }
  }

  const cpu = cpus();
  const payload = {
    label: args.label,
    note: 'Measured by apps/api/scripts/audit-api.ts against one API process on this host. Not a production number.',
    measuredAt: new Date().toISOString(),
    base: args.base,
    catalogueRows: list.total,
    machine: {
      platform: `${platform()} ${release()}`,
      cpu: cpu[0]?.model ?? 'unknown',
      cpuCount: cpu.length,
      memoryGb: Math.round((totalmem() / 1024 ** 3) * 10) / 10,
      node: process.version,
    },
    tool: 'autocannon (npm, MIT)',
    p95Note: 'autocannon has no exact p95 bucket; the p95 field holds its p97.5 value.',
    rows,
  };

  if (args.out) {
    writeFileSync(args.out, JSON.stringify(payload, null, 2) + '\n');
    console.log(`wrote ${args.out}`);
  }
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
