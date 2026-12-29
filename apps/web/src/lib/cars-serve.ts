import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { assetIdForFile } from './car-photos';
import { carsFileFromPath, gateCarsFile, type CarsGateFacts } from './cars-gate';

/**
 * The `/cars/*` gate, as a request in and a response out.
 *
 * It lives here rather than in the route file so the same code can be driven by a
 * plain HTTP server in the tests: a picture served, then the same URL refused once the
 * record says so, without a Next build and without a database. The route handler is a
 * thin wrapper that hands the request over and turns the result into a `NextResponse`.
 *
 * The response is the whole answer to "may this file be reached":
 *
 *  - 404 with `no-store` and no body for every refusal. Not 403, not a page saying the
 *    file is withheld, and no reason in a header: a refusal must not tell the reader
 *    that the file exists.
 *  - 200 with the file's own bytes, its type, its length and an ETag computed from the
 *    bytes. `max-age=0` and `must-revalidate` keep a copy from outliving the record:
 *    a withheld picture stops being served on the next request, and a browser that
 *    holds a copy has to ask again rather than answer from its cache. `s-maxage=0`
 *    says the same to a shared cache, so the CDN does not hold a copy the gate can no
 *    longer refuse.
 *  - 304 when the caller already has those bytes, so the revalidation costs a header
 *    exchange and not the picture.
 */

export type CarsServeDeps = {
  /** Reads the record and the image rows for a file; `readCarsGateFacts` in production. */
  readFacts: (recordId: string | null, file: string) => Promise<CarsGateFacts>;
};

export type CarsServeResult = {
  status: number;
  headers: Headers;
  body: Uint8Array | null;
};

const TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
};

/* No caching of a refusal, and no caching of the answer beyond a revalidation: see the
   note at the top of this file for why the picture is not allowed to sit in a cache. */
const REFUSED = 'no-store';
const SERVED = 'public, max-age=0, s-maxage=0, must-revalidate';

function refusal(): CarsServeResult {
  return { status: 404, headers: new Headers({ 'cache-control': REFUSED }), body: null };
}

export async function serveCarsPicture(
  request: { method: string; headers: { get(name: string): string | null } },
  segments: readonly string[],
  deps: CarsServeDeps,
): Promise<CarsServeResult> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return {
      status: 405,
      headers: new Headers({ allow: 'GET, HEAD', 'cache-control': REFUSED }),
      body: null,
    };
  }
  const path = carsFileFromPath(segments);
  if (!path) return refusal();

  const facts = await deps.readFacts(assetIdForFile(path.file), path.file);
  if (!gateCarsFile(facts).serve) return refusal();

  let bytes: Buffer;
  try {
    bytes = await readFile(join(process.cwd(), 'public', 'cars', path.dir, path.file));
  } catch {
    /* A file the map lists but the disk does not hold, or a deployment that cannot read
       it: refused rather than served, the same direction as every other branch. */
    return refusal();
  }

  const etag = `"${createHash('sha256').update(bytes).digest('base64url').slice(0, 27)}"`;
  const headers = new Headers({
    'cache-control': SERVED,
    etag,
    'content-type': TYPES[extname(path.file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': String(bytes.byteLength),
    'x-content-type-options': 'nosniff',
  });

  /* A conditional request that already holds these bytes gets the header back and no
     body. `*` matches any current copy, which is what a cache sending it means. */
  const ifNoneMatch = request.headers.get('if-none-match');
  if (ifNoneMatch && (ifNoneMatch === etag || ifNoneMatch === '*')) {
    return { status: 304, headers, body: null };
  }

  return { status: 200, headers, body: request.method === 'HEAD' ? null : bytes };
}
