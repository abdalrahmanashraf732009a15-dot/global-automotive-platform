import { NextResponse } from 'next/server';
import { displayState } from '@/lib/image-display-db';
import { servePublicImage } from '@/lib/public-images-gate';

/**
 * Gate for the withheld public image groups (section cards, AI renders,
 * the world map). `next.config.ts` rewrites those prefixes here with
 * `beforeFiles`, so a withheld file is not downloadable at its own URL.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(request: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  const result = await servePublicImage(request, path, { readState: displayState });
  return new NextResponse(result.body as BodyInit, {
    status: result.status,
    headers: result.headers,
  });
}

export async function HEAD(request: Request, ctx: Ctx) {
  return GET(request, ctx);
}
