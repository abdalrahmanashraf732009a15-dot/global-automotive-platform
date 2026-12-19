import { NextResponse } from 'next/server';
import { acceptedCatalogueModels } from '@/lib/3d/catalogue';

/**
 * The catalogue's 3D rows, read-only (phase 01).
 *
 * Only rows the gate accepted leave this route, and only the fields a page needs: the LOD
 * URLs, the geometry facts and the credit the licence requires. Pending, rejected and
 * unread rows stay out. No auth: everything here is public catalogue data, and the handler
 * cannot write anything.
 */
export const dynamic = 'force-dynamic';

export function GET() {
  const models = acceptedCatalogueModels();
  return NextResponse.json(
    { count: models.length, models },
    { headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' } },
  );
}
