/**
 * Performance diagnosis from the numbers this repo already produces. It measures; it changes
 * nothing. No product code, no image, no config is touched by running it.
 *
 * It answers four questions from real data:
 *
 *   1. How big are the catalogue photographs on disk, and how big are they drawn?
 *   2. What does the production build actually ship per route, and what does the budget say?
 *   3. What did the last Lighthouse baseline read on the home pages?
 *   4. Which resources sit on the critical path before first paint?
 *
 * Usage, from the repo root:
 *
 *   node --experimental-strip-types scripts/perf-analyze.ts \
 *     --lh-report https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1797021179868-35122.report.html \
 *     --lh-report https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1797021180370-40363.report.html \
 *     --build-log /tmp/web-build.log
 *
 * The build log is what `pnpm --filter @gap/web build` writes; the report that cites these numbers
 * was made with the build from branch `chore/perf-deep-dive` at the commit it names.
 *
 * Options:
 *   --images <dir>      photograph folder                     default apps/web/public/cars
 *   --build-log <path>  captured `next build` output           default /tmp/web-build.log
 *   --next-dir <dir>    build output to measure chunks in      default apps/web/.next
 *   --budget <path>     first-load JS baselines                default apps/web/bundle-budget.json
 *   --baseline <path>   phase 9 baseline report, printed if it exists
 *   --lhr <path>        local Lighthouse JSON (LHR), repeatable
 *   --lh-report <url>   public LHCI report HTML, repeatable; the embedded LHR is extracted
 *   --top <n>           rows in the "largest" tables           default 5
 *   --out <path>        also write the output to a file
 *
 * Nothing is fetched unless a --lh-report URL is given.
 */

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';

const KB = 1024;

type Args = {
  images: string;
  buildLog: string;
  nextDir: string;
  budget: string;
  baseline: string;
  lhr: string[];
  lhReport: string[];
  top: number;
  out: string | null;
};

function parseArgs(argv: string[]): Args {
  const args: Args = {
    images: 'apps/web/public/cars',
    buildLog: '/tmp/web-build.log',
    nextDir: 'apps/web/.next',
    budget: 'apps/web/bundle-budget.json',
    baseline: 'docs/reports/lighthouse-baseline.md',
    lhr: [],
    lhReport: [],
    top: 5,
    out: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = argv[i + 1];
    switch (flag) {
      case '--images':
        args.images = value;
        i += 1;
        break;
      case '--build-log':
        args.buildLog = value;
        i += 1;
        break;
      case '--next-dir':
        args.nextDir = value;
        i += 1;
        break;
      case '--budget':
        args.budget = value;
        i += 1;
        break;
      case '--baseline':
        args.baseline = value;
        i += 1;
        break;
      case '--lhr':
        args.lhr.push(value);
        i += 1;
        break;
      case '--lh-report':
        args.lhReport.push(value);
        i += 1;
        break;
      case '--top':
        args.top = Number(value);
        i += 1;
        break;
      case '--out':
        args.out = value;
        i += 1;
        break;
      default:
        throw new Error(`unknown option: ${flag}`);
    }
  }
  return args;
}

const out: string[] = [];
function line(text = ''): void {
  out.push(text);
}
function kb(bytes: number): string {
  return (bytes / KB).toFixed(1);
}
function int(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}
function row(cells: (string | number)[]): string {
  line(`| ${cells.map((c) => String(c)).join(' | ')} |`);
}
function header(cells: string[]): void {
  row(cells);
  line(`| ${cells.map(() => '---').join(' | ')} |`);
}

/* ------------------------------------------------------------------ images */

type JpegSize = { width: number; height: number };

/** The pixel size out of a JPEG's own SOF header, the same way the app reads it. */
function jpegSize(buf: Buffer): JpegSize | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

type ImageFile = { file: string; bytes: number; size: JpegSize | null };

function readImages(dir: string): ImageFile[] {
  const files = readdirSync(dir).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f));
  const rows: ImageFile[] = [];
  for (const file of files) {
    const path = join(dir, file);
    const bytes = statSync(path).size;
    const size = /\.jpe?g$/i.test(file) ? jpegSize(readFileSync(path)) : null;
    rows.push({ file, bytes, size });
  }
  return rows.sort((a, b) => b.bytes - a.bytes);
}

function sectionImages(args: Args): void {
  line('## 1. Catalogue photographs on disk');
  line();
  if (!existsSync(args.images)) {
    line(`_no folder at ${args.images}_`);
    line();
    return;
  }
  const rows = readImages(args.images);
  const total = rows.reduce((s, r) => s + r.bytes, 0);
  const sorted = [...rows].sort((a, b) => a.bytes - b.bytes);
  const median = sorted[Math.floor(sorted.length / 2)].bytes;
  const extensions = new Map<string, number>();
  for (const r of rows) {
    const ext = extname(r.file).toLowerCase();
    extensions.set(ext, (extensions.get(ext) ?? 0) + 1);
  }
  const withSize = rows.filter((r) => r.size);
  const widths = withSize.map((r) => r.size!.width);
  const heights = withSize.map((r) => r.size!.height);
  const pixels = withSize.reduce((s, r) => s + r.size!.width * r.size!.height, 0);

  line(`folder: \`${args.images}\``);
  line();
  row(['Measure', 'Value']);
  row(['files', rows.length]);
  row(['total', `${int(total)} B (${(total / (KB * KB)).toFixed(2)} MiB)`]);
  row(['smallest', `${int(sorted[0].bytes)} B (${kb(sorted[0].bytes)} KiB)`]);
  row(['median', `${int(median)} B (${kb(median)} KiB)`]);
  row(['mean', `${int(total / rows.length)} B (${kb(total / rows.length)} KiB)`]);
  row(['largest', `${int(rows[0].bytes)} B (${kb(rows[0].bytes)} KiB)`]);
  row(['over 200 KiB', rows.filter((r) => r.bytes > 200 * KB).length]);
  row(['under 100 KiB', rows.filter((r) => r.bytes < 100 * KB).length]);
  row(['formats', [...extensions].map(([ext, n]) => `${ext} ${n}`).join(', ') || 'none']);
  if (withSize.length > 0) {
    row(['width range', `${Math.min(...widths)} to ${Math.max(...widths)} px`]);
    row(['height range', `${Math.min(...heights)} to ${Math.max(...heights)} px`]);
    row(['total pixels', `${(pixels / 1e6).toFixed(1)} MP`]);
    row(['bytes per pixel', (total / pixels).toFixed(3)]);
  }
  line();
  line(`Largest ${args.top}:`);
  line();
  header(['file', 'bytes', 'KiB', 'pixels', 'B/px']);
  for (const r of rows.slice(0, args.top)) {
    row([
      r.file,
      int(r.bytes),
      kb(r.bytes),
      r.size ? `${r.size.width}x${r.size.height}` : 'unknown',
      r.size ? (r.bytes / (r.size.width * r.size.height)).toFixed(3) : '-',
    ]);
  }
  line();
}

/* ------------------------------------------------------------------- build */

type RouteRow = { route: string; size: string; firstLoad: number };

/** Terminal colour codes, which `next build` writes into its route table. */
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

/** "1.53 kB" -> 1.53, "993 B" -> 0.97, in kB. */
function toKb(text: string): number | null {
  const match = /^([\d.]+)\s*(kB|B)$/.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1]);
  return match[2] === 'kB' ? value : Math.round((value / KB) * 10) / 10;
}

function parseBuildLog(path: string): { routes: RouteRow[]; shared: number | null } | null {
  if (!existsSync(path)) return null;
  const log = readFileSync(path, 'utf8');
  const routes: RouteRow[] = [];
  let shared: number | null = null;
  for (const raw of log.split('\n')) {
    const clean = raw.replace(ANSI, '').replace(/^\S+Z\s/, '');
    const sharedMatch = /First Load JS shared by all\s+([\d.]+ (?:kB|B))/.exec(clean);
    if (sharedMatch) {
      shared = toKb(sharedMatch[1]);
      continue;
    }
    const routeMatch = /[├└┌│ ]*[●ƒ○]\s+(\/\S*)\s+([\d.]+ (?:kB|B))\s+([\d.]+ (?:kB|B))/.exec(
      clean,
    );
    if (routeMatch && !routes.some((r) => r.route === routeMatch[1])) {
      const firstLoad = toKb(routeMatch[3]);
      if (firstLoad !== null) {
        routes.push({ route: routeMatch[1], size: routeMatch[2], firstLoad });
      }
    }
  }
  if (routes.length === 0 || shared === null) return null;
  return { routes, shared };
}

type Budget = { allowanceKb?: number; sharedKb?: number; routes?: Record<string, number> };

function sectionBuild(args: Args): void {
  line('## 2. Production build output');
  line();
  const parsed = parseBuildLog(args.buildLog);
  if (!parsed) {
    line(
      `_no readable route table at ${args.buildLog}; run \`pnpm --filter @gap/web build\` first._`,
    );
    line();
  } else {
    const budget: Budget = existsSync(args.budget)
      ? (JSON.parse(readFileSync(args.budget, 'utf8')) as Budget)
      : {};
    const allowance = budget.allowanceKb ?? 0;
    const baselines = budget.routes ?? {};
    line(`build log: \`${args.buildLog}\``);
    line(`budget: \`${args.budget}\` (allowance ${allowance} kB over each baseline)`);
    line();
    row(['Measure', 'Value']);
    row(['routes in the table', parsed.routes.length]);
    row(['first-load JS shared by all', `${parsed.shared} kB`]);
    row(['budget for the shared chunk', budget.sharedKb ?? 'none']);
    line();
    line(`Heaviest routes by first-load JS (top ${Math.min(parsed.routes.length, 12)}):`);
    line();
    header(['route', 'route JS', 'first-load JS', 'limit', 'state']);
    const heaviest = [...parsed.routes].sort((a, b) => b.firstLoad - a.firstLoad).slice(0, 12);
    for (const r of heaviest) {
      const base = baselines[r.route];
      const limit = typeof base === 'number' ? base + allowance : null;
      const state = limit === null ? 'no baseline' : r.firstLoad > limit ? 'over' : 'within';
      row([r.route, r.size, `${r.firstLoad} kB`, limit === null ? '-' : `${limit} kB`, state]);
    }
    const over = parsed.routes.filter((r) => {
      const base = baselines[r.route];
      return typeof base === 'number' && r.firstLoad > base + allowance;
    });
    const missing = parsed.routes.filter((r) => typeof baselines[r.route] !== 'number');
    line();
    line(
      `Against \`bundle-budget.json\`: ${over.length} route(s) over their limit, ` +
        `${missing.length} route(s) with no baseline.`,
    );
    line();
  }

  const chunksDir = join(args.nextDir, 'static', 'chunks');
  if (!existsSync(chunksDir)) {
    line(`_no chunk folder at ${chunksDir}; the build output is not there._`);
    line();
    return;
  }
  const chunks: { file: string; bytes: number }[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.js$/.test(entry.name))
        chunks.push({ file: path.slice(args.nextDir.length + 1), bytes: statSync(path).size });
    }
  };
  walk(chunksDir);
  const totalJs = chunks.reduce((s, c) => s + c.bytes, 0);
  chunks.sort((a, b) => b.bytes - a.bytes);
  line(
    `client JavaScript on disk: ${chunks.length} chunks, ${int(totalJs)} B (${kb(totalJs)} KiB)`,
  );
  line();
  header(['chunk', 'raw KiB', 'gzip KiB']);
  for (const c of chunks.slice(0, 10)) {
    row([c.file, kb(c.bytes), kb(gzipSync(readFileSync(join(args.nextDir, c.file))).length)]);
  }
  line();

  const cssDir = join(args.nextDir, 'static', 'css');
  if (existsSync(cssDir)) {
    const css = readdirSync(cssDir)
      .filter((f) => f.endsWith('.css'))
      .map((f) => ({ file: f, bytes: statSync(join(cssDir, f)).size }))
      .sort((a, b) => b.bytes - a.bytes);
    header(['stylesheet', 'raw KiB', 'gzip KiB']);
    for (const c of css) {
      row([c.file, kb(c.bytes), kb(gzipSync(readFileSync(join(cssDir, c.file))).length)]);
    }
    line();
  }
}

/* -------------------------------------------------------------- lighthouse */

type LhrAudit = {
  id: string;
  score: number | null;
  displayValue?: string;
  numericValue?: number;
  details?: { items?: Record<string, unknown>[]; chains?: Record<string, unknown> };
};
type Lhr = {
  finalDisplayedUrl?: string;
  finalUrl?: string;
  fetchTime?: string;
  lighthouseVersion?: string;
  categories: { performance: { score: number | null } };
  audits: Record<string, LhrAudit>;
  configSettings?: { formFactor?: string; throttling?: { cpuSlowdownMultiplier?: number } };
};

/** The LHR embedded in an LHCI report page, as `window.__LIGHTHOUSE_JSON__ = {...}`. */
function lhrFromHtml(html: string): Lhr {
  const marker = 'window.__LIGHTHOUSE_JSON__';
  const at = html.indexOf(marker);
  if (at < 0) throw new Error('report page carries no embedded LHR');
  const start = html.indexOf('=', at) + 1;
  const end = html.indexOf('</script>', start);
  return JSON.parse(html.slice(start, end).trim().replace(/;$/, '')) as Lhr;
}

async function loadLhrs(args: Args): Promise<{ source: string; lhr: Lhr }[]> {
  const loaded: { source: string; lhr: Lhr }[] = [];
  for (const path of args.lhr) {
    loaded.push({ source: path, lhr: JSON.parse(readFileSync(path, 'utf8')) as Lhr });
  }
  for (const url of args.lhReport) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    loaded.push({ source: url, lhr: lhrFromHtml(await response.text()) });
  }
  return loaded;
}

function sectionLighthouse(args: Args, loaded: { source: string; lhr: Lhr }[]): void {
  line('## 3. Lighthouse baseline');
  line();
  if (loaded.length === 0) {
    line('_no Lighthouse input given; pass `--lh-report <url>` or `--lhr <file>`._');
    line();
    return;
  }
  for (const { source, lhr } of loaded) {
    const audits = lhr.audits;
    line(`### ${lhr.finalDisplayedUrl ?? lhr.finalUrl ?? source}`);
    line();
    line(`source: ${source}`);
    line();
    row(['Measure', 'Value']);
    row(['Lighthouse', lhr.lighthouseVersion ?? 'unknown']);
    row(['fetched', lhr.fetchTime ?? 'unknown']);
    row([
      'form',
      `${lhr.configSettings?.formFactor ?? 'unknown'}, CPU slowdown x${lhr.configSettings?.throttling?.cpuSlowdownMultiplier ?? '?'}`,
    ]);
    row(['performance score', lhr.categories.performance.score ?? 'none']);
    for (const id of [
      'first-contentful-paint',
      'largest-contentful-paint',
      'total-blocking-time',
      'cumulative-layout-shift',
      'speed-index',
      'total-byte-weight',
      'mainthread-work-breakdown',
      'bootup-time',
    ]) {
      row([id, audits[id]?.displayValue ?? '-']);
    }
    const requests = (audits['network-requests']?.details?.items ?? []) as {
      url: string;
      resourceType: string;
      transferSize: number;
      resourceSize: number;
      priority?: string;
    }[];
    row(['requests', requests.length]);
    line();

    const byType = new Map<string, { n: number; bytes: number }>();
    for (const r of requests) {
      const type = r.resourceType ?? 'unknown';
      const held = byType.get(type) ?? { n: 0, bytes: 0 };
      byType.set(type, { n: held.n + 1, bytes: held.bytes + (r.transferSize ?? 0) });
    }
    header(['type', 'requests', 'transfer KiB']);
    for (const [type, held] of [...byType].sort((a, b) => b[1].bytes - a[1].bytes)) {
      row([type, held.n, kb(held.bytes)]);
    }
    line();

    line(`Heaviest requests (top ${args.top}):`);
    line();
    header(['transfer KiB', 'type', 'priority', 'url']);
    for (const r of [...requests]
      .sort((a, b) => (b.transferSize ?? 0) - (a.transferSize ?? 0))
      .slice(0, args.top)) {
      row([
        kb(r.transferSize ?? 0),
        r.resourceType,
        r.priority ?? '-',
        r.url.replace(/^https?:\/\/[^/]+/, ''),
      ]);
    }
    line();

    const blocking = (audits['render-blocking-resources']?.details?.items ?? []) as {
      url: string;
      wastedMs?: number;
      totalBytes?: number;
    }[];
    line(
      `Render-blocking resources (${audits['render-blocking-resources']?.displayValue ?? 'none'}):`,
    );
    line();
    if (blocking.length === 0) {
      line('_none reported_');
    } else {
      header(['resource', 'wasted ms', 'KiB']);
      for (const b of blocking) {
        row([
          b.url.replace(/^https?:\/\/[^/]+/, ''),
          Math.round(b.wastedMs ?? 0),
          kb(b.totalBytes ?? 0),
        ]);
      }
    }
    line();

    const lcpNode = (audits['largest-contentful-paint-element']?.details?.items ?? [])[0] as
      { items?: { node?: { selector?: string; snippet?: string } }[] } | undefined;
    const lcpPhases = (audits['largest-contentful-paint-element']?.details?.items ?? [])[1] as
      { items?: { phase?: string; timing?: number; percent?: string }[] } | undefined;
    line('Largest Contentful Paint:');
    line();
    row(['Measure', 'Value']);
    row(['element', lcpNode?.items?.[0]?.node?.selector ?? 'not reported']);
    for (const phase of lcpPhases?.items ?? []) {
      row([
        `${phase.phase ?? 'phase'}`,
        `${Math.round(phase.timing ?? 0)} ms (${phase.percent ?? '?'})`,
      ]);
    }
    line();

    const lcpUrl = /src="([^"]+)"/.exec(lcpNode?.items?.[0]?.node?.snippet ?? '')?.[1];
    const lcpRequest = requests.find((r) => lcpUrl && r.url === lcpUrl);
    if (lcpRequest) {
      line(
        `The LCP element's own file is ${kb(lcpRequest.transferSize)} KiB on the wire ` +
          `(${int(lcpRequest.resourceSize)} B raw). Page weight: ${audits['total-byte-weight']?.displayValue ?? 'not reported'}.`,
      );
      line();
    }

    const mainthread = (audits['mainthread-work-breakdown']?.details?.items ?? []) as {
      groupLabel?: string;
      duration?: number;
    }[];
    header(['main-thread group', 'ms']);
    for (const m of mainthread) row([m.groupLabel ?? '-', int(m.duration ?? 0)]);
    row(['long tasks', audits['long-tasks']?.displayValue ?? '-']);
    line();

    const imageOpportunities = [
      ['modern-image-formats', 'a modern format (AVIF/WebP)'],
      ['uses-responsive-images', 'serving the file at its drawn size'],
    ] as const;
    header(['image opportunity', 'estimated saving']);
    for (const [id, label] of imageOpportunities) {
      row([label, audits[id]?.displayValue || 'no estimate']);
    }
    line();
    for (const id of ['legacy-javascript', 'unused-css-rules', 'duplicated-javascript']) {
      line(`- ${id}: ${audits[id]?.displayValue || 'no estimate'}`);
    }
    line();
  }
}

/* ------------------------------------------------------------------- main */

function sectionCritical(args: Args, loaded: { source: string; lhr: Lhr }[]): void {
  line('## 4. What is in front of first paint');
  line();
  if (loaded.length === 0) {
    line('_needs a Lighthouse input; see section 3._');
    line();
    return;
  }
  for (const { lhr } of loaded) {
    const requests = (lhr.audits['network-requests']?.details?.items ?? []) as {
      url: string;
      resourceType: string;
      transferSize: number;
      priority?: string;
    }[];
    const path = lhr.finalDisplayedUrl ?? lhr.finalUrl ?? 'page';
    line(`### ${path}`);
    line();
    const styles = requests.filter((r) => r.resourceType === 'Stylesheet');
    const fonts = requests.filter((r) => r.resourceType === 'Font');
    const scripts = requests.filter((r) => r.resourceType === 'Script');
    const sum = (rows: { transferSize: number }[]): string =>
      kb(rows.reduce((s, r) => s + (r.transferSize ?? 0), 0));
    row(['Kind', 'Count', 'Transfer KiB']);
    row(['stylesheets', styles.length, sum(styles)]);
    row(['fonts', fonts.length, sum(fonts)]);
    row(['scripts', scripts.length, sum(scripts)]);
    line();
    for (const f of fonts) {
      line(`- font \`${f.url.replace(/^https?:\/\/[^/]+/, '')}\` ${kb(f.transferSize ?? 0)} KiB`);
    }
    line();
  }
  const baselinePath = args.baseline;
  line(
    `Phase 9 baseline report (\`${baselinePath}\`): ${existsSync(baselinePath) ? 'present, see above' : 'not on this branch'}`,
  );
  line();
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  line('# perf-analyze output');
  line();
  line(`generated: ${new Date().toISOString()}`);
  line();
  sectionImages(args);
  sectionBuild(args);
  const loaded = await loadLhrs(args);
  sectionLighthouse(args, loaded);
  sectionCritical(args, loaded);
  const text = `${out.join('\n')}\n`;
  process.stdout.write(text);
  if (args.out) {
    writeFileSync(args.out, text);
    process.stderr.write(`wrote ${basename(args.out)}\n`);
  }
}

await main();
