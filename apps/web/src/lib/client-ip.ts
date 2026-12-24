/**
 * The visitor's address, as the platform reports it, for forwarding to the API.
 *
 * The API rate limits the contact form per client. Its route handler runs on the
 * server, so without this header every visitor would reach the API from the web
 * server's own address and share one bucket: one person could spend another person's
 * allowance, and the limit would stop nobody.
 *
 * `x-forwarded-for` is a list a client can also write to, so it is not trusted as a
 * whole: the leftmost entry is the original client by convention and is the only value
 * forwarded, and a value that is not an address is dropped rather than passed on. When
 * the platform gives `x-real-ip`, that is used instead — it is set by the proxy that
 * terminated the connection.
 *
 * Returns null when nothing trustworthy is present, in which case no header is sent and
 * the API falls back to the socket address (one bucket for the web server, which is the
 * pre-WP15 behaviour rather than a wrong per-client one).
 */
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const IPV6 = /^[0-9a-f]{0,4}(:[0-9a-f]{0,4}){2,7}$/i;

export function isAddress(value: string): boolean {
  const v = value.trim();
  const v4 = IPV4.exec(v);
  if (v4) return v4.slice(1).every((octet) => Number(octet) <= 255);
  return IPV6.test(v) && v.includes(':');
}

export function clientAddress(headers: { get(name: string): string | null }): string | null {
  const real = headers.get('x-real-ip')?.trim();
  if (real && isAddress(real)) return real;
  const forwarded = headers.get('x-forwarded-for');
  if (!forwarded) return null;
  for (const entry of forwarded.split(',')) {
    const candidate = entry.trim();
    if (isAddress(candidate)) return candidate;
  }
  return null;
}
