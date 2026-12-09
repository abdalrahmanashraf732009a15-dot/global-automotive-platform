import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from './helpers';

// Owner decision 2026-12-08: public sign-up stays off until the email provider is set up and a
// real send has been tested, and password recovery ships in its own change. Until then nobody
// can create an account over HTTP; accounts are made by an admin (docs/ops/create-admin-user.md).
describe('public registration is closed', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it.each(['/auth/register', '/auth/signup', '/users', '/users/register', '/register'])(
    'POST %s creates nothing',
    async (path) => {
      const res = await request(app.getHttpServer())
        .post(path)
        .send({ email: 'new-person@example.test', password: 'a-long-enough-password-1' });
      expect([401, 404]).toContain(res.status);
    },
  );
});
