import { BadRequestException } from '@nestjs/common';

/**
 * External photo links are rendered in other people's browsers (the buyer
 * page and, before approval, the reviewer's admin page), so a dealer- or
 * user-supplied link must never point a browser at a private address.
 * Only plain http(s) URLs with a public host are accepted: no credentials,
 * no localhost/internal names, and no non-public IP literals. IP literals
 * are parsed numerically because URL normalisation rewrites forms such as
 * [::ffff:127.0.0.1] to [::ffff:7f00:1], which string-prefix checks miss.
 * A public hostname that resolves privately (DNS rebinding) cannot be
 * settled here; reviewer verification remains the second gate.
 */
export function assertPublicExternalPhotoUrl(raw: string): void {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw bad();
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw bad();
  if (url.username || url.password) throw bad();
  /* Default ports normalise away in URL parsing, so any surviving port
     is non-standard: a photo link must not aim a buyer's or reviewer's
     browser at some other service on a public host. */
  if (url.port) throw bad();
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.lan') ||
    host.endsWith('.home') ||
    host.endsWith('.corp') ||
    (!host.includes(':') && !host.includes('.'))
  )
    throw bad();
  if (isNonPublicIpLiteral(host)) throw bad();
}

function bad(): BadRequestException {
  return new BadRequestException({
    code: 'EXTERNAL_PHOTO_URL_NOT_PUBLIC',
    message: 'external photo links must be http(s) URLs on a public host',
  });
}

function isNonPublicIpv4(parts: number[]): boolean {
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255))
    return true;
  const [a, b, c] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  );
}

function parseIpv6(host: string): number[] | null {
  let h = host.replace(/^\[|\]$/g, '');
  const zone = h.indexOf('%');
  if (zone >= 0) h = h.slice(0, zone);
  if (!h.includes(':')) return null;
  const halves = h.split('::');
  if (halves.length > 2) return [];
  const parseSide = (side: string): number[] | null => {
    if (side === '') return [];
    const out: number[] = [];
    const pieces = side.split(':');
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i];
      if (piece.includes('.')) {
        if (i !== pieces.length - 1) return null;
        const v4 = piece.split('.').map(Number);
        if (v4.length !== 4 || v4.some((n) => !Number.isInteger(n) || n < 0 || n > 255))
          return null;
        out.push((v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(piece)) return null;
        out.push(parseInt(piece, 16));
      }
    }
    return out;
  };
  const left = parseSide(halves[0]);
  const right = halves.length === 2 ? parseSide(halves[1]) : [];
  if (!left || !right) return [];
  if (halves.length === 1) return left.length === 8 ? left : [];
  const missing = 8 - left.length - right.length;
  if (missing < 1) return [];
  return [...left, ...Array(missing).fill(0), ...right];
}

function embeddedIpv4(groups: number[], start: number): number[] {
  return [
    groups[start] >> 8,
    groups[start] & 0xff,
    groups[start + 1] >> 8,
    groups[start + 1] & 0xff,
  ];
}

function isNonPublicIpLiteral(host: string): boolean {
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (v4) return isNonPublicIpv4(v4.slice(1).map(Number));
  if (!host.includes(':')) return false;
  const g = parseIpv6(host);
  if (!g || g.length !== 8) return true;
  const firstFiveZero = g.slice(0, 5).every((n) => n === 0);
  if (firstFiveZero && (g[5] === 0 || g[5] === 0xffff)) return isNonPublicIpv4(embeddedIpv4(g, 6));
  if (g[0] === 0x0064 && g[1] === 0xff9b && g.slice(2, 6).every((n) => n === 0))
    return isNonPublicIpv4(embeddedIpv4(g, 6));
  // IPv4-translated ::ffff:0:0/96 and local-use NAT64 64:ff9b:1::/48 embed
  // an IPv4 address just like mapped/NAT64 forms above.
  if (g.slice(0, 4).every((n) => n === 0) && g[4] === 0xffff && g[5] === 0)
    return isNonPublicIpv4(embeddedIpv4(g, 6));
  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0x0001)
    // RFC 8215 /48: the IPv4 address is split across bits 48-63 and
    // 72-87 (the u octet at bits 64-71 is reserved), not the last 32 bits.
    return isNonPublicIpv4([g[3] >> 8, g[3] & 0xff, g[4] & 0xff, g[5] >> 8]);
  if (g[0] === 0x2002) return isNonPublicIpv4(embeddedIpv4(g, 1));
  return (
    g.every((n) => n === 0) ||
    (g.slice(0, 7).every((n) => n === 0) && g[7] === 1) ||
    (g[0] & 0xfe00) === 0xfc00 ||
    (g[0] & 0xffc0) === 0xfe80 ||
    (g[0] & 0xffc0) === 0xfec0 ||
    (g[0] & 0xff00) === 0xff00 ||
    (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) ||
    (g[0] === 0x2001 && g[1] === 0x0db8) ||
    (g[0] === 0x2001 && g[1] === 0x0002 && g[2] === 0) ||
    (g[0] === 0x2001 && g[1] === 0x0000)
  );
}
