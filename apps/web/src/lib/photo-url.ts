/**
 * Uploaded-photo URLs, one spelling everywhere.
 *
 * The API stores what its upload endpoints returned — an API-relative path
 * (`/part-offers/photos/parts/<dealer>/<name>` for a dealer part photo,
 * `/community/photos/community/<user>/<name>` for a community photo). The
 * browser can neither display nor delete that spelling: both go through the
 * same-origin proxies (`/api/part-offers/photos/…`, `/api/community/photos/…`),
 * which attach the session and let the API check ownership on delete.
 * Anything that is not one of our uploads (a dealer's external photo URL)
 * passes through untouched and is never offered a file-delete.
 */
export interface UploadedPhotoRef {
  kind: 'parts' | 'community';
  owner: string;
  name: string;
  /** Same-origin proxy URL: GET displays it, DELETE removes the file. */
  proxyUrl: string;
}

const PART_RE =
  /^(?:\/api(?:\/v1)?)?\/part-offers\/photos\/parts\/([\w-]+)\/([\w-]+\.(?:jpg|png|webp))\/?$/i;
const COMMUNITY_RE =
  /^(?:\/api(?:\/v1)?)?\/community\/photos\/community\/([\w-]+)\/([\w-]+\.(?:jpg|png|webp))\/?$/i;

function pathnameOf(url: string): string {
  let pathname: string;
  try {
    pathname = new URL(url.trim(), 'https://vision.invalid').pathname;
  } catch {
    pathname = url.trim().split(/[?#]/, 1)[0] ?? url.trim();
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
  if (part)
    return {
      kind: 'parts',
      owner: part[1],
      name: part[2],
      proxyUrl: `/api/part-offers/photos/parts/${part[1]}/${part[2]}`,
    };
  const community = COMMUNITY_RE.exec(pathname);
  if (community)
    return {
      kind: 'community',
      owner: community[1],
      name: community[2],
      proxyUrl: `/api/community/photos/community/${community[1]}/${community[2]}`,
    };
  return null;
}

/** What an <img> should load: our uploads via the proxy, the rest as stored. */
export function photoDisplayUrl(url: string): string {
  return uploadedPhotoRef(url)?.proxyUrl ?? url;
}
