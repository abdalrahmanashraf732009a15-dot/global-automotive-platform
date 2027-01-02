import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { isDisplayed, type DisplayState } from './image-display';

/**
 * Direct-URL gate for the withheld public image groups.
 *
 * Pages already refuse these pictures through `isDisplayed`, but the files
 * sit under `public/`, so anyone holding the URL could download a withheld
 * picture (and the AI-render manifest) straight from the filesystem.
 * `next.config.ts` rewrites these three prefixes here with `beforeFiles`,
 * and this module answers from the same display record the pages use:
 * not displayed, no record, or an unreadable state all answer 404.
 */
const GROUPS: { prefix: string[]; assetId: string }[] = [
  { prefix: ['images', 'sections'], assetId: 'img-home-section-cards' },
  { prefix: ['images', 'vehicles', 'ai'], assetId: 'img-vehicle-ai-renders' },
  { prefix: ['images', 'maps'], assetId: 'map-world-ne-110m' },
];

const FILE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|webp|avif|svg|json)$/i;
const TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

export type PublicImagePath = { assetId: string; segments: string[] };

/** The gated file a path names, or null for any other shape. */
export function publicImageFromPath(segments: readonly string[]): PublicImagePath | null {
  for (const group of GROUPS) {
    if (segments.length < group.prefix.length + 1 || segments.length > group.prefix.length + 2)
      continue;
    if (!group.prefix.every((part, i) => segments[i] === part)) continue;
    const rest = segments.slice(group.prefix.length);
    if (rest.length === 2 && !/^(?:840|1680)$/.test(rest[0])) return null;
    const file = rest[rest.length - 1];
    if (!FILE.test(file) || file.includes('..')) return null;
    /* The map group is exactly one named file, not a folder gate. */
    if (group.assetId === 'map-world-ne-110m' && file !== 'world-ne-110m.svg') return null;
    return { assetId: group.assetId, segments: [...segments] };
  }
  return null;
}

export type PublicImageResult = { status: number; headers: Headers; body: Uint8Array | null };

function refusal(): PublicImageResult {
  return { status: 404, headers: new Headers({ 'cache-control': 'no-store' }), body: null };
}

export async function servePublicImage(
  request: { method: string; headers: { get(name: string): string | null } },
  segments: readonly string[],
  deps: { readState: () => Promise<DisplayState>; publicDir?: string },
): Promise<PublicImageResult> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return {
      status: 405,
      headers: new Headers({ allow: 'GET, HEAD', 'cache-control': 'no-store' }),
      body: null,
    };
  }
  const path = publicImageFromPath(segments);
  if (!path) return refusal();
  const state = await deps.readState().catch(() => ({}) as DisplayState);
  if (!isDisplayed(state, path.assetId)) return refusal();
  let bytes: Buffer;
  try {
    bytes = await readFile(join(deps.publicDir ?? join(process.cwd(), 'public'), ...path.segments));
  } catch {
    return refusal();
  }
  const etag = `"${createHash('sha256').update(bytes).digest('base64url').slice(0, 27)}"`;
  const headers = new Headers({
    'cache-control': 'public, max-age=0, s-maxage=0, must-revalidate',
    etag,
    'content-type':
      TYPES[extname(path.segments[path.segments.length - 1]).toLowerCase()] ??
      'application/octet-stream',
    'content-length': String(bytes.byteLength),
    'x-content-type-options': 'nosniff',
  });
  const ifNoneMatch = request.headers.get('if-none-match');
  if (ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch === '*')) {
    return { status: 304, headers, body: null };
  }
  return { status: 200, headers, body: request.method === 'HEAD' ? null : bytes };
}
