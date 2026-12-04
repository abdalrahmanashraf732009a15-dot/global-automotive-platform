import { INestApplication } from '@nestjs/common';
import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import request from 'supertest';
import sharp from 'sharp';
import { buildOpenApi } from '../src/app.setup';
import { cookieValue, createApp, createUser, pool } from './helpers';

/**
 * Stage 03 (J7): contract tests. Every documented route in
 * docs/api/openapi.json is exercised and its response validated against the
 * documented schema, and the committed OpenAPI file must match the code
 * exactly (regenerate with: pnpm --filter @gap/api openapi).
 */

const PW = 'contract-s5sA8T6tr6YEoK7n';
const DOC_PATH = resolve(__dirname, '../../../docs/api/openapi.json');

function png(): Promise<Buffer> {
  return sharp({
    create: { width: 64, height: 64, channels: 3, background: { r: 30, g: 90, b: 200 } },
  })
    .png()
    .toBuffer();
}
const PDF = () => Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

// Rewrite local $refs so they resolve into the registered document.
function rewriteRefs(schema: unknown): unknown {
  return JSON.parse(JSON.stringify(schema).replace(/"#\//g, '"doc#/'));
}

describe('API contract vs docs/api/openapi.json', () => {
  let app: INestApplication;
  let db: Pool;
  let adminTok: string;
  let userTok: string;
  let userId: string;
  let postId: string;
  const committed = JSON.parse(readFileSync(DOC_PATH, 'utf8')) as {
    paths: Record<string, Record<string, { responses?: Record<string, unknown> }>>;
  };
  const ajv = new Ajv({ strict: false, allErrors: true });
  ajv.addSchema(committed, 'doc');
  const covered = new Set<string>();

  beforeAll(async () => {
    app = await createApp();
    db = pool();
    await createUser(db, 'j7-admin@example.test', PW, { role: 'admin' });
    await createUser(db, 'j7-moderator@example.test', PW, { role: 'moderator' });
    userId = await createUser(db, 'j7-user@example.test', PW);
    const post = await db.query<{ id: string }>(
      `INSERT INTO community_posts (user_id, post_type, title, body, visibility, status)
       VALUES ($1,'build','Synthetic contract post','body','public','published') RETURNING id`,
      [userId],
    );
    postId = post.rows[0].id;
    const login = async (email: string) =>
      (
        await request(app.getHttpServer())
          .post('/auth/login')
          .set('X-Forwarded-For', `10.9.8.${Math.floor(Math.random() * 200) + 1}`)
          .send({ email, password: PW })
          .expect(200)
      ).body.access as string;
    adminTok = await login('j7-admin@example.test');
    userTok = await login('j7-user@example.test');
  }, 120_000);

  afterAll(async () => {
    await db.end();
    await app.close();
  });

  it('the committed openapi.json is up to date with the running code', () => {
    const live = buildOpenApi(app);
    expect(live).toEqual(committed);
  });

  const undocumented: string[] = [];
  const check = (method: string, path: string, status: number, body: unknown) => {
    covered.add(`${method} ${path}`);
    const op = committed.paths[path]?.[method.toLowerCase()];
    expect(op).toBeDefined();
    const res = (op?.responses ?? {})[String(status)] as
      { content?: Record<string, { schema?: unknown }> } | undefined;
    expect(res).toBeDefined();
    const schema = res?.content?.['application/json']?.schema;
    if (!schema) {
      // No documented response schema: either a 204 with no body, or an operation
      // whose response is simply not documented yet. Both are counted, so the list
      // adds up to the documented operations minus the schema-validated ones.
      undocumented.push(`${method} ${path} -> ${status}`);
      return;
    }
    const ok = ajv.validate(rewriteRefs(schema) as object, body);
    expect(ok ? null : `${method} ${path} -> ${status}: ${ajv.errorsText()}`).toBeNull();
  };

  it('every documented route responds as documented', async () => {
    const http = app.getHttpServer();
    const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

    const health = await request(http).get('/health').expect(200);
    check('GET', '/health', 200, health.body);

    const list = await request(http).get('/vehicles').expect(200);
    check('GET', '/vehicles', 200, list.body);
    const vid = list.body.items[0].id as string;
    const detail = await request(http).get(`/vehicles/${vid}`).expect(200);
    check('GET', '/vehicles/{id}', 200, detail.body);

    const loginRes = await request(http)
      .post('/auth/login')
      .set('X-Forwarded-For', '10.9.8.7')
      .send({ email: 'j7-user@example.test', password: PW })
      .expect(200);
    check('POST', '/auth/login', 200, loginRes.body);
    const rt = cookieValue(loginRes.headers['set-cookie'], 'gap_rt') as string;

    const refresh = await request(http)
      .post('/auth/refresh')
      .set('Cookie', `gap_rt=${rt}`)
      .expect(200);
    check('POST', '/auth/refresh', 200, refresh.body);
    const rt2 = cookieValue(refresh.headers['set-cookie'], 'gap_rt') as string;
    const logout = await request(http)
      .post('/auth/logout')
      .set('Cookie', `gap_rt=${rt2}`)
      .expect(204);
    // 204 has no body schema: recorded in the "no documented schema" list.
    check('POST', '/auth/logout', 204, logout.body);

    const me = await request(http).get('/users/me').set(bearer(userTok)).expect(200);
    check('GET', '/users/me', 200, me.body);

    const users = await request(http).get('/admin/users').set(bearer(adminTok)).expect(200);
    check('GET', '/admin/users', 200, users.body);
    const userDetail = await request(http)
      .get(`/admin/users/${userId}`)
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/admin/users/{id}', 200, userDetail.body);

    const roles = await request(http)
      .patch(`/admin/users/${userId}/roles`)
      .set(bearer(adminTok))
      .send({ roles: ['user', 'moderator'] })
      .expect(200);
    check('PATCH', '/admin/users/{id}/roles', 200, roles.body);
    const revoke = await request(http)
      .post(`/admin/users/${userId}/sessions/revoke`)
      .set(bearer(adminTok))
      .expect(200);
    check('POST', '/admin/users/{id}/sessions/revoke', 200, revoke.body);
    // restore a working session for the user after the revoke
    const relogin = await request(http)
      .post('/auth/login')
      .set('X-Forwarded-For', '10.9.8.9')
      .send({ email: 'j7-user@example.test', password: PW })
      .expect(200);
    userTok = relogin.body.access;

    const items = await request(http)
      .get('/admin/moderation/items')
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/admin/moderation/items', 200, items.body);
    const patched = await request(http)
      .patch(`/admin/moderation/items/post/${postId}`)
      .set(bearer(adminTok))
      .send({ status: 'hidden', reason: 'contract test hide' })
      .expect(200);
    check('PATCH', '/admin/moderation/items/{type}/{id}', 200, patched.body);

    const vcfg = await db.query<{ id: string }>('SELECT id FROM vehicle_configurations LIMIT 1');
    const upload = await request(http)
      .post('/media')
      .set(bearer(adminTok))
      .set('X-Forwarded-For', '10.9.8.10')
      .attach('file', await png(), 'c.png')
      .attach('evidence', PDF(), 'e.pdf')
      .field('vehicleConfigurationId', vcfg.rows[0].id)
      .field('viewType', 'exterior')
      .field('licenseType', 'CC-BY-4.0')
      .field('sourceUrl', 'https://example.test/contract-synthetic')
      .field('sourceName', 'Contract synthetic')
      .field('commercialUseAllowed', 'true')
      .expect(201);
    check('POST', '/media', 201, upload.body);
    const mediaId = upload.body.mediaAssetId as string;
    const licence = await request(http)
      .get(`/media/${mediaId}/licence`)
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/media/{id}/licence', 200, licence.body);
    const licenceRevoke = await request(http)
      .patch(`/media/${mediaId}/licence/revoke`)
      .set(bearer(adminTok))
      .send({ reason: 'contract test revoke' })
      .expect(200);
    check('PATCH', '/media/{id}/licence/revoke', 200, licenceRevoke.body);
    // Operations with no documented response schema are exercised but cannot
    // be schema-validated. Listed here and in the ROOK report.
    console.log(`contract: ${undocumented.length} responses without a documented schema:`);
    for (const u of undocumented) console.log(`  ${u}`);
  }, 120_000);

  it('exercised every documented operation', () => {
    const missing: string[] = [];
    for (const [path, ops] of Object.entries(committed.paths)) {
      for (const method of Object.keys(ops)) {
        const key = `${method.toUpperCase()} ${path}`;
        if (!covered.has(key)) missing.push(key);
      }
    }
    expect(missing).toEqual([]);
  });
});
