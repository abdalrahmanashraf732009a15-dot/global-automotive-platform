import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp, createUser, pool, v1 } from './helpers';

const PW = 'test-password-fake-000';
let ipCounter = 0;
const fwd = () => `10.14.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

/**
 * WP12: the admin review console's API.
 *
 * The suite drives the real database, because the point of these routes is the
 * gate each write has to pass: fn_approve_verified() for a verification row, the
 * media display guard for a picture, the licence guard for a 3D model. A unit
 * test with a mocked client would prove none of it.
 */
describe('admin review console (WP12)', () => {
  let app: INestApplication;
  const p = pool();
  let adminTok: string;
  let moderatorTok: string;
  let userTok: string;
  let adminId: string;

  const ids = {
    licence: randomUUID(),
    licence3d: randomUUID(),
    evidence: randomUUID(),
    unapprovedLicence: randomUUID(),
    image: randomUUID(),
    imageNoLicence: randomUUID(),
    model: randomUUID(),
    config: randomUUID(),
    rejected: randomUUID(),
    bulkA: randomUUID(),
    bulkB: randomUUID(),
  };
  let engineId: string;
  let generationId: string;

  beforeAll(async () => {
    app = await createApp();
    adminId = await createUser(p, 'wp12-admin@example.test', PW, { role: 'admin' });
    await createUser(p, 'wp12-moderator@example.test', PW, { role: 'moderator' });
    await createUser(p, 'wp12-user@example.test', PW, { role: 'user' });
    const login = async (email: string) =>
      (
        await request(app.getHttpServer())
          .post(v1('/auth/login'))
          .set('X-Forwarded-For', fwd())
          .send({ email, password: PW })
          .expect(200)
      ).body.access as string;
    adminTok = await login('wp12-admin@example.test');
    moderatorTok = await login('wp12-moderator@example.test');
    userTok = await login('wp12-user@example.test');

    const seeded = await p.query<{ engine: string; generation: string }>(
      `SELECT (SELECT id FROM engines LIMIT 1) AS engine,
              (SELECT id FROM generations LIMIT 1) AS generation`,
    );
    engineId = seeded.rows[0].engine;
    generationId = seeded.rows[0].generation;

    // An approved licence with evidence, the only shape a picture may be shown on.
    await p.query(
      `INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256)
       VALUES ($1,'wp12/evidence.pdf','application/pdf',1,repeat('c',64))`,
      [ids.evidence],
    );
    await p.query(
      `INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed,
                                   attribution_required, attribution_text, evidence_media_asset_id)
       VALUES ($1,'Pexels','https://example.test/pexels','WP12 fixture',true,false,NULL,$2)`,
      [ids.licence, ids.evidence],
    );
    await p.query(`SELECT fn_approve_verified('asset_licenses', $1, 90, $2, 'WP12 fixture')`, [
      ids.licence,
      adminId,
    ]);
    // A 3D licence (order 068 §4): license_guard() refuses a 2d licence on a 3D row, so the
    // model below needs one that is scoped for it.
    await p.query(
      `INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed,
                                   attribution_required, attribution_text, evidence_media_asset_id, license_scope)
       VALUES ($1,'CC-BY-4.0','https://example.test/licence3d','WP12 fixture',true,true,'WP12 fixture',$2,'3d')`,
      [ids.licence3d, ids.evidence],
    );
    await p.query(`SELECT fn_approve_verified('asset_licenses', $1, 90, $2, 'WP12 fixture')`, [
      ids.licence3d,
      adminId,
    ]);
    // A licence nobody approved, for the refusal paths.
    await p.query(
      `INSERT INTO asset_licenses (id, license_type, source_url, source_name, commercial_use_allowed, license_scope)
       VALUES ($1,'Pexels','https://example.test/pending','WP12 pending',true,'3d')`,
      [ids.unapprovedLicence],
    );
    await p.query(
      `INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256, alt_text, license_id)
       VALUES ($1,'wp12/photo.jpg','image/jpeg',2048,repeat('d',64),'WP12 photo',$2),
              ($3,'wp12/photo-2.jpg','image/jpeg',4096,repeat('e',64),'WP12 photo without licence',NULL)`,
      [ids.image, ids.licence, ids.imageNoLicence],
    );
    await p.query(
      `INSERT INTO vehicle_3d_models (id, generation_id, name, status, poly_count)
       VALUES ($1,$2,'WP12 review model','draft',120000)`,
      [ids.model, generationId],
    );
    for (const id of [ids.config, ids.rejected, ids.bulkA, ids.bulkB]) {
      await p.query(
        `INSERT INTO engine_configurations (id, engine_id, name) VALUES ($1,$2,'WP12 review row')`,
        [id, engineId],
      );
    }
  }, 120_000);

  afterAll(async () => {
    await p.query('DELETE FROM engine_configurations WHERE id = ANY($1::uuid[])', [
      [ids.config, ids.rejected, ids.bulkA, ids.bulkB],
    ]);
    await p.query('DELETE FROM vehicle_3d_models WHERE id = $1', [ids.model]);
    // The two references point at each other (a picture carries its licence, a
    // licence carries its evidence picture), so both are cleared before either
    // row goes.
    await p.query(
      `UPDATE media_assets SET license_id = NULL, display_status = 'not_displayed'
        WHERE id = ANY($1::uuid[])`,
      [[ids.image, ids.imageNoLicence]],
    );
    // The licence goes before the picture it names as evidence: clearing that
    // column on a verified licence is what ck_license_verified_fields refuses.
    await p.query('DELETE FROM asset_licenses WHERE id = ANY($1::uuid[])', [
      [ids.licence, ids.licence3d, ids.unapprovedLicence],
    ]);
    await p.query('DELETE FROM media_assets WHERE id = ANY($1::uuid[])', [
      [ids.image, ids.imageNoLicence, ids.evidence],
    ]);
    await p.end();
    await app.close();
  });

  const as = (tok: string) => ({ Authorization: `Bearer ${tok}` });

  it('guard matrix: every console route is admin-only', async () => {
    const routes: [string, string, unknown?][] = [
      ['get', '/admin/summary'],
      ['get', '/admin/review/summary'],
      ['get', '/admin/review/asset_licenses'],
      ['post', '/admin/review/asset_licenses/bulk-approve', { ids: [randomUUID()], reason: 'x' }],
      [
        'post',
        `/admin/review/engine_configurations/${randomUUID()}/approve`,
        { reason: 'checked' },
      ],
      ['post', `/admin/review/engine_configurations/${randomUUID()}/reject`, { reason: 'checked' }],
      ['get', '/admin/audit'],
      ['get', '/admin/audit/actions'],
      ['get', '/admin/manufacturers'],
      ['patch', `/admin/manufacturers/${randomUUID()}`, { is_active: false }],
      ['get', '/admin/images'],
      ['patch', `/admin/images/${randomUUID()}/display`, { display_status: 'not_displayed' }],
      ['get', '/admin/3d'],
      ['patch', `/admin/3d/${randomUUID()}`, { status: 'archived' }],
    ];
    for (const [method, path, body] of routes) {
      const call = (tok: string | null) => {
        const verbs = request(app.getHttpServer()) as unknown as Record<
          string,
          (p: string) => request.Test
        >;
        const req = verbs[method](v1(path)).set('X-Forwarded-For', fwd());
        if (tok) req.set(as(tok));
        return body === undefined ? req : req.send(body as object);
      };
      await call(null).expect(401);
      await call(userTok).expect(403);
      await call(moderatorTok).expect(403);
    }
    await request(app.getHttpServer())
      .get(v1('/admin/summary'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
  });

  it('the summary lists all eleven tables and their pending counts', async () => {
    const res = await request(app.getHttpServer())
      .get(v1('/admin/summary'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    expect(res.body.review).toHaveLength(11);
    const tables = res.body.review.map((t: { table: string }) => t.table);
    expect(tables).toEqual(
      expect.arrayContaining([
        'asset_licenses',
        'engine_configurations',
        'vehicle_configurations',
        'dimensions',
        'vehicle_specifications',
        'vehicle_slot_options',
        'compatibility_records',
        'media_assets',
        'vehicle_images',
        'vehicle_3d_models',
        'assets_3d',
      ]),
    );
    const engines = res.body.review.find(
      (t: { table: string }) => t.table === 'engine_configurations',
    );
    expect(engines.pending).toBeGreaterThanOrEqual(4);
    expect(engines.kind).toBe('verification');
    expect(res.body.pending).toBeGreaterThanOrEqual(4);
  });

  it('a table that is not reviewable, and a status that table does not have, are refused', async () => {
    const unknown = await request(app.getHttpServer())
      .get(v1('/admin/review/users'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(400);
    expect(unknown.body.code).toBe('INVALID_TABLE');
    const wrongStatus = await request(app.getHttpServer())
      .get(v1('/admin/review/media_assets?status=verified'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(400);
    expect(wrongStatus.body.code).toBe('INVALID_STATUS');
  });

  it('the queue lists rows with their licence facts and filters by status', async () => {
    const res = await request(app.getHttpServer())
      .get(v1('/admin/review/media_assets?status=not_displayed&pageSize=100'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    expect(res.body.kind).toBe('display');
    expect(res.body.total).toBeGreaterThanOrEqual(2);
    const ours = res.body.items.find((row: { id: string }) => row.id === ids.image);
    expect(ours.status).toBe('not_displayed');
    expect(ours.licence.type).toBe('Pexels');
    expect(ours.licence.family).toBe('Pexels License');
    expect(ours.licence.approved).toBe(true);
    const withoutLicence = res.body.items.find(
      (row: { id: string }) => row.id === ids.imageNoLicence,
    );
    expect(withoutLicence.licence).toBeNull();
  });

  it('approving a verification row goes through fn_approve_verified and records the reviewer', async () => {
    const res = await request(app.getHttpServer())
      .post(v1(`/admin/review/engine_configurations/${ids.config}/approve`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ reason: 'checked against the manufacturer sheet', confidence: 95 })
      .expect(200);
    expect(res.body.status).toBe('verified');
    const row = await p.query<{ verification_status: string; verified_by: string }>(
      'SELECT verification_status, verified_by FROM engine_configurations WHERE id = $1',
      [ids.config],
    );
    expect(row.rows[0].verification_status).toBe('verified');
    expect(row.rows[0].verified_by).toBe(adminId);
    const trail = await p.query<{ reviewer: string; reason: string; new_status: string }>(
      `SELECT reviewer, reason, new_status FROM verification_audit
        WHERE table_name = 'engine_configurations' AND record_id = $1 ORDER BY at DESC, id DESC LIMIT 1`,
      [ids.config],
    );
    expect(trail.rows[0].reviewer).toBe(adminId);
    expect(trail.rows[0].reason).toBe('checked against the manufacturer sheet');
    expect(trail.rows[0].new_status).toBe('verified');
    const actions = await p.query(
      `SELECT changes FROM audit_logs WHERE action = 'admin.review.approve' AND entity_id = $1`,
      [ids.config],
    );
    expect(actions.rows[0].changes.before).toBe('unverified');
    expect(actions.rows[0].changes.confidence).toBe(95);
    // The same row cannot be approved twice.
    const again = await request(app.getHttpServer())
      .post(v1(`/admin/review/engine_configurations/${ids.config}/approve`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ reason: 'checked again' })
      .expect(409);
    expect(again.body.code).toBe('ALREADY_VERIFIED');
  });

  it('a licence with no evidence is refused, and so is a missing row', async () => {
    const res = await request(app.getHttpServer())
      .post(v1(`/admin/review/asset_licenses/${ids.unapprovedLicence}/approve`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ reason: 'looks fine to me' })
      .expect(409);
    expect(res.body.code).toBe('LICENCE_EVIDENCE_REQUIRED');
    const missing = await request(app.getHttpServer())
      .post(v1(`/admin/review/engine_configurations/${randomUUID()}/approve`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ reason: 'nothing there' })
      .expect(404);
    expect(missing.body.code).toBe('RECORD_NOT_FOUND');
  });

  it('rejecting a row records who refused it and why', async () => {
    const res = await request(app.getHttpServer())
      .post(v1(`/admin/review/engine_configurations/${ids.rejected}/reject`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ reason: 'the power figure contradicts the source' })
      .expect(200);
    expect(res.body.status).toBe('rejected');
    const trail = await p.query<{ reviewer: string; reason: string; new_status: string }>(
      `SELECT reviewer, reason, new_status FROM verification_audit
        WHERE table_name = 'engine_configurations' AND record_id = $1 ORDER BY at DESC, id DESC LIMIT 1`,
      [ids.rejected],
    );
    expect(trail.rows[0]).toMatchObject({
      reviewer: adminId,
      reason: 'the power figure contradicts the source',
      new_status: 'rejected',
    });
  });

  it('a reason shorter than three characters is a validation failure', async () => {
    const res = await request(app.getHttpServer())
      .post(v1(`/admin/review/engine_configurations/${ids.bulkA}/reject`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ reason: 'no' })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('bulk approval approves what it can and reports each refusal by id', async () => {
    const missing = randomUUID();
    const res = await request(app.getHttpServer())
      .post(v1('/admin/review/engine_configurations/bulk-approve'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({
        ids: [ids.bulkA, ids.bulkB, missing, ids.bulkA],
        reason: 'batch checked against the sheet',
      })
      .expect(200);
    expect(res.body.approved).toBe(2);
    expect(res.body.requested).toBe(3); // the duplicate id is collapsed
    expect(res.body.failed).toHaveLength(1);
    expect(res.body.failed[0]).toMatchObject({ id: missing, code: 'RECORD_NOT_FOUND' });
    const rows = await p.query<{ verification_status: string }>(
      'SELECT verification_status FROM engine_configurations WHERE id = ANY($1::uuid[])',
      [[ids.bulkA, ids.bulkB]],
    );
    for (const row of rows.rows) expect(row.verification_status).toBe('verified');
  });

  it('bulk approval refuses more than five hundred rows before touching any', async () => {
    const res = await request(app.getHttpServer())
      .post(v1('/admin/review/engine_configurations/bulk-approve'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ ids: Array.from({ length: 501 }, () => randomUUID()), reason: 'too many at once' })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('the audit viewer filters by table and by reviewer', async () => {
    const res = await request(app.getHttpServer())
      .get(v1(`/admin/audit?table=engine_configurations&reviewer=${adminId}`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    expect(res.body.total).toBeGreaterThanOrEqual(3);
    for (const row of res.body.items) {
      expect(row.table_name).toBe('engine_configurations');
      expect(row.reviewer).toBe(adminId);
    }
    const bad = await request(app.getHttpServer())
      .get(v1('/admin/audit?table=users'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(400);
    expect(bad.body.code).toBe('INVALID_TABLE');
    const actions = await request(app.getHttpServer())
      .get(v1('/admin/audit/actions?action=admin.review.approve'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    expect(actions.body.total).toBeGreaterThanOrEqual(1);
  });

  it('a picture is displayed only with a reason naming its licence family', async () => {
    const noReason = await request(app.getHttpServer())
      .patch(v1(`/admin/images/${ids.image}/display`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ display_status: 'displayed' })
      .expect(400);
    expect(noReason.body.code).toBe('REASON_REQUIRED');
    const wrongReason = await request(app.getHttpServer())
      .patch(v1(`/admin/images/${ids.image}/display`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ display_status: 'displayed', reason: 'looks fine' })
      .expect(400);
    expect(wrongReason.body.code).toBe('REASON_MUST_NAME_LICENCE');
    const noLicence = await request(app.getHttpServer())
      .patch(v1(`/admin/images/${ids.imageNoLicence}/display`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ display_status: 'displayed', reason: 'Pexels License recorded' })
      .expect(400);
    expect(noLicence.body.code).toBe('NO_LICENCE');
    const ok = await request(app.getHttpServer())
      .patch(v1(`/admin/images/${ids.image}/display`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ display_status: 'displayed', reason: 'Pexels License, licence row approved' })
      .expect(200);
    expect(ok.body.display_status).toBe('displayed');
    const row = await p.query<{ display_status: string; display_verified_by: string }>(
      'SELECT display_status, display_verified_by FROM media_assets WHERE id = $1',
      [ids.image],
    );
    expect(row.rows[0].display_status).toBe('displayed');
    expect(row.rows[0].display_verified_by).toBe(adminId);
    const withdraw = await request(app.getHttpServer())
      .patch(v1(`/admin/images/${ids.image}/display`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ display_status: 'not_displayed' })
      .expect(200);
    expect(withdraw.body.display_status).toBe('not_displayed');
  });

  it('a 3D model is published only on an approved licence', async () => {
    const refused = await request(app.getHttpServer())
      .patch(v1(`/admin/3d/${ids.model}`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ status: 'published' })
      .expect(409);
    expect(refused.body.code).toBe('LICENCE_REQUIRED');
    await p.query('UPDATE vehicle_3d_models SET license_id = $2 WHERE id = $1', [
      ids.model,
      ids.unapprovedLicence,
    ]);
    const notApproved = await request(app.getHttpServer())
      .patch(v1(`/admin/3d/${ids.model}`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ status: 'published' })
      .expect(409);
    expect(notApproved.body.code).toBe('LICENCE_NOT_APPROVED');
    await p.query('UPDATE vehicle_3d_models SET license_id = $2 WHERE id = $1', [
      ids.model,
      ids.licence3d,
    ]);
    const ok = await request(app.getHttpServer())
      .patch(v1(`/admin/3d/${ids.model}`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ status: 'published' })
      .expect(200);
    expect(ok.body.status).toBe('published');
    const archived = await request(app.getHttpServer())
      .patch(v1(`/admin/3d/${ids.model}`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ status: 'archived' })
      .expect(200);
    expect(archived.body.status).toBe('archived');
    const back = await request(app.getHttpServer())
      .patch(v1(`/admin/3d/${ids.model}`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ status: 'published' })
      .expect(400);
    expect(back.body.code).toBe('INVALID_TRANSITION');
  });

  it('companies list their brands and models, and the status switch is audited', async () => {
    const list = await request(app.getHttpServer())
      .get(v1('/admin/manufacturers?pageSize=100'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    expect(list.body.total).toBeGreaterThanOrEqual(1);
    const company = list.body.items[0];
    expect(typeof company.brands).toBe('number');
    const off = await request(app.getHttpServer())
      .patch(v1(`/admin/manufacturers/${company.id}`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ is_active: false })
      .expect(200);
    expect(off.body.is_active).toBe(false);
    const audit = await p.query(
      `SELECT changes FROM audit_logs WHERE action = 'admin.companies.set_status' AND entity_id = $1`,
      [company.id],
    );
    expect(audit.rows[0].changes).toMatchObject({ before: true, after: false });
    await request(app.getHttpServer())
      .patch(v1(`/admin/manufacturers/${company.id}`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ is_active: true })
      .expect(200);
    const missing = await request(app.getHttpServer())
      .patch(v1(`/admin/manufacturers/${randomUUID()}`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ is_active: false })
      .expect(404);
    expect(missing.body.code).toBe('COMPANY_NOT_FOUND');
  });

  it('the queue, the trail and the companies list answer their filters', async () => {
    const search = await request(app.getHttpServer())
      .get(v1('/admin/review/engine_configurations?q=WP12'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    expect(search.body.total).toBeGreaterThanOrEqual(1);
    const byRecord = await request(app.getHttpServer())
      .get(v1(`/admin/audit?recordId=${ids.config}`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    expect(byRecord.body.total).toBeGreaterThanOrEqual(1);
    const byActor = await request(app.getHttpServer())
      .get(v1(`/admin/audit/actions?actor=${adminId}`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    expect(byActor.body.total).toBeGreaterThanOrEqual(1);
    const active = await request(app.getHttpServer())
      .get(v1('/admin/manufacturers?status=active&search=a&pageSize=100'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    for (const row of active.body.items) expect(row.is_active).toBe(true);
  });

  it('a repeat of the current state is a no-op that changes nothing', async () => {
    // The picture is not displayed at this point, and asking for that again is a no-op.
    const image = await request(app.getHttpServer())
      .patch(v1(`/admin/images/${ids.image}/display`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ display_status: 'not_displayed' })
      .expect(200);
    expect(image.body.display_status).toBe('not_displayed');
    const model = await request(app.getHttpServer())
      .patch(v1(`/admin/3d/${ids.model}`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ status: 'archived' })
      .expect(200);
    expect(model.body.status).toBe('archived');
    const company = await request(app.getHttpServer())
      .get(v1('/admin/manufacturers?pageSize=1'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    const id = company.body.items[0].id as string;
    const same = await request(app.getHttpServer())
      .patch(v1(`/admin/manufacturers/${id}`))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .send({ is_active: company.body.items[0].is_active })
      .expect(200);
    expect(same.body.is_active).toBe(company.body.items[0].is_active);
  });

  it('the picture list carries the licence facts the display switch needs', async () => {
    const res = await request(app.getHttpServer())
      .get(v1('/admin/images?pageSize=100'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    const ours = res.body.items.find((row: { id: string }) => row.id === ids.image);
    expect(ours.byte_size).toBe('2048');
    expect(ours.licence.family).toBe('Pexels License');
    const filtered = await request(app.getHttpServer())
      .get(v1('/admin/images?display=not_displayed&pageSize=100'))
      .set(as(adminTok))
      .set('X-Forwarded-For', fwd())
      .expect(200);
    for (const row of filtered.body.items) expect(row.display_status).toBe('not_displayed');
  });
});
