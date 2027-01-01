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
  /(^key$|^sig$|token|secret|password|credential|signature|api[-_]?key|auth|session|jwt|^policy$|key-pair-id|^expires$|^x-amz-|^x-goog-)/i;

function isPrivateHost(hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.home.arpa'))
    return true;
  if (host === '::1' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd'))
    return host.includes(':');
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!v4) return false;
  const [a, b] = [Number(v4[1]), Number(v4[2])];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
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
  if (isPrivateHost(url.hostname)) return false;
  const fragmentParams = new URLSearchParams(url.hash.replace(/^#/, ''));
  return ![...url.searchParams.keys(), ...fragmentParams.keys()].some((param) =>
    SENSITIVE_NAME.test(param),
  );
}

/** Every http(s) URL embedded in a free-text evidence quote must pass the same gate. */
export function evidenceUrlsArePublic(value) {
  if (typeof value !== 'string') return true;
  const urls = value.match(/https?:\/\/[^\s"'<>]+/gi) ?? [];
  return urls.every((url) => isPublicHttpsSourceUrl(url.replace(/[),.;]+$/, '')));
}
