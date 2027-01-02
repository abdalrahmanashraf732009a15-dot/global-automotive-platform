import { INestApplication } from '@nestjs/common';
import Ajv from 'ajv';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import request from 'supertest';
import sharp from 'sharp';
import { buildOpenApi } from '../src/openapi/spec';
import { servedPath } from '../src/config/api-version';
import { cookieValue, createApp, createUser, pool, v1 } from './helpers';

/**
 * Stage 03 (J7) contract tests, moved onto the WP39 contract file. Every documented route in
 * apps/api/openapi.json is exercised and its response validated against the documented schema,
 * and the committed OpenAPI file must match the code exactly (regenerate with:
 * pnpm --filter @gap/api openapi).
 */

const PW = 'contract-s5sA8T6tr6YEoK7n';
const DOC_PATH = resolve(__dirname, '../openapi.json');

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

/**
 * Makes every object schema closed: a field the code returns but the document
 * does not list fails the test. Without this, a response with extra or renamed
 * fields would still pass a schema check.
 */
function strict<T>(node: T): T {
  if (Array.isArray(node)) return node.map(strict) as unknown as T;
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) out[k] = strict(v);
    if (out.type === 'object' && out.properties && out.additionalProperties === undefined)
      out.additionalProperties = false;
    return out as T;
  }
  return node;
}

/** Documented (operation, status) pairs this suite cannot trigger on purpose. */
const NOT_EXERCISED = new Set(['GET /health 503']);

/** A calendar day a number of days from today, so a follow-up date is never in the past. */
function inDays(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

describe('API contract vs apps/api/openapi.json', () => {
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
  // Formats are checked for real (ajv ships none by default).
  ajv.addFormat('date-time', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/);
  ajv.addFormat('uuid', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  ajv.addSchema(strict(committed), 'doc');
  const covered = new Set<string>();
  const exercised = new Set<string>();
  let plainTok: string;
  let plainId: string;
  let presetModelId: string;
  let presetLicenceId: string;
  let presetEvidenceId: string;
  let buildModelId: string;
  let buildIds: string[] = [];

  beforeAll(async () => {
    app = await createApp();
    db = pool();
    await createUser(db, 'j7-admin@example.test', PW, { role: 'admin' });
    await createUser(db, 'j7-moderator@example.test', PW, { role: 'moderator' });
    userId = await createUser(db, 'j7-user@example.test', PW);
    plainId = await createUser(db, 'j7-plain@example.test', PW);
    const post = await db.query<{ id: string }>(
      `INSERT INTO community_posts (user_id, post_type, title, body, visibility, status)
       VALUES ($1,'build','Synthetic contract post','body','public','published') RETURNING id`,
      [userId],
    );
    postId = post.rows[0].id;
    const login = async (email: string) =>
      (
        await request(app.getHttpServer())
          .post(v1('/auth/login'))
          .set('X-Forwarded-For', `10.9.8.${Math.floor(Math.random() * 200) + 1}`)
          .send({ email, password: PW })
          .expect(200)
      ).body.access as string;
    adminTok = await login('j7-admin@example.test');
    userTok = await login('j7-user@example.test');
    plainTok = await login('j7-plain@example.test');

    // Studio camera presets: the seeded database has generations but no 3D models, so the
    // model and its four named views are created here and removed in afterAll.
    const gen = await db.query<{ id: string }>(
      'SELECT id FROM generations ORDER BY sort_order LIMIT 1',
    );
    presetModelId = randomUUID();
    /* Presets serve only a published model under an approved 3D licence. */
    presetLicenceId = randomUUID();
    presetEvidenceId = randomUUID();
    const presetActor = await db.query<{ id: string }>(
      `SELECT id FROM users WHERE email = 'j7-admin@example.test'`,
    );
    await db.query(
      `INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256)
       VALUES ($1,'k/contract-camera-evidence.pdf','application/pdf',1,repeat('e',64))`,
      [presetEvidenceId],
    );
    await db.query(
      `INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed, attribution_required, attribution_text, evidence_media_asset_id, license_scope)
       VALUES ($1,'CC-BY-4.0','https://example.test/contract-camera-license','Test author',true,true,'Model by Test author, CC BY 4.0',$2,'3d')`,
      [presetLicenceId, presetEvidenceId],
    );
    await db.query(`SELECT fn_approve_verified('asset_licenses', $1, 90, $2, 'API test fixture')`, [
      presetLicenceId,
      presetActor.rows[0].id,
    ]);
    await db.query(
      `INSERT INTO vehicle_3d_models (id, generation_id, name, status, license_id, poly_count)
       VALUES ($1, $2, 'contract test model', 'published', $3, 250000)`,
      [presetModelId, gen.rows[0].id, presetLicenceId],
    );
    for (const [code, kind, sort] of [
      ['exterior_front_quarter', 'exterior', 0],
      ['interior_driver', 'interior', 1],
      ['interior_dashboard', 'interior', 2],
      ['interior_seats', 'interior', 3],
    ] as [string, string, number][]) {
      await db.query(
        `INSERT INTO camera_presets (vehicle_3d_model_id, code, kind, position, target, sort_order)
         VALUES ($1, $2, $3, '[5,2.2,6]'::jsonb, '[0,1,0]'::jsonb, $4)`,
        [presetModelId, code, kind, sort],
      );
    }

    // A-B comparison needs two stored builds, and the 0004 trigger requires each build's
    // 3D model to belong to the generation its configuration belongs to.
    const cfg = await db.query<{ config_id: string; generation_id: string }>(
      `SELECT vc.id AS config_id, py.generation_id
         FROM vehicle_configurations vc
         JOIN trims t ON t.id = vc.trim_id
         JOIN production_years py ON py.id = t.production_year_id
        ORDER BY vc.created_at
        LIMIT 1`,
    );
    buildModelId = randomUUID();
    await db.query(
      `INSERT INTO vehicle_3d_models (id, generation_id, name, status)
       VALUES ($1, $2, 'contract compare model', 'draft')`,
      [buildModelId, cfg.rows[0].generation_id],
    );
    buildIds = [];
    for (const name of ['contract build A', 'contract build B']) {
      const b = await db.query<{ id: string }>(
        `INSERT INTO saved_builds (user_id, vehicle_configuration_id, vehicle_3d_model_id, name)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [userId, cfg.rows[0].config_id, buildModelId, name],
      );
      buildIds.push(b.rows[0].id);
    }
    // compare_builds takes configuration ids, and the service resolves each build's newest
    // version, so every build needs one stored configuration to be comparable.
    for (const id of buildIds) {
      await db.query(
        `INSERT INTO build_configurations (saved_build_id, version_no, config_json)
         VALUES ($1, 1, '{}'::jsonb)`,
        [id],
      );
    }
  }, 120_000);

  afterAll(async () => {
    await db.query(`DELETE FROM company_outreach WHERE contact LIKE '%@j7.test'`);
    await db.query(`DELETE FROM company_outreach WHERE kind = 'follow_up' AND company_id = 'bmw'`);
    await db.query(`DELETE FROM contact_messages WHERE email LIKE '%@j7.test'`);
    await db.query(`DELETE FROM user_accounts WHERE email LIKE '%@j7.test'`);
    await db.query(`DELETE FROM push_tokens WHERE endpoint LIKE '%/contract/%'`);
    await db.query('DELETE FROM build_configurations WHERE saved_build_id = ANY($1::uuid[])', [
      buildIds,
    ]);
    await db.query('DELETE FROM saved_builds WHERE id = ANY($1::uuid[])', [buildIds]);
    await db.query('DELETE FROM vehicle_3d_models WHERE id = ANY($1::uuid[])', [
      [presetModelId, buildModelId],
    ]);
    await db.query('ALTER TABLE asset_licenses DISABLE TRIGGER trg_license_revocation_guard');
    await db.query('DELETE FROM asset_licenses WHERE id = $1', [presetLicenceId]);
    await db.query('ALTER TABLE asset_licenses ENABLE TRIGGER trg_license_revocation_guard');
    await db.query('DELETE FROM media_assets WHERE id = $1', [presetEvidenceId]);
    await db.end();
    await app.close();
  });

  it('the committed openapi.json is up to date with the running code', () => {
    const live = buildOpenApi(app);
    expect(live).toEqual(committed);
  });

  const check = (method: string, path: string, status: number, body: unknown) => {
    // WP63: the document keys are the served paths, so a route stated the way a reader says it
    // ("/vehicles") is resolved to where it is actually served ("/api/v1/vehicles"), and the
    // unversioned operational routes stay where they are.
    const documented = servedPath(path);
    covered.add(`${method} ${documented}`);
    exercised.add(`${method} ${documented} ${status}`);
    const op = committed.paths[documented]?.[method.toLowerCase()];
    expect(op).toBeDefined();
    const res = (op?.responses ?? {})[String(status)] as
      { content?: Record<string, { schema?: unknown }> } | undefined;
    expect(res).toBeDefined();
    const schema = res?.content?.['application/json']?.schema;
    if (status === 204) {
      expect(body).toEqual({});
      return;
    }
    // Every other documented response must carry a schema, and the body must match it exactly.
    expect(schema).toBeDefined();
    const ok = ajv.validate(rewriteRefs(schema) as object, body);
    expect(ok ? null : `${method} ${path} -> ${status}: ${ajv.errorsText()}`).toBeNull();
  };

  /* The photo-serve operations answer the image itself, not JSON: the
     documented schema is the binary string under the image content types.
     Exercising one means the bytes and the content type are what the
     document declares, which is checked here instead of through ajv. */
  const checkBinary = (path: string, res: request.Response) => {
    const documented = servedPath(path);
    covered.add(`GET ${documented}`);
    exercised.add(`GET ${documented} 200`);
    const op = committed.paths[documented]?.get as
      | { responses?: Record<string, { content?: Record<string, { schema?: unknown }> }> }
      | undefined;
    expect(op).toBeDefined();
    const content = op?.responses?.['200']?.content ?? {};
    expect(content['image/png']?.schema).toEqual({ type: 'string', format: 'binary' });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('image/png');
    expect(res.body.length).toBeGreaterThan(0);
  };

  it('every documented route responds as documented', async () => {
    const http = app.getHttpServer();
    const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

    const health = await request(http).get('/health').expect(200);
    check('GET', '/health', 200, health.body);
    const live = await request(http).get('/health/live').expect(200);
    check('GET', '/health/live', 200, live.body);

    const list = await request(http).get(v1('/vehicles')).expect(200);
    check('GET', '/vehicles', 200, list.body);
    const vid = list.body.items[0].id as string;
    const detail = await request(http)
      .get(v1(`/vehicles/${vid}`))
      .expect(200);
    check('GET', '/vehicles/{id}', 200, detail.body);

    // WP4: the Arabic-aware catalogue search.
    const found = await request(http).get(v1('/search?q=toyota')).expect(200);
    check('GET', '/search', 200, found.body);

    /* The catalogue page's own controls. The eleven keys are the whole answer: a
       twelfth would be a contract change the document does not describe. */
    const facets = await request(http).get(v1('/catalogue/facets')).expect(200);
    check('GET', '/catalogue/facets', 200, facets.body);
    expect(Object.keys(facets.body).sort()).toEqual([
      'bodies',
      'categories',
      'doors',
      'drivetrains',
      'fuels',
      'makes',
      'maxPower',
      'models',
      'seats',
      'transmissions',
      'years',
    ]);

    const absent = randomUUID();
    for (const suffix of ['', '/audit']) {
      const vdvPath = `/vdv/configurations/{id}${suffix}`;
      const read = (id: string) => request(http).get(v1(`/vdv/configurations/${id}${suffix}`));
      const token = suffix === '/audit' ? adminTok : userTok;
      check('GET', vdvPath, 200, (await read(vid).set(bearer(token)).expect(200)).body);
      check('GET', vdvPath, 401, (await read(vid).expect(401)).body);
      if (suffix === '/audit')
        check('GET', vdvPath, 403, (await read(vid).set(bearer(userTok)).expect(403)).body);
      check('GET', vdvPath, 400, (await read('not-a-uuid').set(bearer(token)).expect(400)).body);
      check('GET', vdvPath, 404, (await read(absent).set(bearer(token)).expect(404)).body);
    }

    // Stage 04 criterion 3: the studio's named camera views, interior included.
    const presets = await request(http)
      .get(v1(`/studio/models/${presetModelId}/camera-presets`))
      .expect(200);
    check('GET', '/studio/models/{modelId}/camera-presets', 200, presets.body);
    expect(presets.body.interiorCount).toBe(3);
    const badKind = await request(http)
      .get(v1(`/studio/models/${presetModelId}/camera-presets?kind=cabin`))
      .expect(400);
    check('GET', '/studio/models/{modelId}/camera-presets', 400, badKind.body);
    const noModel = await request(http)
      .get(v1(`/studio/models/${randomUUID()}/camera-presets`))
      .expect(404);
    check('GET', '/studio/models/{modelId}/camera-presets', 404, noModel.body);

    // Stage 04 criterion 3: A-B comparison refuses what the SQL function cannot, and
    // (IDOR fix) refuses a caller who is not allowed to read both of the builds.
    // Saved builds sit behind the garage surface, closed by default: open it
    // explicitly for this block, as the account/garage block below does, or
    // every compare answers 403 FEATURE_CLOSED before the service runs.
    const savedGarageEnv = {
      garage: process.env.VISION_GARAGE,
      vercel: process.env.VERCEL_ENV,
      phase: process.env.GAP_PHASE,
    };
    process.env.VISION_GARAGE = 'open';
    delete process.env.VERCEL_ENV;
    process.env.GAP_PHASE = 'private';
    const badCompare = await request(http)
      .get(v1(`/builds/not-a-uuid/compare/${randomUUID()}`))
      .set(bearer(userTok))
      .expect(400);
    check('GET', '/builds/{id}/compare/{otherId}', 400, badCompare.body);
    const anonCompare = await request(http).get(
      v1(`/builds/${buildIds[0]}/compare/${buildIds[1]}`),
    );
    expect(anonCompare.status).toBe(401);
    check('GET', '/builds/{id}/compare/{otherId}', 401, anonCompare.body);
    const missingCompare = await request(http)
      .get(v1(`/builds/${randomUUID()}/compare/${randomUUID()}`))
      .set(bearer(userTok))
      .expect(404);
    check('GET', '/builds/{id}/compare/{otherId}', 404, missingCompare.body);
    const foreignCompare = await request(http)
      .get(v1(`/builds/${buildIds[0]}/compare/${buildIds[1]}`))
      .set(bearer(plainTok));
    expect(foreignCompare.status).toBe(403);
    check('GET', '/builds/{id}/compare/{otherId}', 403, foreignCompare.body);
    const compare = await request(http)
      .get(v1(`/builds/${buildIds[0]}/compare/${buildIds[1]}`))
      .set(bearer(userTok))
      .expect(200);
    check('GET', '/builds/{id}/compare/{otherId}', 200, compare.body);
    expect(compare.body.buildA).toBe(buildIds[0]);
    expect(Array.isArray(compare.body.rows)).toBe(true);
    const restoreGarage = (key: string, value: string | undefined) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    };
    restoreGarage('VISION_GARAGE', savedGarageEnv.garage);
    restoreGarage('VERCEL_ENV', savedGarageEnv.vercel);
    restoreGarage('GAP_PHASE', savedGarageEnv.phase);

    const loginRes = await request(http)
      .post(v1('/auth/login'))
      .set('X-Forwarded-For', '10.9.8.7')
      .send({ email: 'j7-user@example.test', password: PW })
      .expect(200);
    check('POST', '/auth/login', 200, loginRes.body);
    const rt = cookieValue(loginRes.headers['set-cookie'], 'gap_rt') as string;

    const refresh = await request(http)
      .post(v1('/auth/refresh'))
      .set('Cookie', `gap_rt=${rt}`)
      .expect(200);
    check('POST', '/auth/refresh', 200, refresh.body);
    const rt2 = cookieValue(refresh.headers['set-cookie'], 'gap_rt') as string;
    const logout = await request(http)
      .post(v1('/auth/logout'))
      .set('Cookie', `gap_rt=${rt2}`)
      .expect(204);
    // 204 has no body schema: recorded in the "no documented schema" list.
    check('POST', '/auth/logout', 204, logout.body);

    const me = await request(http).get(v1('/users/me')).set(bearer(userTok)).expect(200);
    check('GET', '/users/me', 200, me.body);

    const users = await request(http).get(v1('/admin/users')).set(bearer(adminTok)).expect(200);
    check('GET', '/admin/users', 200, users.body);
    const userDetail = await request(http)
      .get(v1(`/admin/users/${userId}`))
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/admin/users/{id}', 200, userDetail.body);

    const roles = await request(http)
      .patch(v1(`/admin/users/${userId}/roles`))
      .set(bearer(adminTok))
      .send({ roles: ['user', 'moderator'] })
      .expect(200);
    check('PATCH', '/admin/users/{id}/roles', 200, roles.body);
    const revoke = await request(http)
      .post(v1(`/admin/users/${userId}/sessions/revoke`))
      .set(bearer(adminTok))
      .expect(200);
    check('POST', '/admin/users/{id}/sessions/revoke', 200, revoke.body);
    // restore a working session for the user after the revoke
    const relogin = await request(http)
      .post(v1('/auth/login'))
      .set('X-Forwarded-For', '10.9.8.9')
      .send({ email: 'j7-user@example.test', password: PW })
      .expect(200);
    userTok = relogin.body.access;

    const items = await request(http)
      .get(v1('/admin/moderation/items'))
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/admin/moderation/items', 200, items.body);
    const patched = await request(http)
      .patch(v1(`/admin/moderation/items/post/${postId}`))
      .set(bearer(adminTok))
      .send({ status: 'hidden', reason: 'contract test hide' })
      .expect(200);
    check('PATCH', '/admin/moderation/items/{type}/{id}', 200, patched.body);

    const vcfg = await db.query<{ id: string }>('SELECT id FROM vehicle_configurations LIMIT 1');
    // Admin media upload is branch-review only (temporary local disk);
    // open it explicitly for this non-production contract run.
    delete process.env.VISION_ADMIN_MEDIA_UPLOAD;
    const closedUpload = await request(http)
      .post(v1('/media'))
      .set(bearer(adminTok))
      .attach('file', await png(), 'c.png')
      .attach('evidence', PDF(), 'e.pdf')
      .field('vehicleConfigurationId', vcfg.rows[0].id)
      .field('viewType', 'exterior')
      .field('licenseType', 'CC-BY-4.0')
      .field('sourceUrl', 'https://example.test/contract-synthetic')
      .field('sourceName', 'Contract synthetic')
      .field('commercialUseAllowed', 'true');
    check('POST', '/media', 403, closedUpload.body);
    process.env.VISION_ADMIN_MEDIA_UPLOAD = 'open';
    const upload = await request(http)
      .post(v1('/media'))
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
      .get(v1(`/media/${mediaId}/licence`))
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/media/{id}/licence', 200, licence.body);
    const licenceRevoke = await request(http)
      .patch(v1(`/media/${mediaId}/licence/revoke`))
      .set(bearer(adminTok))
      .send({ reason: 'contract test revoke' })
      .expect(200);
    check('PATCH', '/media/{id}/licence/revoke', 200, licenceRevoke.body);

    // WP15 (0014): the contact form writes a row with no account, and the account
    // identity table is read back through the admin-only route.
    const contact = await request(http)
      .post(v1('/contact'))
      .set('X-Forwarded-For', '10.9.8.21')
      .send({
        name: 'Contract sender',
        email: 'contract-sender@j7.test',
        subject: 'Contract',
        body: 'Contract test message.',
      })
      .expect(201);
    check('POST', '/contact', 201, contact.body);
    const contactRead = await request(http)
      .get(v1(`/contact/${contact.body.id}`))
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/contact/{id}', 200, contactRead.body);

    const account = await request(http)
      .post(v1('/accounts'))
      .set(bearer(adminTok))
      .send({ email: 'contract-account@j7.test', phone: '+201117960001' })
      .expect(201);
    check('POST', '/accounts', 201, account.body);
    const accountRead = await request(http)
      .get(v1(`/accounts/${account.body.id}`))
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/accounts/{id}', 200, accountRead.body);

    // The handling path: picking a message up is a state change the API records.
    const pickedUp = await request(http)
      .patch(v1(`/contact/${contact.body.id}/status`))
      .set(bearer(adminTok))
      .send({ status: 'in_progress' })
      .expect(200);
    check('PATCH', '/contact/{id}/status', 200, pickedUp.body);

    // WP17 (0015): the company CRM. The seeded database holds the ten companies and
    // the twelve touches the contact log records, so the list and the detail are read
    // back from real rows; the touch and the follow-up written here are the contract's
    // own and are removed in afterAll.
    const companies = await request(http)
      .get(v1('/admin/companies'))
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/admin/companies', 200, companies.body);
    expect(companies.body.total).toBe(10);
    const company = await request(http)
      .get(v1('/admin/companies/bmw'))
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/admin/companies/{id}', 200, company.body);
    expect(company.body.touches.length).toBeGreaterThan(0);
    const touch = await request(http)
      .post(v1('/admin/companies/bmw/touches'))
      .set(bearer(adminTok))
      .send({
        direction: 'outbound',
        channel: 'email',
        occurredOn: '2026-12-10',
        contact: 'contract-touch@j7.test',
        subject: 'Contract test',
      })
      .expect(201);
    check('POST', '/admin/companies/{id}/touches', 201, touch.body);
    const followUp = await request(http)
      .post(v1('/admin/companies/bmw/follow-up'))
      .set(bearer(adminTok))
      .send({ dueOn: inDays(30), reason: 'Contract test follow-up.' })
      .expect(200);
    check('POST', '/admin/companies/{id}/follow-up', 200, followUp.body);
    const queue = await request(http)
      .get(v1('/admin/companies/outreach/queue'))
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/admin/companies/outreach/queue', 200, queue.body);

    // Parts marketplace, community, newsletter and service centres: the
    // operations the approved design added. They are exercised end to end
    // here - dealer profile, admin approval, offer draft to sold, the
    // public reads, and a community post through like/comment/save/report -
    // so every documented response is validated against a real body, and
    // the fixtures are removed again at the end of the block.
    {
      const pngBytes = await png();
      const uploadPhoto = async (path: string, token: string) => {
        const res = await request(http)
          .post(v1(path))
          .set(bearer(token))
          .attach('file', pngBytes, 'contract.png')
          .expect(201);
        check('POST', path, 201, res.body);
        return res.body as { url: string; key: string };
      };
      const servePhoto = async (documented: string, url: string) => {
        const res = await request(http)
          .get(v1(url))
          .buffer(true)
          .parse((response, callback) => {
            const chunks: Buffer[] = [];
            response.on('data', (chunk: Buffer) => chunks.push(chunk));
            response.on('end', () => callback(null, Buffer.concat(chunks)));
          })
          .expect(200);
        checkBinary(documented, res);
      };

      const types = await request(http).get(v1('/part-offers/types')).expect(200);
      check('GET', '/part-offers/types', 200, types.body);
      const suggestions = await request(http)
        .get(v1('/part-offers/suggestions?q=contract'))
        .expect(200);
      check('GET', '/part-offers/suggestions', 200, suggestions.body);
      const centers = await request(http).get(v1('/service-centers')).expect(200);
      check('GET', '/service-centers', 200, centers.body);

      const profile = await request(http)
        .post(v1('/part-dealers/me'))
        .set(bearer(userTok))
        .send({
          displayName: 'Contract Dealer',
          city: 'Cairo',
          address: '1 Contract St',
          phone: '01000000000',
          whatsapp: '01000000000',
          description: 'Contract fixture dealer.',
        })
        .expect(201);
      check('POST', '/part-dealers/me', 201, profile.body);
      const dealerQueue = await request(http)
        .get(v1('/admin/part-offers/dealers/queue'))
        .set(bearer(adminTok))
        .expect(200);
      check('GET', '/admin/part-offers/dealers/queue', 200, dealerQueue.body);
      const dealerReview = await request(http)
        .post(v1(`/admin/part-offers/dealers/${profile.body.id}/review`))
        .set(bearer(adminTok))
        .send({ action: 'approve' })
        .expect(201);
      check('POST', '/admin/part-offers/dealers/{id}/review', 201, dealerReview.body);

      /* Storage decision: part-photo upload is branch-review only and
         hard-closed in production until free durable storage is proven.
         Closed by default here, then opened explicitly for this
         non-production contract run; external URLs stay allowed and are
         verified at approval below. */
      const savedPartUploadEnv = {
        upload: process.env.VISION_PART_PHOTO_UPLOAD,
        vercel: process.env.VERCEL_ENV,
        phase: process.env.GAP_PHASE,
      };
      delete process.env.VISION_PART_PHOTO_UPLOAD;
      const closedPartUpload = await request(http)
        .post(v1('/part-offers/photos/upload'))
        .set(bearer(userTok))
        .attach('file', pngBytes, 'contract.png')
        .expect(403);
      expect(closedPartUpload.body.code).toBe('FEATURE_CLOSED');
      process.env.VISION_PART_PHOTO_UPLOAD = 'open';
      delete process.env.VERCEL_ENV;
      process.env.GAP_PHASE = 'private';
      const partPhoto = await uploadPhoto('/part-offers/photos/upload', userTok);
      /* Three distinct photos: the same file twice is refused at submit. */
      const partPhotoMounting = await uploadPhoto('/part-offers/photos/upload', userTok);
      const created = await request(http)
        .post(v1('/part-offers'))
        .set(bearer(userTok))
        .send({
          partTypeCode: 'spark-plug',
          marketName: 'بوجيهات',
          manufacturer: 'ContractNGK',
          partModel: 'BKR6E',
          manufacturerNumber: 'BKR6E-11',
          oemNumber: '22401-1P115',
          alternateNumbers: ['ALT-CONTRACT'],
          countryOfOrigin: 'Japan',
          manufactureYear: 2024,
          description: 'Contract fixture offer.',
          notes: 'Contract note.',
          guidedFields: { threadSize: 'M14' },
          fitments: [
            {
              carBrand: 'Toyota',
              carModel: 'Corolla',
              yearFrom: 2015,
              yearTo: 2020,
              engine: '1.6',
              trim: 'GLI',
              mountingPosition: 'front',
            },
          ],
          photos: [
            { kind: 'full', url: partPhoto.url },
            { kind: 'label', url: 'https://example.com/contract-label.jpg' },
            { kind: 'mounting', url: partPhotoMounting.url },
          ],
          condition: 'new',
          quantity: 4,
          priceAmount: 350,
          currencyCode: 'EGP',
          city: 'Cairo',
          pickupAvailable: true,
          deliveryAvailable: true,
          deliveryNote: 'Contract delivery.',
          warranty: 'Contract warranty.',
          contactPhone: '01000000000',
          contactWhatsapp: '01000000000',
          saveAsDraft: true,
        })
        .expect(201);
      check('POST', '/part-offers', 201, created.body);
      const offerId = created.body.id as string;

      const mine = await request(http)
        .get(v1('/part-dealers/me/offers'))
        .set(bearer(userTok))
        .expect(200);
      check('GET', '/part-dealers/me/offers', 200, mine.body);
      const submitted = await request(http)
        .post(v1(`/part-offers/${offerId}/submit`))
        .set(bearer(userTok))
        .expect(201);
      check('POST', '/part-offers/{id}/submit', 201, submitted.body);
      const reviewQueue = await request(http)
        .get(v1('/admin/part-offers/review-queue'))
        .set(bearer(adminTok))
        .expect(200);
      check('GET', '/admin/part-offers/review-queue', 200, reviewQueue.body);
      const adminDetail = await request(http)
        .get(v1(`/admin/part-offers/${offerId}/detail`))
        .set(bearer(adminTok))
        .expect(200);
      check('GET', '/admin/part-offers/{id}/detail', 200, adminDetail.body);
      /* External photo links are verified before display: approval without
         the reviewer's confirmation is refused. */
      const unverified = await request(http)
        .post(v1(`/admin/part-offers/${offerId}/review`))
        .set(bearer(adminTok))
        .send({ action: 'approve', oemChecked: true })
        .expect(400);
      expect(unverified.body.code).toBe('EXTERNAL_PHOTOS_UNVERIFIED');
      const reviewed = await request(http)
        .post(v1(`/admin/part-offers/${offerId}/review`))
        .set(bearer(adminTok))
        .send({
          action: 'approve',
          oemChecked: true,
          externalPhotosChecked: true,
          note: 'Contract approval.',
        })
        .expect(201);
      check('POST', '/admin/part-offers/{id}/review', 201, reviewed.body);
      const audit = await request(http)
        .get(v1(`/admin/part-offers/${offerId}/audit`))
        .set(bearer(adminTok))
        .expect(200);
      check('GET', '/admin/part-offers/{id}/audit', 200, audit.body);

      const search = await request(http).get(v1('/part-offers/search?q=ContractNGK'));
      if (search.status !== 200)
        throw new Error(`part-offers search answered ${search.status} ${search.body?.code ?? ''}`);
      expect(search.status).toBe(200);
      check('GET', '/part-offers/search', 200, search.body);
      const offerDetail = await request(http)
        .get(v1(`/part-offers/${offerId}`))
        .expect(200);
      check('GET', '/part-offers/{id}', 200, offerDetail.body);
      const dealerPage = await request(http)
        .get(v1(`/part-dealers/${profile.body.slug}`))
        .expect(200);
      check('GET', '/part-dealers/{slug}', 200, dealerPage.body);
      const confirmed = await request(http)
        .post(v1(`/part-offers/${offerId}/confirm-availability`))
        .set(bearer(userTok))
        .expect(201);
      check('POST', '/part-offers/{id}/confirm-availability', 201, confirmed.body);
      /* Confirming availability continues publication of an offer with
         locally stored photos, so the upload surface stayed open until
         here; restore the environment now. */
      if (savedPartUploadEnv.upload === undefined) delete process.env.VISION_PART_PHOTO_UPLOAD;
      else process.env.VISION_PART_PHOTO_UPLOAD = savedPartUploadEnv.upload;
      if (savedPartUploadEnv.vercel === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = savedPartUploadEnv.vercel;
      if (savedPartUploadEnv.phase === undefined) delete process.env.GAP_PHASE;
      else process.env.GAP_PHASE = savedPartUploadEnv.phase;
      const expired = await request(http)
        .post(v1('/admin/part-offers/expire-stale'))
        .set(bearer(adminTok))
        .expect(201);
      check('POST', '/admin/part-offers/expire-stale', 201, expired.body);

      // Buyer offer reports while the fixture offer is still live: create,
      // the one-open-report conflict, the dealer's own-offer refusal, then
      // the admin queue and its one-time resolution.
      const offerReportBody = {
        category: 'wrong_part',
        reason: 'Contract offer report.',
      };
      const offerReported = await request(http)
        .post(v1(`/part-offers/${offerId}/report`))
        .set(bearer(plainTok))
        .send(offerReportBody)
        .expect(201);
      check('POST', '/part-offers/{id}/report', 201, offerReported.body);
      const offerReportId = offerReported.body.id as string;
      const duplicateOfferReport = await request(http)
        .post(v1(`/part-offers/${offerId}/report`))
        .set(bearer(plainTok))
        .send(offerReportBody)
        .expect(409);
      check('POST', '/part-offers/{id}/report', 409, duplicateOfferReport.body);
      const ownOfferReport = await request(http)
        .post(v1(`/part-offers/${offerId}/report`))
        .set(bearer(userTok))
        .send(offerReportBody)
        .expect(403);
      check('POST', '/part-offers/{id}/report', 403, ownOfferReport.body);
      const offerReports = await request(http)
        .get(v1(`/admin/moderation/offer-reports?status=open&offerId=${offerId}`))
        .set(bearer(adminTok))
        .expect(200);
      check('GET', '/admin/moderation/offer-reports', 200, offerReports.body);
      expect(
        (offerReports.body.items as { id: string }[]).some((item) => item.id === offerReportId),
      ).toBe(true);
      const offerReportResolved = await request(http)
        .patch(v1(`/admin/moderation/offer-reports/${offerReportId}`))
        .set(bearer(adminTok))
        .send({ action: 'resolved', comment: 'Contract resolution.', suspendOffer: false })
        .expect(200);
      check('PATCH', '/admin/moderation/offer-reports/{id}', 200, offerReportResolved.body);

      /* The public photo route serves a live published offer's photo;
         after the sale it answers 404, so read it while still live. */
      await servePhoto('/part-offers/photos/parts/{dealer}/{name}', partPhoto.url);
      const sold = await request(http)
        .post(v1(`/part-offers/${offerId}/sold`))
        .set(bearer(userTok))
        .expect(201);
      check('POST', '/part-offers/{id}/sold', 201, sold.body);

      const [, partOwner, partName] = partPhoto.key.split('/');
      const partDeleted = await request(http)
        .delete(v1(`/part-offers/photos/parts/${partOwner}/${partName}`))
        .set(bearer(userTok))
        .expect(200);
      check('DELETE', '/part-offers/photos/parts/{dealer}/{name}', 200, partDeleted.body);

      /* Storage decision: community photo upload is branch-review only and
         hard-closed in production until durable storage is proven. Closed
         by default here, then opened explicitly for this non-production
         contract run; serve/delete below run after restoring the closed
         state, proving supervision/removal stay available. */
      const savedUploadEnv = {
        upload: process.env.VISION_COMMUNITY_PHOTO_UPLOAD,
        vercel: process.env.VERCEL_ENV,
        phase: process.env.GAP_PHASE,
      };
      delete process.env.VISION_COMMUNITY_PHOTO_UPLOAD;
      const closedUpload = await request(http)
        .post(v1('/community/photos/upload'))
        .set(bearer(plainTok))
        .attach('file', pngBytes, 'contract.png')
        .expect(403);
      expect(closedUpload.body.code).toBe('FEATURE_CLOSED');
      process.env.VISION_COMMUNITY_PHOTO_UPLOAD = 'open';
      delete process.env.VERCEL_ENV;
      process.env.GAP_PHASE = 'private';
      const communityPhoto = await uploadPhoto('/community/photos/upload', plainTok);
      const post = await request(http)
        .post(v1('/community/posts'))
        .set(bearer(plainTok))
        .send({
          body: 'Contract community post.',
          imageUrl: communityPhoto.url,
          imageAlt: 'Contract photo',
        })
        .expect(201);
      check('POST', '/community/posts', 201, post.body);
      if (savedUploadEnv.upload === undefined) delete process.env.VISION_COMMUNITY_PHOTO_UPLOAD;
      else process.env.VISION_COMMUNITY_PHOTO_UPLOAD = savedUploadEnv.upload;
      if (savedUploadEnv.vercel === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = savedUploadEnv.vercel;
      if (savedUploadEnv.phase === undefined) delete process.env.GAP_PHASE;
      else process.env.GAP_PHASE = savedUploadEnv.phase;
      const newPostId = post.body.id as string;
      const feed = await request(http).get(v1('/community/posts')).expect(200);
      check('GET', '/community/posts', 200, feed.body);
      const singlePost = await request(http)
        .get(v1(`/community/posts/${newPostId}`))
        .expect(200);
      check('GET', '/community/posts/{id}', 200, singlePost.body);
      const liked = await request(http)
        .post(v1(`/community/posts/${newPostId}/like`))
        .set(bearer(userTok))
        .expect(201);
      check('POST', '/community/posts/{id}/like', 201, liked.body);
      const comment = await request(http)
        .post(v1(`/community/posts/${newPostId}/comments`))
        .set(bearer(userTok))
        .send({ body: 'Contract comment.' })
        .expect(201);
      check('POST', '/community/posts/{id}/comments', 201, comment.body);
      const comments = await request(http)
        .get(v1(`/community/posts/${newPostId}/comments`))
        .expect(200);
      check('GET', '/community/posts/{id}/comments', 200, comments.body);
      const saved = await request(http)
        .post(v1(`/community/posts/${newPostId}/save`))
        .set(bearer(userTok))
        .expect(201);
      check('POST', '/community/posts/{id}/save', 201, saved.body);

      /* Account, garage and community-viewer surfaces are expanded-launch
         surfaces, closed by default and opened only explicitly (recognised
         production included). Open them for this contract run so every
         documented operation is exercised; closed 403s are proven in the
         error suite. */
      const savedSurfaceEnv = {
        account: process.env.VISION_ACCOUNT,
        garage: process.env.VISION_GARAGE,
        viewer: process.env.VISION_COMMUNITY_VIEWER,
        vercel: process.env.VERCEL_ENV,
        phase: process.env.GAP_PHASE,
      };
      process.env.VISION_ACCOUNT = 'open';
      process.env.VISION_GARAGE = 'open';
      process.env.VISION_COMMUNITY_VIEWER = 'open';
      delete process.env.VERCEL_ENV;
      process.env.GAP_PHASE = 'private';
      try {
        const unliked = await request(http)
          .delete(v1(`/community/posts/${newPostId}/like`))
          .set(bearer(userTok))
          .expect(200);
        check('DELETE', '/community/posts/{id}/like', 200, unliked.body);
        const unsaved = await request(http)
          .delete(v1(`/community/posts/${newPostId}/save`))
          .set(bearer(userTok))
          .expect(200);
        check('DELETE', '/community/posts/{id}/save', 200, unsaved.body);

        const profileBefore = await request(http)
          .get(v1('/users/me/profile'))
          .set(bearer(plainTok))
          .expect(200);
        check('GET', '/users/me/profile', 200, profileBefore.body);
        const profileAfter = await request(http)
          .patch(v1('/users/me/profile'))
          .set(bearer(plainTok))
          .send({
            displayName: 'Contract Plain',
            handle: 'contract-plain',
            bio: null,
            countryCode: null,
            units: 'metric',
            isPublic: false,
            localeCode: 'ar',
          })
          .expect(200);
        check('PATCH', '/users/me/profile', 200, profileAfter.body);

        const garageBefore = await request(http)
          .get(v1('/garage'))
          .set(bearer(plainTok))
          .expect(200);
        check('GET', '/garage', 200, garageBefore.body);
        const cfg = await db.query<{ id: string }>(
          'SELECT id FROM vehicle_configurations ORDER BY created_at LIMIT 1',
        );
        const garageAdded = await request(http)
          .post(v1('/garage/vehicles'))
          .set(bearer(plainTok))
          .send({
            vehicleConfigurationId: cfg.rows[0].id,
            nickname: null,
            colorName: null,
            notes: null,
            isPublic: false,
          })
          .expect(201);
        check('POST', '/garage/vehicles', 201, garageAdded.body);
        const garageVehicleId = garageAdded.body.id as string;
        const garageUpdated = await request(http)
          .patch(v1(`/garage/vehicles/${garageVehicleId}`))
          .set(bearer(plainTok))
          .send({ nickname: 'Contract car', colorName: 'Blue', notes: null, isPublic: true })
          .expect(200);
        check('PATCH', '/garage/vehicles/{id}', 200, garageUpdated.body);
        const garageRemoved = await request(http)
          .delete(v1(`/garage/vehicles/${garageVehicleId}`))
          .set(bearer(plainTok))
          .expect(200);
        check('DELETE', '/garage/vehicles/{id}', 200, garageRemoved.body);
      } finally {
        const restore = (key: string, value: string | undefined) => {
          if (value === undefined) delete process.env[key];
          else process.env[key] = value;
        };
        restore('VISION_ACCOUNT', savedSurfaceEnv.account);
        restore('VISION_GARAGE', savedSurfaceEnv.garage);
        restore('VISION_COMMUNITY_VIEWER', savedSurfaceEnv.viewer);
        restore('VERCEL_ENV', savedSurfaceEnv.vercel);
        restore('GAP_PHASE', savedSurfaceEnv.phase);
      }

      const reported = await request(http)
        .post(v1(`/community/posts/${newPostId}/report`))
        .set(bearer(userTok))
        .send({ reason: 'Contract report.' })
        .expect(201);
      check('POST', '/community/posts/{id}/report', 201, reported.body);
      const communityReportId = reported.body.id as string;
      const communityReports = await request(http)
        .get(v1('/admin/moderation/reports?status=open'))
        .set(bearer(adminTok))
        .expect(200);
      check('GET', '/admin/moderation/reports', 200, communityReports.body);
      expect(
        (communityReports.body.items as { id: string }[]).some(
          (item) => item.id === communityReportId,
        ),
      ).toBe(true);
      const communityReportResolved = await request(http)
        .patch(v1(`/admin/moderation/reports/${communityReportId}`))
        .set(bearer(adminTok))
        .send({ action: 'resolved', comment: 'Contract resolution.' })
        .expect(200);
      check('PATCH', '/admin/moderation/reports/{id}', 200, communityReportResolved.body);

      // Penalties: issue a short warn to the plain fixture user, prove the
      // user can see it and the admin queue lists it, then revoke it.
      const penalty = await request(http)
        .post(v1('/admin/moderation/penalties'))
        .set(bearer(adminTok))
        .send({
          userId: plainId,
          level: 'warn',
          reason: 'Contract penalty.',
          durationDays: 1,
        })
        .expect(201);
      check('POST', '/admin/moderation/penalties', 201, penalty.body);
      const penaltyId = penalty.body.id as string;
      const myPenalties = await request(http)
        .get(v1('/moderation/me/penalties'))
        .set(bearer(plainTok))
        .expect(200);
      check('GET', '/moderation/me/penalties', 200, myPenalties.body);
      expect(
        (myPenalties.body as { id: string; active: boolean }[]).some(
          (item) => item.id === penaltyId && item.active,
        ),
      ).toBe(true);
      const penalties = await request(http)
        .get(v1(`/admin/moderation/penalties?status=active&userId=${plainId}`))
        .set(bearer(adminTok))
        .expect(200);
      check('GET', '/admin/moderation/penalties', 200, penalties.body);
      expect((penalties.body.items as { id: string }[]).some((item) => item.id === penaltyId)).toBe(
        true,
      );
      const penaltyRevoked = await request(http)
        .patch(v1(`/admin/moderation/penalties/${penaltyId}/revoke`))
        .set(bearer(adminTok))
        .send({ reason: 'Contract revocation.' })
        .expect(200);
      check('PATCH', '/admin/moderation/penalties/{id}/revoke', 200, penaltyRevoked.body);

      await servePhoto('/community/photos/community/{user}/{name}', communityPhoto.url);
      const [, communityOwner, communityName] = communityPhoto.key.split('/');
      const communityDeleted = await request(http)
        .delete(v1(`/community/photos/community/${communityOwner}/${communityName}`))
        .set(bearer(plainTok))
        .expect(200);
      check('DELETE', '/community/photos/community/{user}/{name}', 200, communityDeleted.body);
      const removed = await request(http)
        .delete(v1(`/community/posts/${newPostId}`))
        .set(bearer(plainTok))
        .expect(200);
      check('DELETE', '/community/posts/{id}', 200, removed.body);

      const subscribed = await request(http)
        .post(v1('/newsletter/subscribe'))
        .send({ email: 'contract-newsletter@j7.test', locale: 'ar' })
        .expect(201);
      check('POST', '/newsletter/subscribe', 201, subscribed.body);
      const unsubscribed = await request(http)
        .post(v1('/newsletter/unsubscribe'))
        .send({ email: 'contract-newsletter@j7.test' })
        .expect(403);
      check('POST', '/newsletter/unsubscribe', 403, unsubscribed.body);

      // Public registration is closed on the main contract app (its 403 is
      // exercised in the error suite). A second app with registration open
      // proves the created account, the duplicate-email conflict, and the
      // route's own throttle without weakening the main app's config.
      const registrationEmail = 'contract-register@j7.test';
      const registrationApp = await createApp({ publicRegistrationOpen: true });
      try {
        const registrationHttp = registrationApp.getHttpServer();
        const registrationBody = {
          email: registrationEmail,
          password: PW,
          displayName: 'Contract Register',
          locale: 'ar',
        };
        const registered = await request(registrationHttp)
          .post(v1('/auth/register'))
          .set('X-Forwarded-For', '10.8.0.1')
          .send(registrationBody)
          .expect(201);
        check('POST', '/auth/register', 201, registered.body);
        expect(cookieValue(registered.headers['set-cookie'], 'gap_rt')).toBeTruthy();

        const duplicateRegistration = await request(registrationHttp)
          .post(v1('/auth/register'))
          .set('X-Forwarded-For', '10.8.0.2')
          .send(registrationBody)
          .expect(409);
        check('POST', '/auth/register', 409, duplicateRegistration.body);

        let throttledRegistration: request.Response | undefined;
        for (let i = 0; i < 8; i++) {
          throttledRegistration = await request(registrationHttp)
            .post(v1('/auth/register'))
            .set('X-Forwarded-For', '10.8.0.3')
            .send(registrationBody);
          if (throttledRegistration.status === 429) break;
          expect(throttledRegistration.status).toBe(409);
        }
        expect(throttledRegistration?.status).toBe(429);
        check('POST', '/auth/register', 429, throttledRegistration?.body);
      } finally {
        await registrationApp.close();
        await db.query(
          `DELETE FROM auth_sessions
            WHERE user_id IN (SELECT id FROM users WHERE email = $1)`,
          [registrationEmail],
        );
        await db.query(
          `DELETE FROM user_profiles
            WHERE user_id IN (SELECT id FROM users WHERE email = $1)`,
          [registrationEmail],
        );
        await db.query(
          `DELETE FROM user_roles
            WHERE user_id IN (SELECT id FROM users WHERE email = $1)`,
          [registrationEmail],
        );
        await db.query(`DELETE FROM users WHERE email = $1`, [registrationEmail]);
      }

      // The fixtures go again, children before parents.
      await db.query(`DELETE FROM audit_logs WHERE entity_id = ANY($1::uuid[])`, [
        [offerId, profile.body.id, offerReportId, communityReportId, penaltyId],
      ]);
      await db.query(`DELETE FROM part_offer_reports WHERE id = $1`, [offerReportId]);
      await db.query(`DELETE FROM user_penalties WHERE id = $1`, [penaltyId]);
      await db.query(`DELETE FROM part_offer_photos WHERE offer_id = $1`, [offerId]);
      await db.query(`DELETE FROM part_offers WHERE id = $1`, [offerId]);
      await db.query(`DELETE FROM part_fitments WHERE definition_id = $1`, [
        created.body.definitionId,
      ]);
      await db.query(`DELETE FROM part_definitions WHERE id = $1`, [created.body.definitionId]);
      await db.query(`DELETE FROM sellers WHERE id = $1`, [profile.body.id]);
      await db.query(`DELETE FROM community_reports WHERE post_id = $1`, [newPostId]);
      await db.query(`DELETE FROM community_saves WHERE post_id = $1`, [newPostId]);
      await db.query(`DELETE FROM likes WHERE post_id = $1`, [newPostId]);
      await db.query(`DELETE FROM comments WHERE post_id = $1`, [newPostId]);
      await db.query(`DELETE FROM community_posts WHERE id = $1`, [newPostId]);
      await db.query(`DELETE FROM newsletter_subscriptions WHERE email = $1`, [
        'contract-newsletter@j7.test',
      ]);
    }
  }, 120_000);

  it('every documented error response is produced by the real API with the documented shape', async () => {
    const http = app.getHttpServer();
    const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
    const NIL = '00000000-0000-4000-8000-000000000000';
    const fail = (method: string, path: string, status: number, res: request.Response) => {
      expect(res.status).toBe(status);
      check(method, path, status, res.body);
      expect(res.body.statusCode).toBe(status);
    };

    // POST /auth/login: 400, 401, then 429 from one client address
    fail(
      'POST',
      '/auth/login',
      400,
      await request(http)
        .post(v1('/auth/login'))
        .set('X-Forwarded-For', '10.7.0.1')
        .send({ email: 'nope' }),
    );
    fail(
      'POST',
      '/auth/login',
      401,
      await request(http)
        .post(v1('/auth/login'))
        .set('X-Forwarded-For', '10.7.0.1')
        .send({ email: 'j7-user@example.test', password: 'wrong-password-1' }),
    );
    let last: request.Response | undefined;
    for (let i = 0; i < 14; i++) {
      last = await request(http)
        .post(v1('/auth/login'))
        .set('X-Forwarded-For', '10.7.0.2')
        .send({ email: 'j7-user@example.test', password: 'wrong-password-1' });
      if (last.status === 429) break;
    }
    fail('POST', '/auth/login', 429, last as request.Response);
    fail('POST', '/auth/refresh', 401, await request(http).post(v1('/auth/refresh')));

    // POST /auth/register on the main app: validation still answers 400, and
    // a valid body is refused because public registration is closed here.
    // The open-registration 201/409/429 paths run in the success suite.
    fail(
      'POST',
      '/auth/register',
      400,
      await request(http)
        .post(v1('/auth/register'))
        .set('X-Forwarded-For', '10.7.1.1')
        .send({ email: 'nope', password: 'short' }),
    );
    fail(
      'POST',
      '/auth/register',
      403,
      await request(http)
        .post(v1('/auth/register'))
        .set('X-Forwarded-For', '10.7.1.2')
        .send({ email: 'contract-closed@j7.test', password: PW }),
    );

    // GET /users/me
    fail('GET', '/users/me', 401, await request(http).get(v1('/users/me')));
    // A valid token for an account that is no longer active gets 401 (no documented 404).
    await createUser(db, 'j7-gone@example.test', PW);
    const goneTok = (
      await request(http)
        .post(v1('/auth/login'))
        .set('X-Forwarded-For', '10.7.0.3')
        .send({ email: 'j7-gone@example.test', password: PW })
        .expect(200)
    ).body.access as string;
    await db.query(`UPDATE users SET status = 'suspended' WHERE email = 'j7-gone@example.test'`);
    fail('GET', '/users/me', 401, await request(http).get(v1('/users/me')).set(bearer(goneTok)));

    /* Account/garage surfaces: closed by default in this environment, so a
       signed-in caller gets 403 FEATURE_CLOSED and a signed-out caller 401.
       Then open them explicitly (non-production) for the 400/404/409s. */
    const savedSurfaceEnv = {
      account: process.env.VISION_ACCOUNT,
      garage: process.env.VISION_GARAGE,
      vercel: process.env.VERCEL_ENV,
      phase: process.env.GAP_PHASE,
    };
    delete process.env.VISION_ACCOUNT;
    delete process.env.VISION_GARAGE;
    fail('GET', '/users/me/profile', 401, await request(http).get(v1('/users/me/profile')));
    fail(
      'PATCH',
      '/users/me/profile',
      401,
      await request(http).patch(v1('/users/me/profile')).send({ displayName: 'Nope' }),
    );
    fail('GET', '/garage', 401, await request(http).get(v1('/garage')));
    fail(
      'POST',
      '/garage/vehicles',
      401,
      await request(http).post(v1('/garage/vehicles')).send({ vehicleConfigurationId: NIL }),
    );
    fail(
      'PATCH',
      '/garage/vehicles/{id}',
      401,
      await request(http)
        .patch(v1(`/garage/vehicles/${NIL}`))
        .send({ nickname: 'Nope' }),
    );
    fail(
      'DELETE',
      '/garage/vehicles/{id}',
      401,
      await request(http).delete(v1(`/garage/vehicles/${NIL}`)),
    );
    fail(
      'GET',
      '/users/me/profile',
      403,
      await request(http).get(v1('/users/me/profile')).set(bearer(userTok)),
    );
    fail(
      'PATCH',
      '/users/me/profile',
      403,
      await request(http)
        .patch(v1('/users/me/profile'))
        .set(bearer(userTok))
        .send({ displayName: 'Closed' }),
    );
    fail('GET', '/garage', 403, await request(http).get(v1('/garage')).set(bearer(userTok)));
    fail(
      'POST',
      '/garage/vehicles',
      403,
      await request(http)
        .post(v1('/garage/vehicles'))
        .set(bearer(userTok))
        .send({ vehicleConfigurationId: NIL }),
    );
    fail(
      'PATCH',
      '/garage/vehicles/{id}',
      403,
      await request(http)
        .patch(v1(`/garage/vehicles/${NIL}`))
        .set(bearer(userTok))
        .send({ nickname: 'Closed' }),
    );
    fail(
      'DELETE',
      '/garage/vehicles/{id}',
      403,
      await request(http)
        .delete(v1(`/garage/vehicles/${NIL}`))
        .set(bearer(userTok)),
    );
    process.env.VISION_ACCOUNT = 'open';
    process.env.VISION_GARAGE = 'open';
    delete process.env.VERCEL_ENV;
    process.env.GAP_PHASE = 'private';
    try {
      /* A suspended account is 401 on the profile routes too, as on
         GET /users/me: no documented 404 there. */
      fail(
        'GET',
        '/users/me/profile',
        401,
        await request(http).get(v1('/users/me/profile')).set(bearer(goneTok)),
      );
      fail(
        'PATCH',
        '/users/me/profile',
        401,
        await request(http)
          .patch(v1('/users/me/profile'))
          .set(bearer(goneTok))
          .send({ displayName: 'Gone' }),
      );
      fail(
        'PATCH',
        '/users/me/profile',
        400,
        await request(http)
          .patch(v1('/users/me/profile'))
          .set(bearer(userTok))
          .send({ handle: 'BAD HANDLE!' }),
      );
      /* The success suite gave the plain user the handle contract-plain. */
      fail(
        'PATCH',
        '/users/me/profile',
        409,
        await request(http)
          .patch(v1('/users/me/profile'))
          .set(bearer(userTok))
          .send({ displayName: 'Contract User', handle: 'contract-plain' }),
      );
      fail(
        'POST',
        '/garage/vehicles',
        400,
        await request(http)
          .post(v1('/garage/vehicles'))
          .set(bearer(userTok))
          .send({ vehicleConfigurationId: 'not-a-uuid' }),
      );
      fail(
        'POST',
        '/garage/vehicles',
        404,
        await request(http)
          .post(v1('/garage/vehicles'))
          .set(bearer(userTok))
          .send({ vehicleConfigurationId: NIL }),
      );
      fail(
        'PATCH',
        '/garage/vehicles/{id}',
        400,
        await request(http)
          .patch(v1('/garage/vehicles/not-a-uuid'))
          .set(bearer(userTok))
          .send({ nickname: 'Nope' }),
      );
      fail(
        'PATCH',
        '/garage/vehicles/{id}',
        404,
        await request(http)
          .patch(v1(`/garage/vehicles/${NIL}`))
          .set(bearer(userTok))
          .send({ nickname: 'Nope' }),
      );
      fail(
        'DELETE',
        '/garage/vehicles/{id}',
        400,
        await request(http).delete(v1('/garage/vehicles/not-a-uuid')).set(bearer(userTok)),
      );
      fail(
        'DELETE',
        '/garage/vehicles/{id}',
        404,
        await request(http)
          .delete(v1(`/garage/vehicles/${NIL}`))
          .set(bearer(userTok)),
      );
    } finally {
      const restore = (key: string, value: string | undefined) => {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      };
      restore('VISION_ACCOUNT', savedSurfaceEnv.account);
      restore('VISION_GARAGE', savedSurfaceEnv.garage);
      restore('VERCEL_ENV', savedSurfaceEnv.vercel);
      restore('GAP_PHASE', savedSurfaceEnv.phase);
    }

    // vehicles
    fail('GET', '/vehicles', 400, await request(http).get(v1('/vehicles?take=-5')));
    fail('GET', '/search', 400, await request(http).get(v1('/search')));
    fail('GET', '/vehicles/{id}', 400, await request(http).get(v1('/vehicles/not-a-uuid')));
    fail('GET', '/vehicles/{id}', 404, await request(http).get(v1(`/vehicles/${NIL}`)));

    // admin users
    fail('GET', '/admin/users', 401, await request(http).get(v1('/admin/users')));
    fail(
      'GET',
      '/admin/users',
      403,
      await request(http).get(v1('/admin/users')).set(bearer(plainTok)),
    );
    fail(
      'GET',
      '/admin/users',
      400,
      await request(http).get(v1('/admin/users?pageSize=0')).set(bearer(adminTok)),
    );
    fail(
      'GET',
      '/admin/users/{id}',
      400,
      await request(http).get(v1('/admin/users/x')).set(bearer(adminTok)),
    );
    fail('GET', '/admin/users/{id}', 401, await request(http).get(v1(`/admin/users/${NIL}`)));
    fail(
      'GET',
      '/admin/users/{id}',
      403,
      await request(http)
        .get(v1(`/admin/users/${NIL}`))
        .set(bearer(plainTok)),
    );
    fail(
      'GET',
      '/admin/users/{id}',
      404,
      await request(http)
        .get(v1(`/admin/users/${NIL}`))
        .set(bearer(adminTok)),
    );
    const roleUrl = (id: string) => v1(`/admin/users/${id}/roles`);
    fail(
      'PATCH',
      '/admin/users/{id}/roles',
      400,
      await request(http).patch(roleUrl(userId)).set(bearer(adminTok)).send({ roles: [] }),
    );
    fail(
      'PATCH',
      '/admin/users/{id}/roles',
      401,
      await request(http)
        .patch(roleUrl(userId))
        .send({ roles: ['user'] }),
    );
    fail(
      'PATCH',
      '/admin/users/{id}/roles',
      403,
      await request(http)
        .patch(roleUrl(userId))
        .set(bearer(plainTok))
        .send({ roles: ['user'] }),
    );
    fail(
      'PATCH',
      '/admin/users/{id}/roles',
      404,
      await request(http)
        .patch(roleUrl(NIL))
        .set(bearer(adminTok))
        .send({ roles: ['user'] }),
    );
    const rv = (id: string) => v1(`/admin/users/${id}/sessions/revoke`);
    fail(
      'POST',
      '/admin/users/{id}/sessions/revoke',
      400,
      await request(http).post(rv('x')).set(bearer(adminTok)),
    );
    fail('POST', '/admin/users/{id}/sessions/revoke', 401, await request(http).post(rv(NIL)));
    fail(
      'POST',
      '/admin/users/{id}/sessions/revoke',
      403,
      await request(http).post(rv(NIL)).set(bearer(plainTok)),
    );
    fail(
      'POST',
      '/admin/users/{id}/sessions/revoke',
      404,
      await request(http).post(rv(NIL)).set(bearer(adminTok)),
    );

    // moderation
    fail(
      'GET',
      '/admin/moderation/items',
      400,
      await request(http).get(v1('/admin/moderation/items?type=nope')).set(bearer(adminTok)),
    );
    fail(
      'GET',
      '/admin/moderation/items',
      401,
      await request(http).get(v1('/admin/moderation/items')),
    );
    fail(
      'GET',
      '/admin/moderation/items',
      403,
      await request(http).get(v1('/admin/moderation/items')).set(bearer(plainTok)),
    );
    const mod = (type: string, id: string) => v1(`/admin/moderation/items/${type}/${id}`);
    const body = { status: 'hidden', reason: 'contract error test' };
    fail(
      'PATCH',
      '/admin/moderation/items/{type}/{id}',
      400,
      await request(http).patch(mod('widget', NIL)).set(bearer(adminTok)).send(body),
    );
    fail(
      'PATCH',
      '/admin/moderation/items/{type}/{id}',
      401,
      await request(http).patch(mod('post', NIL)).send(body),
    );
    fail(
      'PATCH',
      '/admin/moderation/items/{type}/{id}',
      403,
      await request(http).patch(mod('post', NIL)).set(bearer(plainTok)).send(body),
    );
    fail(
      'PATCH',
      '/admin/moderation/items/{type}/{id}',
      404,
      await request(http).patch(mod('post', NIL)).set(bearer(adminTok)).send(body),
    );

    // Community reports, offer reports and penalties: the same admin guard
    // and validation shape on every queue, plus each resolver's 404.
    for (const path of [
      '/admin/moderation/reports',
      '/admin/moderation/offer-reports',
      '/admin/moderation/penalties',
    ]) {
      fail(
        'GET',
        path,
        400,
        await request(http)
          .get(v1(`${path}?status=nope`))
          .set(bearer(adminTok)),
      );
      fail('GET', path, 401, await request(http).get(v1(path)));
      fail('GET', path, 403, await request(http).get(v1(path)).set(bearer(plainTok)));
    }
    for (const [path, url, payload] of [
      [
        '/admin/moderation/reports/{id}',
        (id: string) => v1(`/admin/moderation/reports/${id}`),
        { action: 'resolved' },
      ],
      [
        '/admin/moderation/offer-reports/{id}',
        (id: string) => v1(`/admin/moderation/offer-reports/${id}`),
        { action: 'resolved' },
      ],
      [
        '/admin/moderation/penalties/{id}/revoke',
        (id: string) => v1(`/admin/moderation/penalties/${id}/revoke`),
        { reason: 'contract error test' },
      ],
    ] as const) {
      fail(
        'PATCH',
        path,
        400,
        await request(http).patch(url('x')).set(bearer(adminTok)).send(payload),
      );
      fail('PATCH', path, 401, await request(http).patch(url(NIL)).send(payload));
      fail(
        'PATCH',
        path,
        403,
        await request(http).patch(url(NIL)).set(bearer(plainTok)).send(payload),
      );
      fail(
        'PATCH',
        path,
        404,
        await request(http).patch(url(NIL)).set(bearer(adminTok)).send(payload),
      );
    }
    const penaltyBody = { userId: plainId, level: 'warn', reason: 'contract error test' };
    fail(
      'POST',
      '/admin/moderation/penalties',
      400,
      await request(http)
        .post(v1('/admin/moderation/penalties'))
        .set(bearer(adminTok))
        .send({ userId: 'x', level: 'nope', reason: 'x' }),
    );
    fail(
      'POST',
      '/admin/moderation/penalties',
      401,
      await request(http).post(v1('/admin/moderation/penalties')).send(penaltyBody),
    );
    fail(
      'POST',
      '/admin/moderation/penalties',
      403,
      await request(http)
        .post(v1('/admin/moderation/penalties'))
        .set(bearer(plainTok))
        .send(penaltyBody),
    );
    fail(
      'POST',
      '/admin/moderation/penalties',
      404,
      await request(http)
        .post(v1('/admin/moderation/penalties'))
        .set(bearer(adminTok))
        .send({ ...penaltyBody, userId: NIL }),
    );
    fail(
      'GET',
      '/moderation/me/penalties',
      401,
      await request(http).get(v1('/moderation/me/penalties')),
    );
    const offerReportBody = { category: 'other', reason: 'contract error test' };
    fail(
      'POST',
      '/part-offers/{id}/report',
      400,
      await request(http)
        .post(v1('/part-offers/x/report'))
        .set(bearer(plainTok))
        .send(offerReportBody),
    );
    fail(
      'POST',
      '/part-offers/{id}/report',
      401,
      await request(http)
        .post(v1(`/part-offers/${NIL}/report`))
        .send(offerReportBody),
    );
    fail(
      'POST',
      '/part-offers/{id}/report',
      404,
      await request(http)
        .post(v1(`/part-offers/${NIL}/report`))
        .set(bearer(plainTok))
        .send(offerReportBody),
    );

    // media (admin upload surface opened explicitly, as in the success suite)
    process.env.VISION_ADMIN_MEDIA_UPLOAD = 'open';
    fail(
      'POST',
      '/media',
      400,
      await request(http).post(v1('/media')).set(bearer(adminTok)).field('viewType', 'exterior'),
    );
    fail('POST', '/media', 401, await request(http).post(v1('/media')));
    fail('POST', '/media', 403, await request(http).post(v1('/media')).set(bearer(plainTok)));
    fail(
      'POST',
      '/media',
      404,
      await request(http)
        .post(v1('/media'))
        .set(bearer(adminTok))
        .set('X-Forwarded-For', '10.9.8.11')
        .attach('file', await png(), 'c.png')
        .attach('evidence', PDF(), 'e.pdf')
        .field('vehicleConfigurationId', NIL)
        .field('viewType', 'exterior')
        .field('licenseType', 'CC-BY-4.0')
        .field('sourceUrl', 'https://example.test/contract-synthetic')
        .field('sourceName', 'Contract synthetic')
        .field('commercialUseAllowed', 'true'),
    );
    for (const [method, tail] of [
      ['GET', 'licence'],
      ['PATCH', 'licence/revoke'],
    ] as const) {
      const route = `/media/{id}/${tail}`;
      const call = (id: string) =>
        method === 'GET'
          ? request(http).get(v1(`/media/${id}/${tail}`))
          : request(http).patch(v1(`/media/${id}/${tail}`));
      fail(method, route, 400, await call('x').set(bearer(adminTok)));
      fail(method, route, 401, await call(NIL));
      fail(method, route, 403, await call(NIL).set(bearer(plainTok)));
      fail(method, route, 404, await call(NIL).set(bearer(adminTok)));
    }

    // M2 WP14 (migration 0013): the currency routes. `convert` documents 400 for a
    // bad amount and 404 for a currency the table does not hold, and both are
    // reachable from a client, so both are exercised rather than excused.
    check('GET', '/currencies', 200, (await request(http).get(v1('/currencies')).expect(200)).body);
    check(
      'GET',
      '/currencies/convert',
      200,
      (await request(http).get(v1('/currencies/convert?amount=100&from=EGP&to=SAR')).expect(200))
        .body,
    );
    fail(
      'GET',
      '/currencies/convert',
      400,
      await request(http).get(v1('/currencies/convert?amount=abc&from=EGP&to=SAR')),
    );
    fail(
      'GET',
      '/currencies/convert',
      404,
      await request(http).get(v1('/currencies/convert?amount=100&from=EGP&to=GBP')),
    );
    // M2 WP44: the parts catalogue. Its operations are exercised here with one
    // published part of its own, and the 400 the list gives a bad query is exercised
    // rather than excused. The rows are written and removed inside this block, so the
    // contract suite leaves the database as it found it.
    {
      const ids = {
        brand: '9c000000-0000-4000-8000-000000000001',
        category: '9c000000-0000-4000-8000-000000000002',
        source: '9c000000-0000-4000-8000-000000000003',
      };
      const slug = 'contract-parts-fixture';
      await db.query(
        `INSERT INTO product_brands (id, name, slug) VALUES ($1,'Contract Parts Brand','contract-parts-brand')`,
        [ids.brand],
      );
      await db.query(
        `INSERT INTO data_sources (id, name, url) VALUES ($1,'Contract parts source','https://contract.invalid/parts')`,
        [ids.source],
      );
      await db.query(
        `INSERT INTO product_categories (id, code, name, source_id, source_url, source_fetched_at)
         VALUES ($1,'contract-parts-category','Contract parts category',$2,'https://contract.invalid/parts','2026-12-16')`,
        [ids.category, ids.source],
      );
      await db.query(
        `INSERT INTO products (product_brand_id, category_id, sku, name, slug, description, status,
                               source_id, source_url, source_fetched_at, verification_status)
         VALUES ($1,$2,'CONTRACT-1','Contract parts fixture',$3,'A fixture row.','published',$4,
                 'https://contract.invalid/parts','2026-12-16','unverified')`,
        [ids.brand, ids.category, slug, ids.source],
      );
      try {
        check('GET', '/parts', 200, (await request(http).get(v1('/parts')).expect(200)).body);
        check(
          'GET',
          '/parts/{slug}',
          200,
          (
            await request(http)
              .get(v1(`/parts/${slug}`))
              .expect(200)
          ).body,
        );
        check(
          'GET',
          '/part-brands',
          200,
          (await request(http).get(v1('/part-brands')).expect(200)).body,
        );
        check(
          'GET',
          '/part-categories',
          200,
          (await request(http).get(v1('/part-categories')).expect(200)).body,
        );
        fail('GET', '/parts', 400, await request(http).get(v1('/parts?take=not-a-number')));
        fail(
          'GET',
          '/parts/{slug}',
          404,
          await request(http).get(v1('/parts/no-such-part-at-all')),
        );
      } finally {
        await db.query(`DELETE FROM products WHERE slug = $1`, [slug]);
        await db.query(`DELETE FROM product_categories WHERE id = $1`, [ids.category]);
        await db.query(`DELETE FROM data_sources WHERE id = $1`, [ids.source]);
        await db.query(`DELETE FROM product_brands WHERE id = $1`, [ids.brand]);
      }
    }

    // WP15 contact + accounts: validation, the per-client limit, the admin-only
    // reads, and the duplicate identifier the table itself refuses.
    fail(
      'POST',
      '/contact',
      400,
      await request(http)
        .post(v1('/contact'))
        .set('X-Forwarded-For', '10.7.5.1')
        .send({ email: 'not-an-address' }),
    );
    let limitedContact: request.Response | undefined;
    for (let i = 0; i < 8; i++) {
      limitedContact = await request(http)
        .post(v1('/contact'))
        .set('X-Forwarded-For', '10.7.5.2')
        .send({ name: 'Rate', email: 'rate@j7.test', body: 'contract rate limit case' });
      if (limitedContact.status === 429) break;
    }
    fail('POST', '/contact', 429, limitedContact as request.Response);
    fail(
      'GET',
      '/contact/{id}',
      400,
      await request(http).get(v1('/contact/not-a-uuid')).set(bearer(adminTok)),
    );
    fail('GET', '/contact/{id}', 401, await request(http).get(v1(`/contact/${NIL}`)));
    fail(
      'GET',
      '/contact/{id}',
      403,
      await request(http)
        .get(v1(`/contact/${NIL}`))
        .set(bearer(plainTok)),
    );
    fail(
      'GET',
      '/contact/{id}',
      404,
      await request(http)
        .get(v1(`/contact/${NIL}`))
        .set(bearer(adminTok)),
    );
    fail(
      'POST',
      '/accounts',
      400,
      await request(http).post(v1('/accounts')).set(bearer(adminTok)).send({}),
    );
    fail(
      'POST',
      '/accounts',
      401,
      await request(http).post(v1('/accounts')).send({ email: 'anon@j7.test' }),
    );
    fail(
      'POST',
      '/accounts',
      403,
      await request(http)
        .post(v1('/accounts'))
        .set(bearer(plainTok))
        .send({ email: 'anon@j7.test' }),
    );
    fail(
      'POST',
      '/accounts',
      409,
      await request(http)
        .post(v1('/accounts'))
        .set(bearer(adminTok))
        .send({ email: 'contract-account@j7.test' }),
    );
    fail(
      'GET',
      '/accounts/{id}',
      400,
      await request(http).get(v1('/accounts/x')).set(bearer(adminTok)),
    );
    fail('GET', '/accounts/{id}', 401, await request(http).get(v1(`/accounts/${NIL}`)));
    fail(
      'GET',
      '/accounts/{id}',
      403,
      await request(http)
        .get(v1(`/accounts/${NIL}`))
        .set(bearer(plainTok)),
    );
    fail(
      'GET',
      '/accounts/{id}',
      404,
      await request(http)
        .get(v1(`/accounts/${NIL}`))
        .set(bearer(adminTok)),
    );
    const statusUrl = (id: string) => v1(`/contact/${id}/status`);
    fail(
      'PATCH',
      '/contact/{id}/status',
      400,
      await request(http).patch(statusUrl(NIL)).set(bearer(adminTok)).send({ status: 'done' }),
    );
    fail(
      'PATCH',
      '/contact/{id}/status',
      400,
      await request(http)
        .patch(v1('/contact/not-a-uuid/status'))
        .set(bearer(adminTok))
        .send({ status: 'closed' }),
    );
    fail(
      'PATCH',
      '/contact/{id}/status',
      401,
      await request(http).patch(statusUrl(NIL)).send({ status: 'closed' }),
    );
    fail(
      'PATCH',
      '/contact/{id}/status',
      403,
      await request(http).patch(statusUrl(NIL)).set(bearer(plainTok)).send({ status: 'closed' }),
    );
    fail(
      'PATCH',
      '/contact/{id}/status',
      404,
      await request(http).patch(statusUrl(NIL)).set(bearer(adminTok)).send({ status: 'closed' }),
    );

    // WP17 (0015) company CRM: the documented refusals on every route.
    const companyPath = (id: string) => v1(`/admin/companies/${id}`);
    fail(
      'GET',
      '/admin/companies',
      400,
      await request(http).get(v1('/admin/companies?on=15-12-2026')).set(bearer(adminTok)),
    );
    fail('GET', '/admin/companies', 401, await request(http).get(v1('/admin/companies')));
    fail(
      'GET',
      '/admin/companies',
      403,
      await request(http).get(v1('/admin/companies')).set(bearer(plainTok)),
    );
    fail(
      'GET',
      '/admin/companies/{id}',
      400,
      await request(http).get(companyPath('BMW Group')).set(bearer(adminTok)),
    );
    fail('GET', '/admin/companies/{id}', 401, await request(http).get(companyPath('bmw')));
    fail(
      'GET',
      '/admin/companies/{id}',
      403,
      await request(http).get(companyPath('bmw')).set(bearer(plainTok)),
    );
    fail(
      'GET',
      '/admin/companies/{id}',
      404,
      await request(http).get(companyPath('not-a-company')).set(bearer(adminTok)),
    );
    const touchBody = {
      direction: 'outbound',
      channel: 'email',
      occurredOn: inDays(3),
      contact: 'contract-touch@j7.test',
    };
    fail(
      'POST',
      '/admin/companies/{id}/touches',
      400,
      await request(http)
        .post(companyPath('bmw') + '/touches')
        .set(bearer(adminTok))
        .send(touchBody),
    );
    fail(
      'POST',
      '/admin/companies/{id}/touches',
      401,
      await request(http)
        .post(companyPath('bmw') + '/touches')
        .send({ ...touchBody, occurredOn: '2026-12-10' }),
    );
    fail(
      'POST',
      '/admin/companies/{id}/touches',
      403,
      await request(http)
        .post(companyPath('bmw') + '/touches')
        .set(bearer(plainTok))
        .send({ ...touchBody, occurredOn: '2026-12-10' }),
    );
    fail(
      'POST',
      '/admin/companies/{id}/touches',
      404,
      await request(http)
        .post(companyPath('not-a-company') + '/touches')
        .set(bearer(adminTok))
        .send({ ...touchBody, occurredOn: '2026-12-10' }),
    );
    fail(
      'POST',
      '/admin/companies/{id}/follow-up',
      400,
      await request(http)
        .post(companyPath('bmw') + '/follow-up')
        .set(bearer(adminTok))
        .send({ dueOn: '2026-12-01', reason: 'Contract test follow-up.' }),
    );
    fail(
      'POST',
      '/admin/companies/{id}/follow-up',
      401,
      await request(http)
        .post(companyPath('bmw') + '/follow-up')
        .send({ dueOn: inDays(30), reason: 'Contract test follow-up.' }),
    );
    fail(
      'POST',
      '/admin/companies/{id}/follow-up',
      403,
      await request(http)
        .post(companyPath('bmw') + '/follow-up')
        .set(bearer(plainTok))
        .send({ dueOn: inDays(30), reason: 'Contract test follow-up.' }),
    );
    fail(
      'POST',
      '/admin/companies/{id}/follow-up',
      404,
      await request(http)
        .post(companyPath('not-a-company') + '/follow-up')
        .set(bearer(adminTok))
        .send({ dueOn: inDays(30), reason: 'Contract test follow-up.' }),
    );
    fail(
      'GET',
      '/admin/companies/outreach/queue',
      400,
      await request(http)
        .get(v1('/admin/companies/outreach/queue?on=tomorrow'))
        .set(bearer(adminTok)),
    );
    fail(
      'GET',
      '/admin/companies/outreach/queue',
      401,
      await request(http).get(v1('/admin/companies/outreach/queue')),
    );
    fail(
      'GET',
      '/admin/companies/outreach/queue',
      403,
      await request(http).get(v1('/admin/companies/outreach/queue')).set(bearer(plainTok)),
    );

    // WP28: the push opt-in, the subscriptions and the preferences.
    const pushKey = await request(http).get(v1('/push/vapid-public-key')).expect(200);
    check('GET', '/push/vapid-public-key', 200, pushKey.body);
    const pushEndpoint = 'https://push.example.test/contract/wp28';
    const pushKeys = { p256dh: 'B' + 'a'.repeat(86), auth: 'c'.repeat(22) };
    const subscribe = (endpoint: string, tok?: string) => {
      const req = request(http).post(v1('/push/subscriptions')).send({ endpoint, keys: pushKeys });
      return tok ? req.set(bearer(tok)) : req;
    };
    check(
      'POST',
      '/push/subscriptions',
      201,
      (await subscribe(pushEndpoint, userTok).expect(201)).body,
    );
    fail(
      'POST',
      '/push/subscriptions',
      400,
      await subscribe('http://push.example.test/contract/wp28', userTok),
    );
    fail('POST', '/push/subscriptions', 401, await subscribe(pushEndpoint));
    check(
      'GET',
      '/push/subscriptions',
      200,
      (await request(http).get(v1('/push/subscriptions')).set(bearer(userTok)).expect(200)).body,
    );
    fail('GET', '/push/subscriptions', 401, await request(http).get(v1('/push/subscriptions')));
    check(
      'GET',
      '/push/preferences',
      200,
      (await request(http).get(v1('/push/preferences')).set(bearer(userTok)).expect(200)).body,
    );
    fail('GET', '/push/preferences', 401, await request(http).get(v1('/push/preferences')));
    check(
      'POST',
      '/push/preferences',
      200,
      (
        await request(http)
          .post(v1('/push/preferences'))
          .set(bearer(userTok))
          .send({ productNews: true })
          .expect(200)
      ).body,
    );
    fail(
      'POST',
      '/push/preferences',
      400,
      await request(http)
        .post(v1('/push/preferences'))
        .set(bearer(userTok))
        .send({ productNews: 'yes' }),
    );
    fail(
      'POST',
      '/push/preferences',
      401,
      await request(http).post(v1('/push/preferences')).send({ productNews: true }),
    );
    check(
      'POST',
      '/push/subscriptions/revoke',
      204,
      (
        await request(http)
          .post(v1('/push/subscriptions/revoke'))
          .set(bearer(userTok))
          .send({ endpoint: pushEndpoint })
          .expect(204)
      ).body,
    );
    fail(
      'POST',
      '/push/subscriptions/revoke',
      400,
      await request(http).post(v1('/push/subscriptions/revoke')).set(bearer(userTok)).send({}),
    );
    fail(
      'POST',
      '/push/subscriptions/revoke',
      401,
      await request(http).post(v1('/push/subscriptions/revoke')).send({ endpoint: pushEndpoint }),
    );
    fail(
      'POST',
      '/push/subscriptions/revoke',
      404,
      await request(http)
        .post(v1('/push/subscriptions/revoke'))
        .set(bearer(userTok))
        .send({ endpoint: 'https://push.example.test/contract/never' }),
    );
    // ---- WP12: the admin review console ----
    // Fixtures: an approved licence with evidence, a picture on it, a picture on a
    // licence nobody approved, a 3D model, and three engine configurations to review.
    const lic = randomUUID();
    const evidence = randomUUID();
    const pendingLic = randomUUID();
    const picture = randomUUID();
    const picturePending = randomUUID();
    const model = randomUUID();
    const rows = [randomUUID(), randomUUID(), randomUUID()];
    const engine = (await db.query<{ id: string }>('SELECT id FROM engines LIMIT 1')).rows[0].id;
    const generation = (await db.query<{ id: string }>('SELECT id FROM generations LIMIT 1'))
      .rows[0].id;
    await db.query(
      `INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256)
       VALUES ($1,'contract/evidence.pdf','application/pdf',1,repeat('f',64))`,
      [evidence],
    );
    await db.query(
      `INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed,
                                   attribution_required, evidence_media_asset_id)
       VALUES ($1,'Unsplash','https://example.test/unsplash','contract fixture',true,false,$2)`,
      [lic, evidence],
    );
    await db.query(`SELECT fn_approve_verified('asset_licenses', $1, 90, $2, 'contract fixture')`, [
      lic,
      (await db.query<{ id: string }>(`SELECT id FROM users WHERE email = 'j7-admin@example.test'`))
        .rows[0].id,
    ]);
    await db.query(
      `INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed)
       VALUES ($1,'Unsplash','https://example.test/pending','contract pending',true)`,
      [pendingLic],
    );
    await db.query(
      `INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256, alt_text, license_id)
       VALUES ($1,'contract/photo.jpg','image/jpeg',1024,repeat('1',64),'contract photo',$2),
              ($3,'contract/photo-2.jpg','image/jpeg',2048,repeat('2',64),'contract pending',$4)`,
      [picture, lic, picturePending, pendingLic],
    );
    await db.query(
      `INSERT INTO vehicle_3d_models (id, generation_id, name, poly_count)
       VALUES ($1,$2,'contract review model',90000)`,
      [model, generation],
    );
    for (const id of rows)
      await db.query(
        `INSERT INTO engine_configurations (id, engine_id, name) VALUES ($1,$2,'contract review row')`,
        [id, engine],
      );

    const summary = await request(http).get(v1('/admin/summary')).set(bearer(adminTok)).expect(200);
    check('GET', '/admin/summary', 200, summary.body);
    fail('GET', '/admin/summary', 401, await request(http).get(v1('/admin/summary')));
    fail(
      'GET',
      '/admin/summary',
      403,
      await request(http).get(v1('/admin/summary')).set(bearer(plainTok)),
    );

    const reviewSummary = await request(http)
      .get(v1('/admin/review/summary'))
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/admin/review/summary', 200, reviewSummary.body);
    fail('GET', '/admin/review/summary', 401, await request(http).get(v1('/admin/review/summary')));
    fail(
      'GET',
      '/admin/review/summary',
      403,
      await request(http).get(v1('/admin/review/summary')).set(bearer(plainTok)),
    );

    const queue = await request(http)
      .get(v1('/admin/review/asset_licenses'))
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/admin/review/{table}', 200, queue.body);
    fail(
      'GET',
      '/admin/review/{table}',
      400,
      await request(http).get(v1('/admin/review/users')).set(bearer(adminTok)),
    );
    fail(
      'GET',
      '/admin/review/{table}',
      401,
      await request(http).get(v1('/admin/review/asset_licenses')),
    );
    fail(
      'GET',
      '/admin/review/{table}',
      403,
      await request(http).get(v1('/admin/review/asset_licenses')).set(bearer(plainTok)),
    );

    const bulkOk = await request(http)
      .post(v1('/admin/review/engine_configurations/bulk-approve'))
      .set(bearer(adminTok))
      .send({ ids: [rows[2]], reason: 'contract bulk approval' })
      .expect(200);
    check('POST', '/admin/review/{table}/bulk-approve', 200, bulkOk.body);
    fail(
      'POST',
      '/admin/review/{table}/bulk-approve',
      400,
      await request(http)
        .post(v1('/admin/review/engine_configurations/bulk-approve'))
        .set(bearer(adminTok))
        .send({ ids: [], reason: 'no ids at all' }),
    );
    fail(
      'POST',
      '/admin/review/{table}/bulk-approve',
      401,
      await request(http)
        .post(v1('/admin/review/engine_configurations/bulk-approve'))
        .send({ ids: [rows[2]], reason: 'no token here' }),
    );
    fail(
      'POST',
      '/admin/review/{table}/bulk-approve',
      403,
      await request(http)
        .post(v1('/admin/review/engine_configurations/bulk-approve'))
        .set(bearer(plainTok))
        .send({ ids: [rows[2]], reason: 'plain user' }),
    );

    const approved = await request(http)
      .post(v1(`/admin/review/engine_configurations/${rows[0]}/approve`))
      .set(bearer(adminTok))
      .send({ reason: 'contract approval' })
      .expect(200);
    check('POST', '/admin/review/{table}/{id}/approve', 200, approved.body);
    fail(
      'POST',
      '/admin/review/{table}/{id}/approve',
      400,
      await request(http)
        .post(v1(`/admin/review/engine_configurations/${rows[0]}/approve`))
        .set(bearer(adminTok))
        .send({ reason: 'x' }),
    );
    fail(
      'POST',
      '/admin/review/{table}/{id}/approve',
      401,
      await request(http)
        .post(v1(`/admin/review/engine_configurations/${rows[0]}/approve`))
        .send({ reason: 'no token here' }),
    );
    fail(
      'POST',
      '/admin/review/{table}/{id}/approve',
      403,
      await request(http)
        .post(v1(`/admin/review/engine_configurations/${rows[0]}/approve`))
        .set(bearer(plainTok))
        .send({ reason: 'plain user' }),
    );
    fail(
      'POST',
      '/admin/review/{table}/{id}/approve',
      404,
      await request(http)
        .post(v1(`/admin/review/engine_configurations/${NIL}/approve`))
        .set(bearer(adminTok))
        .send({ reason: 'no such row' }),
    );
    fail(
      'POST',
      '/admin/review/{table}/{id}/approve',
      409,
      await request(http)
        .post(v1(`/admin/review/engine_configurations/${rows[0]}/approve`))
        .set(bearer(adminTok))
        .send({ reason: 'already approved once' }),
    );

    const rejected = await request(http)
      .post(v1(`/admin/review/engine_configurations/${rows[1]}/reject`))
      .set(bearer(adminTok))
      .send({ reason: 'contract rejection' })
      .expect(200);
    check('POST', '/admin/review/{table}/{id}/reject', 200, rejected.body);
    fail(
      'POST',
      '/admin/review/{table}/{id}/reject',
      400,
      await request(http)
        .post(v1(`/admin/review/engine_configurations/${rows[1]}/reject`))
        .set(bearer(adminTok))
        .send({ reason: 'x' }),
    );
    fail(
      'POST',
      '/admin/review/{table}/{id}/reject',
      401,
      await request(http)
        .post(v1(`/admin/review/engine_configurations/${rows[1]}/reject`))
        .send({ reason: 'no token here' }),
    );
    fail(
      'POST',
      '/admin/review/{table}/{id}/reject',
      403,
      await request(http)
        .post(v1(`/admin/review/engine_configurations/${rows[1]}/reject`))
        .set(bearer(plainTok))
        .send({ reason: 'plain user' }),
    );
    fail(
      'POST',
      '/admin/review/{table}/{id}/reject',
      404,
      await request(http)
        .post(v1(`/admin/review/engine_configurations/${NIL}/reject`))
        .set(bearer(adminTok))
        .send({ reason: 'no such row' }),
    );

    const trail = await request(http).get(v1('/admin/audit')).set(bearer(adminTok)).expect(200);
    check('GET', '/admin/audit', 200, trail.body);
    fail(
      'GET',
      '/admin/audit',
      400,
      await request(http).get(v1('/admin/audit?table=users')).set(bearer(adminTok)),
    );
    fail('GET', '/admin/audit', 401, await request(http).get(v1('/admin/audit')));
    fail(
      'GET',
      '/admin/audit',
      403,
      await request(http).get(v1('/admin/audit')).set(bearer(plainTok)),
    );

    const actions = await request(http)
      .get(v1('/admin/audit/actions'))
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/admin/audit/actions', 200, actions.body);
    fail('GET', '/admin/audit/actions', 401, await request(http).get(v1('/admin/audit/actions')));
    fail(
      'GET',
      '/admin/audit/actions',
      403,
      await request(http).get(v1('/admin/audit/actions')).set(bearer(plainTok)),
    );

    const companies = await request(http)
      .get(v1('/admin/manufacturers'))
      .set(bearer(adminTok))
      .expect(200);
    check('GET', '/admin/manufacturers', 200, companies.body);
    fail('GET', '/admin/manufacturers', 401, await request(http).get(v1('/admin/manufacturers')));
    fail(
      'GET',
      '/admin/manufacturers',
      403,
      await request(http).get(v1('/admin/manufacturers')).set(bearer(plainTok)),
    );

    const companyId = companies.body.items[0].id as string;
    const companyOff = await request(http)
      .patch(v1(`/admin/manufacturers/${companyId}`))
      .set(bearer(adminTok))
      .send({ is_active: false })
      .expect(200);
    check('PATCH', '/admin/manufacturers/{id}', 200, companyOff.body);
    await request(http)
      .patch(v1(`/admin/manufacturers/${companyId}`))
      .set(bearer(adminTok))
      .send({ is_active: true })
      .expect(200);
    fail(
      'PATCH',
      '/admin/manufacturers/{id}',
      400,
      await request(http)
        .patch(v1(`/admin/manufacturers/${companyId}`))
        .set(bearer(adminTok))
        .send({ is_active: 'not a boolean' }),
    );
    fail(
      'PATCH',
      '/admin/manufacturers/{id}',
      401,
      await request(http)
        .patch(v1(`/admin/manufacturers/${companyId}`))
        .send({ is_active: false }),
    );
    fail(
      'PATCH',
      '/admin/manufacturers/{id}',
      403,
      await request(http)
        .patch(v1(`/admin/manufacturers/${companyId}`))
        .set(bearer(plainTok))
        .send({ is_active: false }),
    );
    fail(
      'PATCH',
      '/admin/manufacturers/{id}',
      404,
      await request(http)
        .patch(v1(`/admin/manufacturers/${NIL}`))
        .set(bearer(adminTok))
        .send({ is_active: false }),
    );

    const pictures = await request(http).get(v1('/admin/images')).set(bearer(adminTok)).expect(200);
    check('GET', '/admin/images', 200, pictures.body);
    fail('GET', '/admin/images', 401, await request(http).get(v1('/admin/images')));
    fail(
      'GET',
      '/admin/images',
      403,
      await request(http).get(v1('/admin/images')).set(bearer(plainTok)),
    );

    const shown = await request(http)
      .patch(v1(`/admin/images/${picture}/display`))
      .set(bearer(adminTok))
      .send({ display_status: 'displayed', reason: 'Unsplash License, recorded in the row' })
      .expect(200);
    check('PATCH', '/admin/images/{id}/display', 200, shown.body);
    fail(
      'PATCH',
      '/admin/images/{id}/display',
      400,
      await request(http)
        .patch(v1(`/admin/images/${picture}/display`))
        .set(bearer(adminTok))
        .send({ display_status: 'displayed' }),
    );
    fail(
      'PATCH',
      '/admin/images/{id}/display',
      401,
      await request(http)
        .patch(v1(`/admin/images/${picture}/display`))
        .send({ display_status: 'not_displayed' }),
    );
    fail(
      'PATCH',
      '/admin/images/{id}/display',
      403,
      await request(http)
        .patch(v1(`/admin/images/${picture}/display`))
        .set(bearer(plainTok))
        .send({ display_status: 'not_displayed' }),
    );
    fail(
      'PATCH',
      '/admin/images/{id}/display',
      404,
      await request(http)
        .patch(v1(`/admin/images/${NIL}/display`))
        .set(bearer(adminTok))
        .send({ display_status: 'not_displayed' }),
    );
    fail(
      'PATCH',
      '/admin/images/{id}/display',
      409,
      await request(http)
        .patch(v1(`/admin/images/${picturePending}/display`))
        .set(bearer(adminTok))
        .send({ display_status: 'displayed', reason: 'Unsplash License, but not approved yet' }),
    );

    const models = await request(http).get(v1('/admin/3d')).set(bearer(adminTok)).expect(200);
    check('GET', '/admin/3d', 200, models.body);
    fail('GET', '/admin/3d', 401, await request(http).get(v1('/admin/3d')));
    fail('GET', '/admin/3d', 403, await request(http).get(v1('/admin/3d')).set(bearer(plainTok)));

    const archived = await request(http)
      .patch(v1(`/admin/3d/${model}`))
      .set(bearer(adminTok))
      .send({ status: 'archived' })
      .expect(200);
    check('PATCH', '/admin/3d/{id}', 200, archived.body);
    fail(
      'PATCH',
      '/admin/3d/{id}',
      400,
      await request(http)
        .patch(v1(`/admin/3d/${model}`))
        .set(bearer(adminTok))
        .send({ status: 'published' }),
    );
    fail(
      'PATCH',
      '/admin/3d/{id}',
      401,
      await request(http)
        .patch(v1(`/admin/3d/${model}`))
        .send({ status: 'archived' }),
    );
    fail(
      'PATCH',
      '/admin/3d/{id}',
      403,
      await request(http)
        .patch(v1(`/admin/3d/${model}`))
        .set(bearer(plainTok))
        .send({ status: 'archived' }),
    );
    fail(
      'PATCH',
      '/admin/3d/{id}',
      404,
      await request(http)
        .patch(v1(`/admin/3d/${NIL}`))
        .set(bearer(adminTok))
        .send({ status: 'archived' }),
    );
    // A draft model with no licence is refused with 409, not with a constraint error.
    const draftModel = randomUUID();
    await db.query(
      `INSERT INTO vehicle_3d_models (id, generation_id, name) VALUES ($1,$2,'contract draft model')`,
      [draftModel, generation],
    );
    fail(
      'PATCH',
      '/admin/3d/{id}',
      409,
      await request(http)
        .patch(v1(`/admin/3d/${draftModel}`))
        .set(bearer(adminTok))
        .send({ status: 'published' }),
    );

    // The fixtures go again: a licence and a picture reference each other, so both
    // references are cleared first.
    await db.query('DELETE FROM engine_configurations WHERE id = ANY($1::uuid[])', [rows]);
    await db.query('DELETE FROM vehicle_3d_models WHERE id = ANY($1::uuid[])', [
      [model, draftModel],
    ]);
    await db.query(
      `UPDATE media_assets SET license_id = NULL, display_status = 'not_displayed'
        WHERE id = ANY($1::uuid[])`,
      [[picture, picturePending]],
    );
    await db.query('DELETE FROM asset_licenses WHERE id = ANY($1::uuid[])', [[lic, pendingLic]]);
    await db.query('DELETE FROM media_assets WHERE id = ANY($1::uuid[])', [
      [picture, picturePending, evidence],
    ]);
  }, 120_000);

  it('no documented response is left unexercised', () => {
    const missing: string[] = [];
    for (const [path, ops] of Object.entries(committed.paths))
      for (const [method, op] of Object.entries(ops))
        for (const status of Object.keys(op.responses ?? {})) {
          const key = `${method.toUpperCase()} ${path} ${status}`;
          if (!exercised.has(key) && !NOT_EXERCISED.has(key)) missing.push(key);
        }
    expect(missing).toEqual([]);
  });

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
