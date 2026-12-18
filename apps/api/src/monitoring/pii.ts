/**
 * Removing personal data from anything written to a log line or sent to an
 * error tracker.
 *
 * The API's own log lines are built to exclude personal data in the first
 * place (no request bodies, no query strings, no cookies). This is the second
 * layer, for the text the API does not control: a thrown error's message, a
 * database error carrying a value, a stack line quoting an argument. It
 * rewrites what it recognises and leaves the rest, because a scrubber that
 * silently deletes everything would hide the error it is reporting.
 *
 * What it recognises: e-mail addresses, bearer tokens, JWTs, database URLs
 * with credentials, secret-looking query parameters, IPv4 addresses, card-like
 * 16-digit numbers and phone numbers written with an international prefix.
 * What it deliberately does not touch: ids, timestamps and counts, which is
 * most of what makes a report useful, and trace identifiers (see TRACE_ID_KEYS
 * below), which are random technical ids that belong to no person.
 */

const RULES: ReadonlyArray<{ pattern: RegExp; replace: string }> = [
  // Credentials in a connection string, before anything else can split them.
  { pattern: /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]*:[^\s"'<>]*@[^\s"'<>]+/gi, replace: '[url]' },
  { pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]+/g, replace: 'Bearer [token]' },
  { pattern: /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g, replace: '[jwt]' },
  { pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, replace: '[email]' },
  {
    pattern:
      /([?&](?:token|access_token|refresh_token|key|api_key|sig|signature|password|secret)=)[^&\s"'#]+/gi,
    replace: '$1[redacted]',
  },
  { pattern: /\b\d{1,3}(?:\.\d{1,3}){3}\b/g, replace: '[ip]' },
  // 16 digits in four groups, or as one run: never a slice of a longer id.
  { pattern: /(?<![\d-])(?:\d{4}[ -]?){3}\d{4}(?![\d-])/g, replace: '[card]' },
  { pattern: /\+\d{1,3}[ -]?\d{2,4}[ -]?\d{3,4}[ -]?\d{3,4}\b/g, replace: '[phone]' },
];

/** Field names whose value is never worth reporting, whatever it contains. */
const SECRET_KEYS = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'authorization',
  'cookie',
  'set-cookie',
  'token',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'secret',
  'apikey',
  'api_key',
  'email',
  'phone',
  'body',
  'req',
  'res',
]);

/**
 * Field names that carry a trace identifier rather than personal data.
 *
 * A W3C span id is 16 hex characters and a trace id is 32, so a span id whose
 * characters all come out as digits is indistinguishable from a 16-digit card
 * number: the card rule above rewrote it to [card] on its way to the error
 * tracker, about once in 1900 spans, which silently broke the link between a
 * report and its trace. A trace id is random and belongs to no person, so
 * redacting it protects nobody and costs the trace.
 *
 * The exemption is deliberately narrow: it applies only to a value held under
 * one of these field names whose value is itself shaped like a trace id. Every
 * other string in the event is still scrubbed, including a value under these
 * names that is not trace-id shaped.
 */
const TRACE_ID_KEYS = new Set([
  'trace_id',
  'traceid',
  'span_id',
  'spanid',
  'parent_span_id',
  'parentspanid',
]);

const TRACE_ID_VALUE = /^(?:[0-9a-f]{16}|[0-9a-f]{32})$/i;

export function scrubText(input: string): string {
  let out = input;
  for (const rule of RULES) out = out.replace(rule.pattern, rule.replace);
  return out;
}

const MAX_DEPTH = 6;
const MAX_STRING = 2000;

/**
 * Scrubs strings inside a structure, and drops the value of a key that names a
 * secret. Depth and length are capped: an error report is a summary, not a
 * copy of the request.
 */
export function scrubDeep(value: unknown, depth = 0, fieldName?: string): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (fieldName !== undefined && TRACE_ID_KEYS.has(fieldName) && TRACE_ID_VALUE.test(value))
      return value;
    return scrubText(value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value);
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'function' || typeof value === 'symbol') return '[function]';
  if (depth >= MAX_DEPTH) return '[depth-limit]';
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => scrubDeep(v, depth + 1));
  if (value instanceof Error)
    return { name: value.name, message: scrubText(value.message), stack: scrubStack(value.stack) };
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      const name = key.toLowerCase();
      out[key] = SECRET_KEYS.has(name) ? '[redacted]' : scrubDeep(inner, depth + 1, name);
    }
    return out;
  }
  return '[unknown]';
}

/** A stack without the arguments a frame may quote. */
export function scrubStack(stack: string | undefined): string | undefined {
  if (!stack) return undefined;
  return stack
    .split('\n')
    .map((line) => scrubText(line))
    .join('\n');
}
