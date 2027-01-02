/* One gate for every cited source document URL.
 *
 * A source URL is stored in the catalogue (data_sources, asset_licenses,
 * generations.source_url, converted batch files) and shown to reviewers, so
 * it must be a public https document: never a signed URL whose query or
 * fragment carries a credential that would leak into the database and the
 * converted file, and never a loopback/private address that only resolves
 * on the importer's machine.
 */
const SENSITIVE_NAME =
  /(^key$|^sig$|^sign$|^pwd$|^bearer$|^private$|^hmac$|^hdnea$|^hdacl$|^akamai[-_]?token$|access[-_]?key|token|secret|password|passphrase|credential|signature|signing|encryption|api[-_]?key|private[-_]?key|auth|session|jwt|^policy$|key-pair-id|^expires$|^x-amz-|^x-goog-)/i;
const INTERNAL_TLDS = new Set([
  'localhost',
  'local',
  'internal',
  'intranet',
  'corp',
  'lan',
  'home',
  'localdomain',
  'invalid',
  'test',
  'example',
]);

function isPrivateV4(a, b, c) {
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 0 && c === 2) || // TEST-NET-1 documentation
    (a === 198 && b === 51 && c === 100) || // TEST-NET-2
    (a === 203 && b === 0 && c === 113) || // TEST-NET-3
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 240
  );
}

/** Expand an IPv6 literal (brackets as URL.hostname keeps them) to 8 groups. */
function ipv6Groups(host) {
  let text = host.replace(/^\[|\]$/g, '');
  const v4Tail = /(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
  if (v4Tail) {
    const [a, b, c, d] = v4Tail.slice(1).map(Number);
    if ([a, b, c, d].some((n) => n > 255)) return null;
    text =
      text.slice(0, v4Tail.index) + ((a << 8) | b).toString(16) + ':' + ((c << 8) | d).toString(16);
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const parse = (part) =>
    part === ''
      ? []
      : part.split(':').map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  const left = parse(halves[0]);
  const right = halves.length === 2 ? parse(halves[1]) : [];
  if ([...left, ...right].some((g) => Number.isNaN(g))) return null;
  if (halves.length === 1) return left.length === 8 ? left : null;
  if (left.length + right.length > 7) return null;
  return [...left, ...Array(8 - left.length - right.length).fill(0), ...right];
}

function isPrivateHost(hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.home.arpa'))
    return true;
  if (host.includes(':')) {
    const g = ipv6Groups(host);
    if (!g) return true; // unparseable literal: fail closed
    const embeddedV4 = () => isPrivateV4(g[6] >> 8, g[6] & 0xff, g[7] >> 8);
    return (
      g.every((n) => n === 0) || // :: unspecified
      (g.slice(0, 7).every((n) => n === 0) && g[7] === 1) || // ::1 loopback
      (g[0] & 0xfe00) === 0xfc00 || // fc00::/7 unique-local
      (g[0] & 0xffc0) === 0xfec0 || // fec0::/10 site-local (deprecated)
      (g[0] === 0x0100 && (g[1] & 0xffc0) === 0) || // 100::/64 discard-only
      (g.slice(0, 6).every((n) => n === 0) && embeddedV4()) || // ::a.b.c.d compatible
      (g.slice(0, 5).every((n) => n === 0) && g[5] === 0 && embeddedV4()) ||
      (g.slice(0, 4).every((n) => n === 0) && g[4] === 0xffff && g[5] === 0 && embeddedV4()) || // translated
      (g[0] & 0xffc0) === 0xfe80 || // fe80::/10 link-local
      (g[0] & 0xff00) === 0xff00 || // ff00::/8 multicast
      (g[0] === 0x2001 && g[1] === 0x0db8) || // documentation
      (g.slice(0, 5).every((n) => n === 0) && g[5] === 0xffff && embeddedV4()) || // mapped v4
      (g[0] === 0x0064 && g[1] === 0xff9b && g.slice(2, 6).every((n) => n === 0) && embeddedV4()) || // NAT64 well-known
      (g[0] === 0x0064 &&
        g[1] === 0xff9b &&
        g[2] === 0x0001 &&
        isPrivateV4(g[3] >> 8, g[3] & 0xff, g[5] >> 8)) || // NAT64 local-use embeds v4 in groups 3/5
      (g[0] === 0x2002 && isPrivateV4(g[1] >> 8, g[1] & 0xff, g[2] >> 8)) // 6to4 embeds v4
    );
  }
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!v4) return false;
  const [a, b, c] = [Number(v4[1]), Number(v4[2]), Number(v4[3])];
  return isPrivateV4(a, b, c);
}

function isPublicHostShape(hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (host.includes(':')) return !isPrivateHost(host);
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return !isPrivateHost(host);
  const labels = host.split('.');
  if (labels.length < 2) return false;
  if (labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return false;
  const tld = labels.at(-1);
  return /^[a-z]{2,63}$/.test(tld) && !INTERNAL_TLDS.has(tld);
}

/** True only for a public https URL carrying no credential-shaped parameter. */
export function isPublicHttpsSourceUrl(value) {
  if (typeof value !== 'string' || !value.trim() || /\s/.test(value.trim())) return false;
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return false;
  if (!isPublicHostShape(url.hostname)) return false;
  /* Some servers split parameters on ';' too, so a credential after one
     must refuse exactly like one after '&'. */
  const paramNames = (raw) =>
    raw
      .split(/[&;]/)
      .map((pair) => pair.split('=')[0])
      .filter(Boolean)
      .map((name) => {
        try {
          return decodeURIComponent(name.replace(/\+/g, ' '));
        } catch {
          return name;
        }
      });
  const rawParams = [url.search.replace(/^\?/, ''), url.hash.replace(/^#/, '')];
  if (rawParams.flatMap(paramNames).some((param) => SENSITIVE_NAME.test(param))) return false;
  /* A credential-shaped VALUE is a credential whatever the parameter is
     called: ?x=<JWT> leaks exactly like /<JWT> in the path. */
  const paramValues = rawParams.flatMap((raw) =>
    raw
      .split(/[&;]/)
      .map((pair) => pair.split('=').slice(1).join('='))
      .filter(Boolean)
      .map((value) => {
        try {
          return decodeURIComponent(value.replace(/\+/g, ' '));
        } catch {
          return value;
        }
      }),
  );
  if (
    paramValues.some((value) => /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value))
  )
    return false;
  /* imgix/Akamai-style signatures ride under innocent names: ?s=<sha256>,
     ?hash=<hex>, ?code=<hex>. A long hex value under those names is a
     signature, not a document parameter. */
  const paramPairs = rawParams.flatMap((raw) =>
    raw
      .split(/[&;]/)
      .map((pair) => pair.split('='))
      .filter((parts) => parts.length > 1)
      .map(([name, ...rest]) => [name.toLowerCase(), rest.join('=')]),
  );
  if (
    paramPairs.some(
      ([name, value]) =>
        ['s', 'hash', 'code'].includes(name) && /^[0-9a-f]{32,}$/i.test(value.trim()),
    )
  )
    return false;
  /* A nested URL/path in a parameter value is the same leak one level
     down: ?redirect=https://127.0.0.1/admin, ?next=/sig/<value> and
     ?x=Bearer <JWT> must refuse like their top-level spellings. */
  const nestedBad = (value) => {
    const text = value.trim();
    if (/\bBearer\s+eyJ[A-Za-z0-9_-]+\./i.test(text)) return true;
    const nested = text.match(/(?:https?:)?\/\/[^\s"'<>]+/i)?.[0];
    if (nested && !isPublicHttpsSourceUrl(nested.replace(/^\/\//, 'https://'))) return true;
    if (text.startsWith('/')) {
      const parts = text.split(/[/?#]/).filter(Boolean);
      if (parts.some((part) => SENSITIVE_NAME.test(part.split('=')[0]))) return true;
    }
    /* A relative nested value is the same leak without the slash:
       ?next=127.0.0.1/admin and ?next=token/<value> refuse like their
       absolute spellings. */
    const relParts = text.split(/[/?#]/).filter(Boolean);
    if (relParts.length > 1) {
      if (isPrivateHost(relParts[0])) return true;
      if (relParts.some((part) => SENSITIVE_NAME.test(part.split('=')[0]))) return true;
    }
    return false;
  };
  if (paramValues.some(nestedBad)) return false;
  /* A fragment that is itself a path («#/sig/<value>») carries credential
     segments exactly like the pathname does. */
  const fragment = url.hash.replace(/^#/, '');
  if (
    fragment.startsWith('/') &&
    fragment
      .split('/')
      .filter(Boolean)
      .some((segment) => SENSITIVE_NAME.test(segment.split('=')[0]))
  )
    return false;
  /* A credential can ride in the path itself («/token/<value>»,
     «/download;signature=<value>», a JWT segment); storing that URL leaks
     it exactly like a signed query would. */
  let pathname = url.pathname;
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    return false;
  }
  const segments = pathname.split('/').filter(Boolean);
  return !segments.some(
    (segment) =>
      SENSITIVE_NAME.test(segment) ||
      segment.split(';').some((part) => SENSITIVE_NAME.test(part.split('=')[0])) ||
      /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(segment),
  );
}

/** Every http(s) URL embedded in a free-text evidence quote must pass the same gate. */
export function evidenceUrlsArePublic(value) {
  if (value == null) return true;
  if (typeof value !== 'string') return false;
  /* Any scheme, not only http(s): ftp://127.0.0.1/admin in an evidence
     quote is the same internal address wearing another scheme, and a bare
     private IP/host is not made public by lacking one. */
  const urls = value.match(/[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi) ?? [];
  if (!urls.every((url) => isPublicHttpsSourceUrl(url.replace(/[),.;]+$/, '')))) return false;
  /* Protocol-relative and bare host/path spellings carry the same signed
     URL without a scheme: //host/spec?token=… and host/token/… must pass
     the same gate as https://host/… . */
  /* Two-label hosts count too («toyota.com/spec?token=…» is the same signed
     leak as the www spelling), with an optional port. */
  const bareUrls =
    value.match(
      /(?<![A-Za-z0-9.-])((?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?::\d+)?(?:[/?#][^\s"'<>]*)?)/gi,
    ) ?? [];
  for (const raw of bareUrls) {
    const candidate = raw.replace(/[),.;]+$/, '');
    if (urls.some((url) => url.includes(candidate.replace(/^\/\//, '')))) continue;
    if (!isPublicHttpsSourceUrl(`https://${candidate.replace(/^\/\//, '')}`)) return false;
  }
  const bare = value.match(/\b\d{1,3}(?:\.\d{1,3}){3}(?:\/[^\s"'<>]*)?/g) ?? [];
  if (bare.some((ip) => isPrivateHost(ip.split('/')[0]))) return false;
  /* Shorthand inet_aton forms of private ranges («127.1», «192.168.1»)
     and bare IPv6 literals are the same internal address without a scheme. */
  /* A path/port must follow: «10.1 sec» is a measured acceleration in an
     evidence quote, not the shorthand address 10.1. */
  const shorthand =
    value.match(
      /\b(?:0|10|127)\.\d{1,3}(?:\.\d{1,3})?(?:\/[^\s"'<>]*|\?[^\s"'<>]*|:\d{2,5}(?:\/[^\s"'<>]*)?)/g,
    ) ?? [];
  if (shorthand.length) return false;
  if (
    /\b(?:192\.168|172\.(?:1[6-9]|2\d|3[01])|169\.254)\.\d{1,3}(?:\/[^\s"'<>]*|\?[^\s"'<>]*|:\d{2,5}(?:\/[^\s"'<>]*)?)/.test(
      value,
    )
  )
    return false;
  const bareV6 = value.match(/\[[0-9a-fA-F:]+\](?::\d+)?(?:\/[^\s"'<>]*)?/g) ?? [];
  if (bareV6.some((ip) => isPrivateHost(ip.split('/')[0].replace(/:\d+$/, '')))) return false;
  const unbracketedV6 =
    value.match(/(?:^|[\s"'(])((?:[0-9a-fA-F]{0,4}:){2,}[0-9a-fA-F]{0,4})(?=$|[\s"'<>)\/,.;])/g) ??
    [];
  if (
    unbracketedV6.some((match) => {
      const host = match.replace(/^[\s"'(]/, '');
      return /[a-fA-F]/.test(host) || host.includes('::') ? isPrivateHost(host) : false;
    })
  )
    return false;
  if (/\b(?:localhost|[a-z0-9-]+\.(?:local|internal|intranet|corp|lan|home))\b/i.test(value))
    return false;
  /* Bare spellings that carry the same internal/credential address without
     a scheme or dotted host: userinfo, a fully percent-encoded signed
     path, an IPv6 zone id, inet_aton numeric/hex IPv4, a scheme with a
     single-label host, and single-label internal hosts. */
  if (/\b[^\s/:@]+:[^\s/@]+@[a-z0-9.-]+(?:\/|$|\s)/i.test(value)) return false;
  if (/%2f/i.test(value) && /%3f[^\s]*?(?:token|signature|secret|key)%3d/i.test(value))
    return false;
  if (/\b[0-9a-f]{0,4}(?::[0-9a-f]{0,4}){2,}%(?:25)?[a-z0-9_-]+/i.test(value)) return false;
  if (/\b(?:0x[0-9a-f]{6,8}|\d{9,10}|0[0-7]{8,})(?:\/[^\s"'<>]*)?(?=$|[\s"'<>)\],.;])/i.test(value))
    return false;
  if (/\b(?:postgres|postgresql|mysql|redis|mongodb|ftp|ssh):[^\s/]+\//i.test(value)) return false;
  if (/\b(?:intranet|metadata|localhost|postgres|mysql|redis)(?::\d+)?\//i.test(value))
    return false;
  return true;
}
