import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp, v1 } from './helpers';

/**
 * The hidden surfaces (order 060 WP57).
 *
 * The store and the dealer directory are kept in this build and switched off, so
 * their addresses answer 410 Gone: the surface exists, is deliberately not available,
 * and is not a 404 that would say the address was never ours. The service centres and
 * the general contact form stay on, and nothing else is affected.
 */
describe('The store and the dealer directory are hidden, not deleted', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });

  const GET = (path: string) => request(app.getHttpServer()).get(path);

  it('every store address answers 410', async () => {
    for (const path of ['/cart', '/checkout', '/orders', '/payments']) {
      const res = await GET(path).expect(410);
      expect(res.body.code).toBe('FEATURE_HIDDEN');
      expect(res.body.message).toContain(path);
    }
  });

  it('a nested store address answers 410 too', async () => {
    await GET('/cart/items').expect(410);
    await GET('/orders/2026').expect(410);
  });

  it('the dealer directory answers 410', async () => {
    const res = await GET('/dealers').expect(410);
    expect(res.body.code).toBe('FEATURE_HIDDEN');
  });

  it('a write to a hidden surface is refused the same way', async () => {
    const res = await request(app.getHttpServer()).post('/cart').send({ vehicleId: 'x' });
    expect(res.status).toBe(410);
    expect(res.body.code).toBe('FEATURE_HIDDEN');
  });

  it('a path that only starts with the same letters is not a hidden surface', async () => {
    // /cartography is not /cart: the match is a whole path segment, and this address
    // was never ours, so it is an ordinary 404.
    expect((await GET('/cartography')).status).toBe(404);
  });

  it('the service centres stay open', async () => {
    // No API route serves the workshop directory in this build (the web page reads
    // its records directly), so 404 is the expected answer here; what matters is
    // that it is not the 410 the hidden surfaces give.
    expect((await GET('/workshops')).status).not.toBe(410);
  });

  it('the general contact form stays open', async () => {
    const res = await request(app.getHttpServer()).post(v1('/contact')).send({});
    // 400 is the form's own validation answering, which proves the route is mounted.
    expect(res.status).toBe(400);
    expect(res.status).not.toBe(410);
  });

  it('the catalogue and the search are untouched', async () => {
    expect((await GET(v1('/vehicles'))).status).toBe(200);
    expect((await GET(v1('/search?q=honda'))).status).toBe(200);
  });

  it('the flag decides: with FEATURE_STORE=true the store addresses are no longer refused here', async () => {
    process.env.FEATURE_STORE = 'true';
    try {
      // The store module in this build is an empty shell, so the address is a plain
      // 404 once the gate lets it through. The point is that the 410 is gone.
      expect((await GET('/cart')).status).not.toBe(410);
      // The dealer flag is separate.
      expect((await GET('/dealers')).status).toBe(410);
    } finally {
      delete process.env.FEATURE_STORE;
    }
  });

  it('the flag decides for the dealer directory on its own', async () => {
    process.env.FEATURE_DEALERS = 'true';
    try {
      expect((await GET('/dealers')).status).not.toBe(410);
      expect((await GET('/cart')).status).toBe(410);
    } finally {
      delete process.env.FEATURE_DEALERS;
    }
  });
});
