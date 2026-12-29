import { NextResponse } from 'next/server';
import { readCarsGateFacts } from '@/lib/cars-gate-db';
import { serveCarsPicture } from '@/lib/cars-serve';

/**
 * The gate every catalogue picture now passes through.
 *
 * `/cars/*` is a folder in `public`, and Next serves a public file from the
 * filesystem before any page or route can refuse it — so the picture a page had
 * already stopped showing was still one GET away at its own URL. `next.config.ts`
 * rewrites `/cars/:path*` here with a `beforeFiles` rewrite, which the framework
 * applies before public files, and this handler answers from the record.
 *
 * Node runtime, because the record is read from Postgres (`pg`) and the file from the
 * deployment's own `public/cars`; neither exists in the edge runtime. Every request is
 * dynamic: a cached verdict is a verdict that can be wrong the moment a picture is
 * withheld.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(request: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  const result = await serveCarsPicture(request, path, { readFacts: readCarsGateFacts });
  // `serveCarsPicture` hands back a `Uint8Array<ArrayBufferLike>`; `BodyInit` in the
  // DOM types takes `Uint8Array<ArrayBuffer>`. The bytes are the same buffer either
  // way - this is the type, not the response, and nothing here rewrites it.
  return new NextResponse(result.body as BodyInit, {
    status: result.status,
    headers: result.headers,
  });
}

export async function HEAD(request: Request, ctx: Ctx) {
  return GET(request, ctx);
}
