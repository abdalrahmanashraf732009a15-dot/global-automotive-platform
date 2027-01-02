import { garageProxy } from '@/lib/garage-proxy';

/** GET /api/garage -> GET /garage (the caller's own overview). */
export async function GET(req: Request) {
  return garageProxy(req, '/garage');
}
