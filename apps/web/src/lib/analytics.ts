/**
 * Phase K browser collector.
 *
 * What it sends: the event name, a per-event random id, the event time, the locale,
 * the route *template* ('/cars/[id]', never a query string), a random per-tab session
 * id, and the event's closed set of properties (counts, booleans, catalogue slugs).
 *
 * What it never sends: the page URL with its query string, anything typed into a
 * field, the search text, the email, the account id, the IP (the browser cannot help
 * sending a connection IP, but the API never stores it), or the user agent.
 *
 * Storage: one random id in sessionStorage, cleared when the tab closes. No cookie,
 * no localStorage, no cross-site identifier. Do Not Track and Global Privacy Control
 * both switch collection off, and NEXT_PUBLIC_ANALYTICS_DISABLED=1 switches it off
 * for a whole build.
 *
 * Behaviour on a slow or broken network: events are batched and sent with
 * `sendBeacon` when the page is going away and `fetch(keepalive)` otherwise. A failed
 * send is dropped, never retried in a loop: measurement must never cost the visitor
 * a request storm or a janky page.
 */

export type TrackProps = Record<string, string | number | boolean>;

type Payload = {
  name: string;
  eventId: string;
  occurredAt: string;
  locale: string;
  route: string;
  sessionId: string;
  props: TrackProps;
};

type Transport = (body: string) => void;

export const SESSION_KEY = 'gap_an_sid';
export const ENDPOINT = '/api/analytics/events';
export const MAX_BATCH = 20;
const FLUSH_DELAY_MS = 1200;
const MAX_ROUTE_LENGTH = 64;

let queue: Payload[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let listening = false;
let sentOnce = new Set<string>();
let transport: Transport | null = null;

/** The browser globals, read lazily so this module is inert on the server and in tests. */
function win(): (Window & typeof globalThis) | null {
  const w = (globalThis as { window?: unknown }).window;
  return w && typeof w === 'object' ? (w as Window & typeof globalThis) : null;
}

function nav(): Navigator | null {
  const n = (globalThis as { navigator?: unknown }).navigator;
  return n && typeof n === 'object' ? (n as Navigator) : null;
}

/** A visitor who asked not to be measured is not measured. */
export function trackingAllowed(): boolean {
  if (process.env.NEXT_PUBLIC_ANALYTICS_DISABLED === '1') return false;
  if (!win()) return false;
  const n = nav() as (Navigator & { globalPrivacyControl?: boolean }) | null;
  if (n?.doNotTrack === '1') return false;
  if (n?.globalPrivacyControl === true) return false;
  return true;
}

function randomId(): string | null {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  if (c && typeof c.getRandomValues === 'function') {
    const bytes = c.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return null;
}

/** The per-tab session id. sessionStorage only: it dies with the tab. */
export function sessionId(): string | null {
  const w = win();
  if (!w) return null;
  try {
    const stored = w.sessionStorage.getItem(SESSION_KEY);
    if (stored && /^[A-Za-z0-9_-]{16,64}$/.test(stored)) return stored;
    const fresh = randomId();
    if (!fresh) return null;
    w.sessionStorage.setItem(SESSION_KEY, fresh);
    return fresh;
  } catch {
    // Storage disabled (private mode, a blocked origin): collect nothing rather than
    // fall back to something that would identify the visitor.
    return null;
  }
}

/**
 * Path with ids replaced: '/ar/cars/8b0c...' -> '/ar/cars/[id]'. The query string is
 * dropped. An over-long path becomes '/' so a crafted URL cannot smuggle text in.
 */
export function routeTemplate(pathname: string): string {
  const parts = pathname
    .split('?')[0]
    .split('/')
    .filter((p) => p.length > 0)
    .map((p) =>
      /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d{1,12})$/i.test(p)
        ? '[id]'
        : p,
    );
  const route = `/${parts.join('/')}`;
  return route.length > MAX_ROUTE_LENGTH ? '/' : route;
}

function currentRoute(): string {
  const w = win();
  return w ? routeTemplate(w.location.pathname) : '/';
}

function currentLocale(): string {
  const w = win();
  const lang = w?.document?.documentElement?.lang ?? '';
  return lang.toLowerCase().startsWith('ar') ? 'ar' : 'en';
}

function defaultTransport(body: string, useBeacon: boolean): void {
  const n = nav();
  if (useBeacon && n && typeof n.sendBeacon === 'function') {
    try {
      const blob = new Blob([body], { type: 'application/json' });
      if (n.sendBeacon(ENDPOINT, blob)) return;
    } catch {
      /* fall through to fetch */
    }
  }
  const f = (globalThis as { fetch?: typeof fetch }).fetch;
  if (!f) return;
  void f(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
    cache: 'no-store',
  }).catch(() => {
    /* dropped on purpose: measurement never retries in a loop */
  });
}

function send(body: string, useBeacon: boolean): void {
  if (transport) transport(body);
  else defaultTransport(body, useBeacon);
}

/**
 * Sends what is queued now. The timer path uses `fetch(keepalive)` so the request is a
 * normal one a test (and a proxy log) can read; the page-hide path uses `sendBeacon`,
 * which is the only thing a browser reliably delivers while the page is going away.
 */
export function flush(useBeacon = false): void {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  if (queue.length === 0) return;
  const batch = queue.slice(0, MAX_BATCH);
  queue = queue.slice(batch.length);
  send(JSON.stringify({ events: batch }), useBeacon);
  if (queue.length > 0) flush(useBeacon);
}

function listen(): void {
  if (listening) return;
  const w = win();
  if (!w || typeof w.addEventListener !== 'function') return;
  listening = true;
  const onHide = () => {
    if (w.document?.visibilityState === 'hidden') flush(true);
  };
  w.addEventListener('pagehide', () => flush(true));
  w.document?.addEventListener?.('visibilitychange', onHide);
}

/**
 * Records one event.
 *
 * `once` makes the event fire at most once per page load for that key: React's
 * development double-invocation and a re-render must not double count a page view.
 * Navigating back to the same page is a new page load, and counts again.
 */
export function track(name: string, props: TrackProps = {}, options: { once?: string } = {}): void {
  if (!trackingAllowed()) return;
  if (options.once) {
    const key = `${name}:${options.once}`;
    if (sentOnce.has(key)) return;
    sentOnce.add(key);
  }
  const sid = sessionId();
  if (!sid) return;
  const eventId = randomId();
  if (!eventId) return;
  queue.push({
    name,
    eventId,
    occurredAt: new Date().toISOString(),
    locale: currentLocale(),
    route: currentRoute(),
    sessionId: sid,
    props,
  });
  listen();
  if (queue.length >= MAX_BATCH) {
    flush();
    return;
  }
  if (timer === null) {
    timer = setTimeout(() => {
      timer = null;
      flush();
    }, FLUSH_DELAY_MS);
  }
}

/** Test hooks. Nothing in the app calls these. */
export const __test = {
  reset(sender?: Transport): void {
    queue = [];
    sentOnce = new Set<string>();
    listening = false;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    transport = sender ?? null;
  },
  queued(): Payload[] {
    return queue.slice();
  },
};
