/**
 * Reads a brand's Egyptian catalogue page and turns it into two things the rest of the
 * pipeline can hold to account: a snapshot of the page text, and the list of model names the
 * page prints.
 *
 * Two rules govern the fetch:
 *
 *   - robots.txt is read before the page. A `Disallow` that covers the path means the page is
 *     not read at all, and the brand is reported as refused rather than fetched "just once".
 *     A robots.txt that cannot be read is a refusal too: the repository's dataset rules say a
 *     site whose robots cannot be read is left out.
 *   - one request per page, one page at a time, with a user agent that says what this is.
 *
 * The page text is kept verbatim under `--- page text ---` so a row's evidence line can be
 * re-checked offline, months later, without the network. `transport` in the header says how
 * the page arrived: `direct-http` for this module's own fetch, `agent-fetch` for a page read
 * through the agent's fetch tool when the site refused the direct client (a WAF answering
 * 403 to this network). The text is the page either way; only the route differs, and the
 * snapshot says which.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const USER_AGENT =
  'VISION-catalogue-bot/1.0 (+https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform; one request per page, models layer only)';

export interface RobotsDecision {
  allowed: boolean;
  reason: string;
}

export interface FetchedPage {
  url: string;
  status: number;
  html: string;
  transport: 'direct-http' | 'agent-fetch';
}

export interface PageLink {
  text: string;
  href: string;
}

export interface PageText {
  title: string;
  text: string;
  headings: { level: number; text: string; line: string }[];
  links: PageLink[];
}

/**
 * `*` is any run of characters and a trailing `$` anchors the end, as the robots.txt
 * specification defines them. A pattern with neither is a prefix match.
 */
export function robotsPatternMatches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const source = body
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${source}${anchored ? '$' : ''}`).test(path);
}

/** The shortest robots.txt reader that still says no: `*` groups, Allow/Disallow prefixes. */
export function robotsAllows(robotsTxt: string, path: string, ua = USER_AGENT): RobotsDecision {
  const lines = robotsTxt.split(/\r?\n/);
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let current: { agents: string[]; rules: { allow: boolean; path: string }[] } | null = null;
  let lastWasAgent = false;
  for (const raw of lines) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const [keyRaw, ...rest] = line.split(':');
    const key = keyRaw.trim().toLowerCase();
    const value = rest.join(':').trim();
    if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    if ((key === 'allow' || key === 'disallow') && current) {
      if (value) current.rules.push({ allow: key === 'allow', path: value });
      lastWasAgent = false;
    }
  }

  const token = ua.toLowerCase().split('/')[0];
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && token.includes(a)));
  const applicable = mine.length ? mine : groups.filter((g) => g.agents.includes('*'));
  if (!applicable.length)
    return { allowed: true, reason: 'robots.txt names no group for this agent' };

  const rules = applicable.flatMap((g) => g.rules).filter((r) => r.path !== '/');
  let winner: { allow: boolean; path: string } | null = null;
  for (const rule of rules) {
    if (!robotsPatternMatches(rule.path, path)) continue;
    if (!winner || rule.path.length > winner.path.length) winner = rule;
  }
  if (!winner) return { allowed: true, reason: 'no Disallow rule matches this path' };
  return {
    allowed: winner.allow,
    reason: `${winner.allow ? 'Allow' : 'Disallow'} ${winner.path} matches ${path}`,
  };
}

export async function fetchRobots(url: string): Promise<{ text: string | null; error?: string }> {
  const origin = new URL(url).origin;
  try {
    const response = await fetch(`${origin}/robots.txt`, {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(20_000),
      redirect: 'follow',
    });
    if (response.status === 404) return { text: '' };
    if (!response.ok) return { text: null, error: `robots.txt answered ${response.status}` };
    return { text: await response.text() };
  } catch (error) {
    return { text: null, error: `robots.txt unreachable: ${(error as Error).message}` };
  }
}

export async function fetchPage(url: string): Promise<FetchedPage> {
  const response = await fetch(url, {
    headers: {
      'user-agent': USER_AGENT,
      accept: 'text/html,application/xhtml+xml',
      'accept-language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(30_000),
    redirect: 'follow',
  });
  return {
    url: response.url || url,
    status: response.status,
    html: await response.text(),
    transport: 'direct-http',
  };
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '\u2019',
  lsquo: '\u2018',
  ldquo: '\u201c',
  rdquo: '\u201d',
  ndash: '\u2013',
  mdash: '\u2014',
  hellip: '\u2026',
  middot: '\u00b7',
};

export function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole);
}

function stripTags(value: string): string {
  return decodeEntities(value.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * HTML to the plain text a snapshot holds. Headings keep a `#`-prefix so an evidence line can
 * say the name was a heading and at what level; everything else becomes one line per block,
 * with list items and table cells kept on their own lines so a name in a spec table survives.
 */
export function htmlToText(html: string): PageText {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? stripTags(titleMatch[1]) : '';

  const links: PageLink[] = [];
  const withoutLinks = html.replace(
    /<a\b([^>]*)>([\s\S]*?)<\/a>/gi,
    (whole, attrs: string, inner: string) => {
      const href = /href\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
      const text = stripTags(inner);
      if (href && text) links.push({ text, href });
      return ` ${text} `;
    },
  );

  const body = withoutLinks
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|section|article|header|footer|main|h[1-6]|ul|ol|table)>/gi, '\n')
    .replace(/<(h[1-6])[^>]*>/gi, '\n@@HEAD$1@@ ')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<t[dh][^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const headings: { level: number; text: string; line: string }[] = [];
  const lines: string[] = [];
  for (const rawLine of body.split('\n')) {
    const decoded = decodeEntities(rawLine)
      .replace(/[ \t\u00a0]+/g, ' ')
      .trim();
    if (!decoded) continue;
    const head = /^@@HEAD(h[1-6])@@\s*(.*)$/.exec(decoded);
    if (head) {
      const level = Number(head[1].slice(1));
      const text = head[2].trim();
      if (!text) continue;
      const line = `${'#'.repeat(Math.min(level, 3))} ${text}`;
      headings.push({ level, text, line });
      lines.push(line);
      continue;
    }
    lines.push(decoded);
  }

  return { title, text: lines.join('\n'), headings, links };
}

export function snapshotText(page: {
  url: string;
  retrievedAt: string;
  title: string;
  transport: string;
  text: string;
}): string {
  return [
    `# url: ${page.url}`,
    `# retrieved_at: ${page.retrievedAt}`,
    `# page_title: ${page.title}`,
    `# transport: ${page.transport}`,
    '--- page text ---',
    page.text,
    '',
  ].join('\n');
}

export function writeSnapshot(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf8');
}

const NAV_WORDS = new Set(
  [
    'home',
    'models',
    'model',
    'cars',
    'car',
    'vehicles',
    'vehicle',
    'range',
    'our vehicles',
    'our range',
    'all models',
    'explore',
    'discover',
    'learn more',
    'read more',
    'find a dealer',
    'book a test drive',
    'test drive',
    'contact us',
    'about us',
    'offers',
    'finance',
    'services',
    'owners',
    'news',
    'menu',
    'search',
    'book now',
    'configure',
    'build',
    'brochure',
    'compare',
    'next',
    'previous',
    'back',
    'view all',
    'see all',
    'show all',
    'en',
    'ar',
    'عربي',
    'english',
  ].map((w) => w.toLowerCase()),
);

const MODEL_PATH = /(\/models?\/|\/cars?\/|\/vehicles?\/|\/range\/|\/model\/|\/car\/)/i;

export interface Candidate {
  name: string;
  kind: 'page_heading' | 'page_line' | 'page_title';
  evidence: string;
  from: string;
}

/**
 * The names a page might be printing, for a person to choose from. Nothing here decides what a
 * model is: it proposes headings, model-page link texts and the page title, and the selection
 * that ends up in `data/egypt/models/` is a reviewed file, gated by `validate.ts`.
 */
export function extractCandidates(page: PageText, brand: string, url: string): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  const brandLower = brand.toLowerCase();
  const push = (name: string, kind: Candidate['kind'], evidence: string) => {
    const cleaned = name.replace(/\s+/g, ' ').trim();
    if (!cleaned || cleaned.length > 60) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    if (NAV_WORDS.has(key)) return;
    if (key === brandLower) return;
    if (/^[\d\s.,-]+$/.test(cleaned)) return;
    seen.add(key);
    out.push({ name: cleaned, kind, evidence, from: url });
  };

  for (const heading of page.headings) {
    // A level-1 heading is the page's own title on most sites, and repeating the title as a
    // candidate helps nobody; a level-1 heading that is not the title is a model name on the
    // sites that mark their range cards up as h1 (Haval, Bestune).
    if (heading.level === 1 && heading.text.trim() === page.title.trim()) continue;
    push(heading.text, 'page_heading', heading.line);
  }
  for (const link of page.links) {
    if (!MODEL_PATH.test(link.href)) continue;
    push(link.text, 'page_line', link.text);
  }
  if (page.title) push(page.title, 'page_title', page.title);
  return out;
}
