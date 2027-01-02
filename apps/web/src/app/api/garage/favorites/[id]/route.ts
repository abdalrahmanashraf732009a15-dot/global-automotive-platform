import { NextResponse } from 'next/server';
import { garageProxy } from '@/lib/garage-proxy';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Ctx = { params: Promise<{ id: string }> };

/** DELETE /api/garage/favorites/:id -> DELETE /garage/favorites/:id
 *  (idempotent, owner-scoped on the API). The id is shape-checked
 *  here so this handler can never reach another resource. */
export async function DELETE(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ code: 'NOT_FOUND' }, { status: 404 });
  return garageProxy(req, `/garage/favorites/${id}`);
}
