import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { cookieValue, createApp, createUser, pool, v1 } from './helpers';

const PW = 'test-password-fake-000';
let ipCounter = 0;
const fwd = () => `10.11.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

/** Session plumbing around the two tokens: what each one is good for, and what it is not. */
describe('auth session tokens', () => {
  let app: INestApplication;
  const p = pool();

  beforeAll(async () => {
    app = await createApp();
    await createUser(p, 'j8-session@example.test', PW, { role: 'user' });
  }, 120_000);
  afterAll(async () => {
    await p.end();
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const login = () =>
    http()
      .post(v1('/auth/login'))
      .set('X-Forwarded-For', fwd())
      .send({ email: 'j8-session@example.test', password: PW });

  it('a refresh token is not accepted where an access token is required', async () => {
    const res = await login().expect(200);
    const rt = cookieValue(res.headers['set-cookie'] as unknown as string[], 'gap_rt') as string;
    expect(rt).toBeTruthy();
    const me = await http()
      .get(v1('/users/me'))
      .set('Authorization', `Bearer ${rt}`)
      .set('X-Forwarded-For', fwd())
      .expect(401);
    expect(me.body.code).toBe('INVALID_TOKEN');
  });

  it('an access token signed with another secret is rejected', async () => {
    const forged = new JwtService({ secret: 'not-the-configured-secret-0123456789abcdef' }).sign({
      sub: '00000000-0000-4000-8000-000000000000',
      roles: ['admin'],
    });
    const res = await http()
      .get(v1('/users/me'))
      .set('Authorization', `Bearer ${forged}`)
      .set('X-Forwarded-For', fwd())
      .expect(401);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });

  it('refresh rotates the token and re-issues the same hardened cookie', async () => {
    const first = await login().expect(200);
    const rt = cookieValue(first.headers['set-cookie'] as unknown as string[], 'gap_rt') as string;
    const refreshed = await http()
      .post(v1('/auth/refresh'))
      .set('Cookie', `gap_rt=${rt}`)
      .set('X-Forwarded-For', fwd())
      .expect(200);
    const next = cookieValue(
      refreshed.headers['set-cookie'] as unknown as string[],
      'gap_rt',
    ) as string;
    expect(next).toBeTruthy();
    expect(next).not.toBe(rt);
    expect(typeof refreshed.body.access).toBe('string');
    const cookie = ([] as string[])
      .concat(refreshed.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('gap_rt=')) as string;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/i);
  });

  it('logout with a cookie this server never issued is still a 204 and changes nothing', async () => {
    await http()
      .post(v1('/auth/logout'))
      .set('Cookie', 'gap_rt=never-issued-token-0123456789')
      .set('X-Forwarded-For', fwd())
      .expect(204);
    // the session created here still works afterwards: a stranger's cookie cannot log anyone out
    const res = await login().expect(200);
    const rt = cookieValue(res.headers['set-cookie'] as unknown as string[], 'gap_rt') as string;
    await http()
      .post(v1('/auth/refresh'))
      .set('Cookie', `gap_rt=${rt}`)
      .set('X-Forwarded-For', fwd())
      .expect(200);
  });

  it('logout with the pre-rotation token revokes the rotated successor too', async () => {
    const first = await login().expect(200);
    const rt = cookieValue(first.headers['set-cookie'] as unknown as string[], 'gap_rt') as string;
    const refreshed = await http()
      .post(v1('/auth/refresh'))
      .set('Cookie', `gap_rt=${rt}`)
      .set('X-Forwarded-For', fwd())
      .expect(200);
    const next = cookieValue(
      refreshed.headers['set-cookie'] as unknown as string[],
      'gap_rt',
    ) as string;
    await http()
      .post(v1('/auth/logout'))
      .set('Cookie', `gap_rt=${rt}`)
      .set('X-Forwarded-For', fwd())
      .expect(204);
    await http()
      .post(v1('/auth/refresh'))
      .set('Cookie', `gap_rt=${next}`)
      .set('X-Forwarded-For', fwd())
      .expect(401);
  });

  it('login refuses fields the contract does not define', async () => {
    const res = await http()
      .post(v1('/auth/login'))
      .set('X-Forwarded-For', fwd())
      .send({ email: 'j8-session@example.test', password: PW, role: 'admin' })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });
});
