import { publicRegistrationOpen, surfaceOpen } from '@/lib/surface-flags';

/* Per-request surface state for static/ISR pages: the layout and the car
   page must not bake a preview build's open registration/garage doors into
   HTML a production deployment then serves. This reads the same flags the
   server gates use, answers only booleans, and is never cached. */
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(
    { registrationOpen: publicRegistrationOpen(), garageOpen: surfaceOpen('garage') },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
