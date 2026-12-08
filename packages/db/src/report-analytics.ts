/**
 * Phase K report CLI.
 *
 * Prints the same numbers the admin route returns, straight from the SQL function the
 * route calls (analytics_report), so a report pasted into a document cannot drift from
 * what the API serves. Read-only unless --purge is passed.
 *
 *   pnpm --filter @gap/db analytics:report --days 7
 *   pnpm --filter @gap/db analytics:report --days 30 --json
 *   pnpm --filter @gap/db analytics:report --purge 90
 */
import pg from 'pg';
import { databaseUrl } from './env.js';

type Report = {
  window: { days: number; from: string; to: string; timezone: string };
  totals: { events: number; events_by_name: Record<string, number> };
  active_sessions_daily: { day: string; sessions: number; events: number }[];
  catalogue: { count: number; sessions: number };
  searches: { count: number; zero_results: number };
  filters: { filter: string; value: string; count: number }[];
  vehicles: {
    viewed: { vehicle_id: string; count: number }[];
    compared: { vehicle_id: string; count: number }[];
    saved: { vehicle_id: string; count: number }[];
  };
  studio: {
    started: number;
    started_sessions: number;
    designs_created: number;
    design_sessions: number;
    design_rate: number | null;
  };
  auth: Record<string, number>;
  returning_sessions: { available: boolean; reason: string };
};

/** `--name value`, `--name=value`, or a bare `--name` for a flag. */
function arg(name: string): string | undefined {
  const index = process.argv.findIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (index === -1) return undefined;
  const hit = process.argv[index];
  if (hit.includes('=')) return hit.split('=').slice(1).join('=');
  const next = process.argv[index + 1];
  return next !== undefined && !next.startsWith('--') ? next : 'true';
}

function num(name: string, dflt: number): number {
  const raw = arg(name);
  if (raw === undefined) return dflt;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    console.error(`--${name} must be an integer >= 1 (got "${raw}")`);
    process.exit(2);
  }
  return n;
}

function table(rows: string[][], head: string[]): string {
  const all = [head, ...rows];
  const widths = head.map((_, i) => Math.max(...all.map((r) => (r[i] ?? '').length)));
  const line = (r: string[]) => `| ${r.map((c, i) => (c ?? '').padEnd(widths[i])).join(' | ')} |`;
  return [
    line(head),
    `| ${widths.map((w) => '-'.repeat(w)).join(' | ')} |`,
    ...rows.map(line),
  ].join('\n');
}

function markdown(r: Report): string {
  const out: string[] = [];
  out.push(
    `# Phase K analytics report\n\nWindow: last ${r.window.days} day(s), ${r.window.from} to ${r.window.to} (${r.window.timezone}). Raw events in window: **${r.totals.events}**.`,
  );

  out.push('\n## Active sessions per day\n');
  out.push(
    r.active_sessions_daily.length === 0
      ? '_No events in this window._'
      : table(
          r.active_sessions_daily.map((d) => [d.day, String(d.sessions), String(d.events)]),
          ['Day', 'Active sessions', 'Events'],
        ),
  );

  out.push('\n## Events\n');
  const names = Object.entries(r.totals.events_by_name).sort((a, b) => b[1] - a[1]);
  out.push(
    names.length === 0
      ? '_No events in this window._'
      : table(
          names.map(([n, c]) => [n, String(c)]),
          ['Event', 'Count'],
        ),
  );

  out.push('\n## Vehicles\n');
  const top = (label: string, list: { vehicle_id: string; count: number }[]) =>
    list.length === 0
      ? `- ${label}: _none_`
      : `- ${label}: ${list.map((v) => `${v.vehicle_id} (${v.count})`).join(', ')}`;
  out.push(top('Most viewed', r.vehicles.viewed));
  out.push(top('Most compared', r.vehicles.compared));
  out.push(top('Most saved to garage', r.vehicles.saved));

  out.push('\n## Studio\n');
  out.push(
    table(
      [
        ['Sessions that started the studio', String(r.studio.started_sessions)],
        ['Studio starts', String(r.studio.started)],
        ['Sessions that created a design', String(r.studio.design_sessions)],
        ['Designs created', String(r.studio.designs_created)],
        [
          'Designs per studio session',
          r.studio.design_rate === null ? 'n/a' : String(r.studio.design_rate),
        ],
      ],
      ['Metric', 'Value'],
    ),
  );

  out.push('\n## Catalogue, search, filters\n');
  out.push(
    table(
      [
        ['Catalogue views', String(r.catalogue.count)],
        ['Catalogue sessions', String(r.catalogue.sessions)],
        ['Searches', String(r.searches.count)],
        ['Searches with no result', String(r.searches.zero_results)],
      ],
      ['Metric', 'Value'],
    ),
  );
  if (r.filters.length > 0) {
    out.push('');
    out.push(
      table(
        r.filters.map((f) => [f.filter, f.value, String(f.count)]),
        ['Filter', 'Value', 'Count'],
      ),
    );
  }

  out.push('\n## Accounts\n');
  const auth = Object.entries(r.auth);
  out.push(
    auth.length === 0
      ? '_No sign-in or registration events in this window._'
      : table(
          auth.map(([k, v]) => [k, String(v)]),
          ['Event', 'Count'],
        ),
  );

  out.push('\n## Returning visitors\n');
  out.push(
    r.returning_sessions.available
      ? '_Computed._'
      : `_Not reported: ${r.returning_sessions.reason}._`,
  );
  return out.join('\n');
}

const days = num('days', 7);
const timezone = arg('timezone') ?? process.env.ANALYTICS_REPORT_TZ ?? 'Africa/Cairo';
const purgeDays = arg('purge');

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
try {
  if (purgeDays !== undefined) {
    const keep = Number(purgeDays === 'true' ? 90 : purgeDays);
    const res = await client.query<{ purge_analytics_events: string }>(
      'SELECT purge_analytics_events($1::int)',
      [keep],
    );
    console.log(
      `purged ${res.rows[0].purge_analytics_events} raw event(s) older than ${keep} days`,
    );
    process.exit(0);
  }
  const res = await client.query<{ report: Report }>(
    'SELECT analytics_report($1::int, $2::text) AS report',
    [days, timezone],
  );
  const report = res.rows[0].report;
  if (arg('json') !== undefined) console.log(JSON.stringify(report, null, 2));
  else console.log(markdown(report));
} finally {
  await client.end();
}
