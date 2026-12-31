import { NextResponse } from 'next/server';
import { garageProxy } from '@/lib/garage-proxy';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Ctx = { params: Promise<{ id: string }> };

/** PATCH/DELETE /api/garage/vehicles/:id -> the same on the API. The id is
 *  shape-checked here so this handler can never reach another resource. */
async function proxy(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ code: 'NOT_FOUND' }, { status: 404 });
  return garageProxy(req, `/garage/vehicles/${id}`);
}

export async function PATCH(req: Request, ctx: Ctx) {
  return proxy(req, ctx);
}

export async function DELETE(req: Request, ctx: Ctx) {
  return proxy(req, ctx);
}
