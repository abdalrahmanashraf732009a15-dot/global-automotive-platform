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
 * most of what makes a report useful.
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
export function scrubDeep(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string')
    return scrubText(value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value);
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
      out[key] = SECRET_KEYS.has(key.toLowerCase()) ? '[redacted]' : scrubDeep(inner, depth + 1);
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
