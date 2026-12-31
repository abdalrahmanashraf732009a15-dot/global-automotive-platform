import { garageProxy } from '@/lib/garage-proxy';

/** POST /api/garage/vehicles -> POST /garage/vehicles (add a catalogue car). */
export async function POST(req: Request) {
  return garageProxy(req, '/garage/vehicles');
}
