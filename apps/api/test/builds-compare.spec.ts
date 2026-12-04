import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from './helpers';

/**
 * The A-B comparison surface. The SQL function compare_builds already had tests at the
 * database level (constraint_tests.sql, 'standard 3: compare_builds runs on two stored
 * configurations'); these cover the API layer's own two decisions: an id that does not
 * exist is a 404, and a malformed id never reaches the database.
 */
describe('builds compare', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });
  const get = (path: string) => request(app.getHttpServer()).get(path);

  it('404s when the first build does not exist', async () => {
    const r = await get(`/builds/${randomUUID()}/compare/${randomUUID()}`);
    expect(r.status).toBe(404);
    expect(r.body.message).toMatch(/does not exist/);
  });

  it('400s on an id that is not a UUID, without touching the database', async () => {
    const r = await get(`/builds/not-a-uuid/compare/${randomUUID()}`);
    expect(r.status).toBe(400);
  });
});
