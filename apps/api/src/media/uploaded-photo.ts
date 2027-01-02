/**
 * Canonical recognition of our own uploaded-photo URLs.
 *
 * Upload endpoints return API-relative paths, but a client can spell the
 * same stored file several ways: through the web proxy (`/api/...`), as an
 * absolute URL on any host, with a query string, or percent-encoded. Storage
 * locks and external-link classification must recognise every spelling, or
 * temporary local disk can be adopted through the back door while upload is
 * hard-closed in production.
 */
export interface UploadedPhotoRef {
  kind: 'parts' | 'community';
  owner: string;
  name: string;
}

const PART_RE =
  /^(?:\/api(?:\/v1)?)?\/part-offers\/photos\/parts\/([\w-]+)\/([\w-]+\.(?:jpg|png|webp))\/?$/i;
const COMMUNITY_RE =
  /^(?:\/api(?:\/v1)?)?\/community\/photos\/community\/([\w-]+)\/([\w-]+\.(?:jpg|png|webp))\/?$/i;

function pathnameOf(url: string): string {
  const trimmed = url.trim();
  let pathname: string;
  try {
    pathname = new URL(trimmed, 'https://vision.invalid').pathname;
  } catch {
    pathname = trimmed.split(/[?#]/, 1)[0] ?? trimmed;
  }
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

export function uploadedPhotoRef(url: string | null | undefined): UploadedPhotoRef | null {
  if (!url) return null;
  const pathname = pathnameOf(url);
  const part = PART_RE.exec(pathname);
  if (part) return { kind: 'parts', owner: part[1], name: part[2] };
  const community = COMMUNITY_RE.exec(pathname);
  if (community) return { kind: 'community', owner: community[1], name: community[2] };
  return null;
}

export function isUploadedPhoto(
  url: string | null | undefined,
  kind?: UploadedPhotoRef['kind'],
): boolean {
  const ref = uploadedPhotoRef(url);
  return ref !== null && (kind === undefined || ref.kind === kind);
}

export function canonicalUploadedPhotoUrl(ref: UploadedPhotoRef): string {
  return ref.kind === 'parts'
    ? `/part-offers/photos/parts/${ref.owner}/${ref.name}`
    : `/community/photos/community/${ref.owner}/${ref.name}`;
}
