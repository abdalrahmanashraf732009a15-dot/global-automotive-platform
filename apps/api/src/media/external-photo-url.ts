import { BadRequestException } from '@nestjs/common';

/**
 * External photo links are rendered in other people's browsers (the buyer
 * page and, before approval, the reviewer's admin page), so a dealer- or
 * user-supplied link must never point a browser at a private address.
 * Only plain http(s) URLs with a public host are accepted: no credentials,
 * no localhost, and no private/loopback/link-local IP literals. A public
 * hostname that resolves privately (DNS rebinding) cannot be settled here;
 * the reviewer's external-photo verification remains the second gate.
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
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local'))
    throw bad();
  if (isPrivateIpLiteral(host)) throw bad();
}

function bad(): BadRequestException {
  return new BadRequestException({
    code: 'EXTERNAL_PHOTO_URL_NOT_PUBLIC',
    message: 'external photo links must be http(s) URLs on a public host',
  });
}

function isPrivateIpLiteral(host: string): boolean {
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if ([a, b, Number(v4[3]), Number(v4[4])].some((n) => n > 255)) return true;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  if (host.includes(':')) {
    const h = host.replace(/^\[|\]$/g, '');
    return (
      h === '::1' ||
      h === '::' ||
      h.startsWith('fe8') ||
      h.startsWith('fe9') ||
      h.startsWith('fea') ||
      h.startsWith('feb') ||
      h.startsWith('fc') ||
      h.startsWith('fd') ||
      h.startsWith('::ffff:127.') ||
      h.startsWith('::ffff:10.') ||
      h.startsWith('::ffff:192.168.')
    );
  }
  return false;
}
