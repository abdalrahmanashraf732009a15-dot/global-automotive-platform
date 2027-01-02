import { PartsMarketplaceService } from './parts-marketplace.service';
import type { Db } from '../db/db.module';

/**
 * Lifecycle actions against a fake Db: the SQL text and parameters are the
 * contract here (buyer reads excluding expired offers are covered by the
 * `expires_at > now()` clauses asserted below and in the e2e parts spec).
 */
function fakeDb(handlers: ((sql: string, params: unknown[]) => unknown[])[]) {
  const calls: { sql: string; params: unknown[] }[] = [];
  let next = 0;
  let lastOfferRow: { seller_status?: string; seller_penalized?: boolean } | undefined;
  const query = jest.fn(async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    if (/^(BEGIN|COMMIT|ROLLBACK)/.test(sql) || sql.includes('pg_advisory_xact_lock')) return [];
    /* Approval re-reads the gated seller state under lock and checks
       seller-raised fitments; echo the offer row the test staged. */
    if (sql.includes('FOR UPDATE OF s'))
      return [
        {
          seller_status: lastOfferRow?.seller_status ?? 'approved',
          seller_penalized: lastOfferRow?.seller_penalized ?? false,
        },
      ];
    if (sql.includes('reviewed_by = $2::uuid LIMIT 1')) return [];
    /* Renewal locks the offer row before the penalty lock (approval's
       order); the lock itself stages no rows for the test. */
    if (sql.includes('SELECT id FROM part_offers WHERE id = $1 FOR UPDATE'))
      return [{ id: params[0] }];
    const handler = handlers[next++];
    if (!handler) throw new Error(`unexpected query: ${sql}`);
    const rows = handler(sql, params) as { seller_status?: string; seller_penalized?: boolean }[];
    if (rows[0]?.seller_status) lastOfferRow = rows[0];
    return rows;
  });
  const client = {
    query: jest.fn(async (sql: string, params: unknown[] = []) => {
      const rows = await query(sql, params);
      return { rows, rowCount: rows.length };
    }),
    release: jest.fn(),
  };
  const db = { query, pool: { connect: jest.fn(async () => client) } } as unknown as Db;
  return { db, calls };
}

const seller = () => [{ id: 'seller-1', status: 'approved' }];
const storedCompleteRow = () => [
  {
    condition: 'new',
    quantity: 1,
    price_amount: '100',
    city: 'Cairo',
    contact_phone: '0100',
    part_type_code: 'spark-plug',
    market_name: 'بوجيهات',
    manufacturer: 'NGK',
    part_model: null,
    manufacturer_number: '12345',
    oem_number: '12345',
    alternate_numbers: [],
    no_visible_number: false,
    guided_fields: {},
    fitments: [{ carBrand: 'Honda', carModel: 'Accord', isExclusion: false }],
    photos: [
      { kind: 'full', url: 'https://example.test/a.jpg' },
      { kind: 'label', url: 'https://example.test/b.jpg' },
      { kind: 'mounting', url: 'https://example.test/c.jpg' },
    ],
  },
];

describe('confirmAvailability («لسه متوفرة»)', () => {
  it('restarts the 30-day clock for a live published offer', async () => {
    const future = new Date(Date.now() + 5 * 864e5).toISOString();
    const { db, calls } = fakeDb([
      seller,
      () => [
        {
          id: 'offer-1',
          status: 'published',
          definition_id: 'def-1',
          expires_at: future,
          seller_status: 'approved',
        },
      ],
      () => [],
      () => [
        { url: 'https://example.test/a.jpg' },
        { url: 'https://example.test/b.jpg' },
        { url: 'https://example.test/c.jpg' },
      ],
      storedCompleteRow,
      storedCompleteRow,
      (_sql, params) => [
        { id: 'offer-1', status: 'published', last_confirmed_at: params[1], expires_at: params[2] },
      ],
    ]);
    const svc = new PartsMarketplaceService(db);
    const before = Date.now();
    const out = (await svc.confirmAvailability('user-1', 'offer-1')) as {
      expires_at: Date;
    };
    const ttlDays = (out.expires_at.getTime() - before) / 864e5;
    expect(ttlDays).toBeGreaterThan(29.9);
    expect(ttlDays).toBeLessThan(30.1);
    // The update itself refuses a row that expired or was swept mid-request.
    const renewal = calls.find((c) => c.sql.includes('expires_at = $3'));
    expect(renewal?.sql).toContain("status = 'published' AND expires_at > now()");
    expect(renewal?.sql).toContain('completeness = $4');
    // Renewal re-reads eligibility under the penalty lock.
    expect(calls.some((c) => c.params[0] === 'vision:user-penalty:user-1')).toBe(true);
    const offerLock = calls.findIndex((c) =>
      c.sql.includes('FROM part_offers WHERE id = $1 FOR UPDATE'),
    );
    const penaltyLock = calls.findIndex((c) => c.params[0] === 'vision:user-penalty:user-1');
    expect(offerLock).toBeGreaterThan(-1);
    expect(offerLock).toBeLessThan(penaltyLock);
  });

  it('refuses renewal when a penalty lands before the gated re-read', async () => {
    const future = new Date(Date.now() + 5 * 864e5).toISOString();
    const { db, calls } = fakeDb([
      seller,
      () => [
        {
          id: 'offer-1',
          status: 'published',
          definition_id: 'def-1',
          seller_id: 'seller-1',
          expires_at: future,
          seller_status: 'approved',
          seller_penalized: true,
        },
      ],
      () => [],
      () => [
        { url: 'https://example.test/a.jpg' },
        { url: 'https://example.test/b.jpg' },
        { url: 'https://example.test/c.jpg' },
      ],
      storedCompleteRow,
    ]);
    await expect(
      new PartsMarketplaceService(db).confirmAvailability('user-1', 'offer-1'),
    ).rejects.toMatchObject({ response: { code: 'SELLER_PENALIZED' } });
    expect(calls.some((c) => c.sql.includes('expires_at = $3'))).toBe(false);
  });

  it('refuses renewal of a local-disk photo offer while upload is closed', async () => {
    const future = new Date(Date.now() + 5 * 864e5).toISOString();
    const { db, calls } = fakeDb([
      seller,
      () => [
        {
          id: 'offer-1',
          status: 'published',
          definition_id: 'def-1',
          expires_at: future,
          seller_status: 'approved',
        },
      ],
      () => [],
      () => [{ url: '/part-offers/photos/parts/user-1/photo.jpg' }],
    ]);
    const svc = new PartsMarketplaceService(db);
    await expect(svc.confirmAvailability('user-1', 'offer-1')).rejects.toMatchObject({
      response: { code: 'FEATURE_CLOSED' },
    });
    expect(calls.some((c) => c.sql.includes('expires_at = $3'))).toBe(false);
  });

  it('does not resurrect a published offer whose window already passed', async () => {
    const past = new Date(Date.now() - 1000).toISOString();
    const { db, calls } = fakeDb([
      seller,
      () => [
        {
          id: 'offer-1',
          status: 'published',
          definition_id: 'def-1',
          expires_at: past,
          seller_status: 'approved',
        },
      ],
      () => [],
      () => [{ id: 'offer-1', status: 'in_review' }],
    ]);
    const svc = new PartsMarketplaceService(db);
    const out = (await svc.confirmAvailability('user-1', 'offer-1')) as { status: string };
    expect(out.status).toBe('in_review');
    expect(calls[3].sql).toContain("status = 'in_review'");
    expect(calls[3].sql).not.toContain('expires_at =');
  });

  it('incomplete offer changed mid-confirm is a conflict, not a false success', async () => {
    const future = new Date(Date.now() + 5 * 864e5).toISOString();
    const incompleteRow = () => [{ ...storedCompleteRow()[0], quantity: 0 }];
    const { db } = fakeDb([
      seller,
      () => [
        {
          id: 'offer-1',
          status: 'published',
          definition_id: 'def-1',
          expires_at: future,
          seller_status: 'approved',
        },
      ],
      () => [],
      () => [
        { url: 'https://example.test/a.jpg' },
        { url: 'https://example.test/b.jpg' },
        { url: 'https://example.test/c.jpg' },
      ],
      incompleteRow,
      () => [],
    ]);
    await expect(
      new PartsMarketplaceService(db).confirmAvailability('user-1', 'offer-1'),
    ).rejects.toMatchObject({ response: { code: 'OFFER_CHANGED' } });
  });

  it('refuses to confirm a draft or sold offer', async () => {
    for (const status of ['draft', 'sold', 'suspended', 'in_review']) {
      const { db } = fakeDb([
        seller,
        () => [
          {
            id: 'offer-1',
            status,
            definition_id: 'def-1',
            expires_at: null,
            seller_status: 'approved',
          },
        ],
        () => [],
      ]);
      const svc = new PartsMarketplaceService(db);
      await expect(svc.confirmAvailability('user-1', 'offer-1')).rejects.toThrow(
        `cannot confirm availability from ${status}`,
      );
    }
  });
});

describe('markSold («اتباعت»)', () => {
  it('marks a published offer sold and zeroes the quantity', async () => {
    const { db, calls } = fakeDb([
      seller,
      () => [
        {
          id: 'offer-1',
          status: 'published',
          definition_id: 'def-1',
          expires_at: new Date(Date.now() + 864e5).toISOString(),
        },
      ],
      () => [{ id: 'offer-1', status: 'sold', sold_at: new Date() }],
    ]);
    const svc = new PartsMarketplaceService(db);
    const out = (await svc.markSold('user-1', 'offer-1')) as { status: string };
    expect(out.status).toBe('sold');
    expect(calls[2].sql).toContain("status = 'sold'");
    expect(calls[2].sql).toContain('quantity = 0');
  });

  it('still records sold after expiry, sweep or no sweep', async () => {
    const { db } = fakeDb([
      seller,
      () => [{ id: 'offer-1', status: 'expired', definition_id: 'def-1', expires_at: null }],
      () => [{ id: 'offer-1', status: 'sold', sold_at: new Date() }],
    ]);
    const svc = new PartsMarketplaceService(db);
    await expect(svc.markSold('user-1', 'offer-1')).resolves.toMatchObject({ status: 'sold' });
  });

  it('refuses sold from draft and from sold itself', async () => {
    for (const status of ['draft', 'sold', 'in_review', 'suspended']) {
      const { db } = fakeDb([
        seller,
        () => [
          {
            id: 'offer-1',
            status,
            definition_id: 'def-1',
            expires_at: null,
            seller_status: 'approved',
          },
        ],
        () => [],
      ]);
      const svc = new PartsMarketplaceService(db);
      await expect(svc.markSold('user-1', 'offer-1')).rejects.toThrow(
        `cannot mark sold from ${status}`,
      );
    }
  });
});

describe('expireStale (the scheduled sweep)', () => {
  it('moves only published offers past their window to expired', async () => {
    const { db, calls } = fakeDb([() => [{ id: 'a' }, { id: 'b' }]]);
    const svc = new PartsMarketplaceService(db);
    await expect(svc.expireStale()).resolves.toEqual({ expired: 2 });
    expect(calls[0].sql).toContain("SET status = 'expired'");
    expect(calls[0].sql).toContain("status = 'published' AND expires_at <= now()");
  });

  it('buyer search excludes expired offers even before the sweep runs', async () => {
    const { db, calls } = fakeDb([() => []]);
    const svc = new PartsMarketplaceService(db);
    await svc.search({
      carBrand: 'Toyota',
      carModel: 'Corolla',
      year: 2020,
      engine: '1.6',
      trim: 'LX',
    });
    expect(calls[0].sql).toContain("o.status = 'published'");
    expect(calls[0].sql).toContain('o.expires_at > now()');
    expect(calls[0].sql).not.toContain('NOT (e.generation IS NOT NULL');
    /* Exclusion veto is tied to the qualifying car, not any car matching
       the entered filter dimensions. */
    expect(calls[0].sql).toContain('lower(btrim(e.car_brand)) = lower(btrim(f.car_brand))');
    expect(calls[0].sql).toContain('lower(btrim(e.car_model)) = lower(btrim(f.car_model))');
    /* A blank stored engine/trim on a reviewed exclusion still vetoes
       generally, like NULL — legacy rows are not all DTO-normalised. */
    expect(calls[0].sql).toContain("btrim(e.engine) = ''");
    expect(calls[0].sql).toContain("btrim(e.trim) = ''");
    expect(calls[0].sql).toContain('(f.year_from IS NOT NULL OR f.year_to IS NOT NULL)');
    expect(calls[0].sql).toContain('lower(btrim(f.engine)) = lower(btrim($');
    expect(calls[0].sql).toContain('lower(btrim(f.trim)) = lower(btrim($');
    expect(calls[0].sql).toContain('FROM user_penalties up');
    expect(calls[0].sql).toContain("up.level IN ('suspend', 'ban')");
    /* The trust badge applies the same reviewed-exclusion veto as the
       qualifying EXISTS: an excluded OEM claim cannot lend its badge/rank
       to an offer that qualified through another reviewed fitment. */
    const trustRank = calls[0].sql.slice(
      calls[0].sql.indexOf('AS exact_number_match'),
      calls[0].sql.indexOf('AS trust_rank'),
    );
    expect(trustRank).toContain('AND NOT EXISTS (SELECT 1 FROM part_fitments e');
    expect(trustRank).toContain('e.is_exclusion AND NOT e.is_reference_only');
    expect(trustRank).toContain("e.trust_level IN ('reviewed', 'oem')");
    expect(trustRank).toContain('lower(btrim(e.car_brand)) = lower(btrim(f.car_brand))');
    expect(trustRank).toContain('lower(btrim(e.car_model)) = lower(btrim(f.car_model))');
    expect(calls[0].sql.match(/lower\(btrim\(f\.car_brand\)\)/g)).toHaveLength(5);
    expect(calls[0].sql.match(/lower\(f\.car_brand\)/g)).toBeNull();
    /* The public unreviewed count counts positive claims only: an
       unreviewed exclusion alone is not «توافق غير مراجع (1)». */
    expect(calls[0].sql).toContain('NOT f.is_reference_only AND NOT f.is_exclusion');
    /* An unreviewed dealer claim keeps its explicit badge rank but buys no
       buyer ordering: rank 1 maps to 0 in ORDER BY. */
    expect(calls[0].sql).toContain('CASE WHEN trust_rank = 1 THEN 0 ELSE trust_rank END');
    /* Veto scope is compared with the positive claim itself: a front-only
       exclusion vetoes a front-right claim in a right-only search, and a
       generation-only exclusion vetoes a same-generation claim; the badge
       veto is likewise scoped to the buyer's requested year. */
    expect(calls[0].sql).toContain('lower(btrim(e.generation)) = lower(btrim(f.generation))');
    /* Mounting veto is per axis: «أمامي وخلفي» vetoes «أمامي» and
       «يمين وشمال» vetoes «يمين», which plain token containment missed. */
    expect(calls[0].sql).toContain("'وخلفي'");
    expect(calls[0].sql).toContain("'وشمال'");
    expect(calls[0].sql).not.toContain('AND f.year_from IS NULL AND f.year_to IS NULL)');
    /* A pending dealer's or a draft's claim cannot move the public badge
       or count: dealer_claim qualifies only from an approved dealer with
       a live published offer on the same definition. */
    expect(calls[0].sql).toContain('cs.user_id = f.created_by_user_id');
    expect(calls[0].sql).toContain("cs.status = 'approved'");
    expect(calls[0].sql).toContain("co.status = 'published' AND co.expires_at > now()");
  });
});

describe('review decisions write audit_logs in the same transaction', () => {
  const inReview =
    (sellerStatus = 'approved', oem: string | null = '12345') =>
    () => [
      {
        status: 'in_review',
        definition_id: 'def-1',
        seller_status: sellerStatus,
        seller_user_id: 'dealer-1',
        oem_number: oem,
      },
    ];
  const storedComplete = () => [
    {
      condition: 'new',
      quantity: 1,
      price_amount: '100',
      city: 'Cairo',
      contact_phone: '0100',
      part_type_code: 'spark-plug',
      market_name: 'بوجيهات',
      manufacturer: 'NGK',
      part_model: null,
      manufacturer_number: '12345',
      oem_number: '12345',
      alternate_numbers: [],
      no_visible_number: false,
      guided_fields: {},
      fitments: [{ carBrand: 'Honda', carModel: 'Accord', isExclusion: false }],
      photos: [
        { kind: 'full', url: 'https://example.test/a.jpg' },
        { kind: 'label', url: 'https://example.test/b.jpg' },
        { kind: 'mounting', url: 'https://example.test/c.jpg' },
      ],
    },
  ];

  it('approve publishes, raises trust and audits parts.offer.approve', async () => {
    const { db, calls } = fakeDb([
      inReview(),
      storedComplete,
      () => [{ url: '/part-offers/photos/parts/dealer-1/front.webp' }],
      () => [],
      () => [{ id: '11111111-1111-4111-8111-111111111111' }],
      storedComplete,
      () => [{ id: 'offer-1', status: 'published' }],
      () => [{ id: '11111111-1111-4111-8111-111111111111' }],
      () => [{ n: '1' }],
      () => [],
    ]);
    const svc = new PartsMarketplaceService(db);
    const savedEnv = { ...process.env };
    process.env.VISION_PART_PHOTO_UPLOAD = 'open';
    delete process.env.VERCEL_ENV;
    delete process.env.GAP_PHASE;
    delete process.env.NODE_ENV;
    let out: { status: string };
    try {
      out = (await svc.review('rev-1', 'offer-1', {
        action: 'approve',
        oemChecked: true,
        reviewedFitmentIds: ['11111111-1111-4111-8111-111111111111'],
        oemFitmentIds: ['11111111-1111-4111-8111-111111111111'],
        note: 'checked',
      })) as { status: string };
    } finally {
      process.env = savedEnv;
    }
    expect(out.status).toBe('published');
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'UPDATE',
      'UPDATE',
      'SELECT',
      'INSERT',
      'COMMIT',
    ]);
    expect(calls[1].sql).toContain('FOR UPDATE OF o');
    /* The stored completeness gate counts only reviewed/OEM, the
       seller's own claim, or a qualified claim: another dealer's
       unqualified «غير مراجع» write completes nobody's approval. */
    expect(calls[5].sql).toContain('JOIN sellers s ON s.id = o.seller_id');
    expect(calls[5].sql).toContain('f.created_by_user_id = s.user_id');
    expect(calls[5].sql).toContain('f.source_note_by_user_id = s.user_id');
    expect(calls[5].sql).toContain('cs.user_id = f.created_by_user_id');
    expect(calls[6].sql).toContain('SELECT url FROM part_offer_photos');
    /* Conflict check covers the reviewer's own offer in ANY status:
       a draft/expired one submitted after the raise would inherit it. */
    expect(calls[7].sql).toContain('o.definition_id = $1 AND s.user_id = $2::uuid');
    expect(calls[7].sql).not.toContain('o.status IN');
    expect(calls[11].sql).toContain('UPDATE part_fitments');
    /* Only the exact selected sourced fitment is raised; the rest stay «غير مراجع». */
    expect(calls[8].sql).toContain('id = ANY($2::uuid[])');
    expect(calls[8].sql).toContain('NOT is_exclusion OR NOT (id = ANY($3::uuid[]))');
    /* Separation of duties on the shared definition: a reviewer-dealer
       cannot raise their own claim through another dealer's offer, and
       unattributed legacy claims are not eligible. */
    expect(calls[8].sql).toContain('created_by_user_id IS NOT NULL');
    expect(calls[8].sql).toContain('created_by_user_id <> $4::uuid');
    expect(calls[8].sql).toContain('source_note_by_user_id <> $4::uuid');
    expect(calls[8].params[3]).toBe('rev-1');
    expect(calls[11].sql).toContain("trust_level = 'oem'");
    expect(calls[11].sql).toContain('source_note IS NOT NULL');
    expect(calls[11].params[1]).toEqual(['11111111-1111-4111-8111-111111111111']);
    expect(calls[13].sql).toContain('INSERT INTO audit_logs');
    expect(calls[13].params.slice(0, 4)).toEqual([
      'rev-1',
      'parts.offer.approve',
      'part_offers',
      'offer-1',
    ]);
    expect(JSON.parse(calls[13].params[4] as string)).toMatchObject({
      before: 'in_review',
      after: 'published',
      trust_level: 'oem',
      fitments_left_unreviewed: 1,
      oem_checked: true,
      fitments_checked: true,
      reviewed_fitment_ids: ['11111111-1111-4111-8111-111111111111'],
      oem_fitment_ids: ['11111111-1111-4111-8111-111111111111'],
      external_photos_checked: false,
      external_photo_count: 0,
      note: 'checked',
    });
  });

  it('approve refuses a selected fitment that is not an eligible documented claim', async () => {
    const { db, calls } = fakeDb([
      inReview(),
      storedComplete,
      () => [{ url: 'https://example.test/part.webp' }],
      () => [],
      () => [],
    ]);
    const svc = new PartsMarketplaceService(db);
    await expect(
      svc.review('rev-1', 'offer-1', {
        action: 'approve',
        oemChecked: true,
        externalPhotosChecked: true,
        reviewedFitmentIds: ['11111111-1111-4111-8111-111111111111'],
      }),
    ).rejects.toMatchObject({ response: { code: 'FITMENTS_UNVERIFIED' } });
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'ROLLBACK',
    ]);
  });

  it('approve refuses fitment raising by a reviewer who sells the same part', async () => {
    const { db, calls } = fakeDb([
      inReview(),
      storedComplete,
      () => [{ url: 'https://example.test/part.webp' }],
      () => [{ id: 'own-offer' }],
    ]);
    const svc = new PartsMarketplaceService(db);
    await expect(
      svc.review('rev-1', 'offer-1', {
        action: 'approve',
        externalPhotosChecked: true,
        reviewedFitmentIds: ['11111111-1111-4111-8111-111111111111'],
      }),
    ).rejects.toMatchObject({ response: { code: 'SELF_REVIEW' } });
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'ROLLBACK',
    ]);
  });

  it.each([
    '/api/part-offers/photos/parts/u1/front.webp',
    'https://api.example.test/api/v1/part-offers/photos/parts/u1/front.webp?x=1',
    'https://api.example.test/community/photos/community/u1/front.webp',
  ])('approve refuses an uploaded photo while upload is closed: %s', async (url) => {
    const savedEnv = { ...process.env };
    delete process.env.VISION_PART_PHOTO_UPLOAD;
    delete process.env.VISION_COMMUNITY_PHOTO_UPLOAD;
    const { db, calls } = fakeDb([inReview(), storedComplete, () => [{ url }]]);
    const svc = new PartsMarketplaceService(db);
    try {
      await expect(
        svc.review('rev-1', 'offer-1', {
          action: 'approve',
          oemChecked: true,
          externalPhotosChecked: true,
        }),
      ).rejects.toMatchObject({ response: { code: 'FEATURE_CLOSED' } });
    } finally {
      process.env = savedEnv;
    }
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'ROLLBACK',
    ]);
  });

  it('approve refuses unverified external photo links before publishing', async () => {
    const { db, calls } = fakeDb([
      inReview(),
      storedComplete,
      () => [{ url: 'https://example.test/part.webp' }],
    ]);
    const svc = new PartsMarketplaceService(db);
    await expect(
      svc.review('rev-1', 'offer-1', { action: 'approve', oemChecked: true }),
    ).rejects.toMatchObject({
      response: { code: 'EXTERNAL_PHOTOS_UNVERIFIED' },
    });
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'ROLLBACK',
    ]);
  });

  it('reject returns to draft and audits parts.offer.reject', async () => {
    const { db, calls } = fakeDb([
      inReview(),
      () => [{ id: 'offer-1', status: 'draft', review_note: 'blurry photo' }],
      () => [],
    ]);
    const svc = new PartsMarketplaceService(db);
    await svc.review('rev-1', 'offer-1', { action: 'reject', note: 'blurry photo' });
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'UPDATE',
      'INSERT',
      'COMMIT',
    ]);
    expect(calls[3].params[1]).toBe('parts.offer.reject');
    expect(JSON.parse(calls[3].params[4] as string)).toMatchObject({
      before: 'in_review',
      after: 'draft',
    });
  });

  it('a refused approve rolls back and writes no audit row', async () => {
    const { db, calls } = fakeDb([inReview('pending')]);
    const svc = new PartsMarketplaceService(db);
    await expect(svc.review('rev-1', 'offer-1', { action: 'approve' })).rejects.toThrow(
      'dealer is not approved yet',
    );
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'SELECT',
      'SELECT',
      'ROLLBACK',
    ]);
  });

  it('refuses self-review of an offer and of a dealer profile', async () => {
    const { db } = fakeDb([inReview()]);
    await expect(
      new PartsMarketplaceService(db).review('dealer-1', 'offer-1', { action: 'approve' }),
    ).rejects.toMatchObject({ response: { code: 'SELF_REVIEW' } });
    const dealerDb = fakeDb([
      () => [{ user_id: 'rev-1' }],
      () => [{ status: 'pending', user_id: 'rev-1' }],
    ]).db;
    await expect(
      new PartsMarketplaceService(dealerDb).reviewDealer('rev-1', 'seller-1', 'approve'),
    ).rejects.toMatchObject({ response: { code: 'SELF_REVIEW' } });
  });

  it('dealer approve/suspend audit with before and after status', async () => {
    for (const [action, next, auditAction] of [
      ['approve', 'approved', 'parts.dealer.approve'],
      ['suspend', 'suspended', 'parts.dealer.suspend'],
    ] as const) {
      const { db, calls } = fakeDb([
        () => [{ user_id: 'dealer-1' }],
        () => [{ status: 'pending', user_id: 'dealer-1' }],
        () => [{ id: 'seller-1', slug: 's', display_name: 'S', status: next }],
        () => [],
      ]);
      const svc = new PartsMarketplaceService(db);
      const out = (await svc.reviewDealer('rev-1', 'seller-1', action)) as { status: string };
      expect(out.status).toBe(next);
      expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
        'BEGIN',
        'SELECT',
        'SELECT',
        'SELECT',
        'UPDATE',
        'INSERT',
        'COMMIT',
      ]);
      // Penalty lock taken before the seller row lock.
      expect(calls[2].params[0]).toBe('vision:user-penalty:dealer-1');
      expect(calls[5].params.slice(0, 4)).toEqual(['rev-1', auditAction, 'sellers', 'seller-1']);
      expect(JSON.parse(calls[5].params[4] as string)).toEqual({
        before: 'pending',
        after: next,
      });
    }
  });

  it('dealer queue exposes the active penalty and approval refuses during it', async () => {
    const queueDb = fakeDb([
      () => [{ id: 'seller-1', status: 'pending', active_penalty_level: 'ban' }],
    ]);
    const queue = (await new PartsMarketplaceService(queueDb.db).dealerQueue()) as {
      active_penalty_level: string;
    }[];
    expect(queue[0].active_penalty_level).toBe('ban');
    expect(queueDb.calls[0].sql).toContain('AS active_penalty_level');
    expect(queueDb.calls[0].sql).toContain('FROM user_penalties up');
    expect(queueDb.calls[0].sql).toContain("up.level IN ('suspend', 'ban')");

    const penalized = fakeDb([
      () => [{ user_id: 'dealer-1' }],
      () => [{ status: 'pending', user_id: 'dealer-1', active_penalty: true }],
    ]);
    await expect(
      new PartsMarketplaceService(penalized.db).reviewDealer('rev-1', 'seller-1', 'approve'),
    ).rejects.toMatchObject({ response: { code: 'DEALER_PENALIZED' } });
    expect(penalized.calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'SELECT',
      'SELECT',
      'ROLLBACK',
    ]);
    expect(penalized.calls[3].sql).toContain('AS active_penalty');

    const suspend = fakeDb([
      () => [{ user_id: 'dealer-1' }],
      () => [{ status: 'pending', user_id: 'dealer-1', active_penalty: true }],
      () => [{ id: 'seller-1', slug: 's', display_name: 'S', status: 'suspended' }],
      () => [],
    ]);
    await expect(
      new PartsMarketplaceService(suspend.db).reviewDealer('rev-1', 'seller-1', 'suspend'),
    ).resolves.toMatchObject({ status: 'suspended' });
  });

  it('approving a suspended dealer is not a silent unsuspension', async () => {
    const { db, calls } = fakeDb([
      () => [{ user_id: 'dealer-1' }],
      () => [{ status: 'suspended', user_id: 'dealer-1', active_penalty: false }],
    ]);
    await expect(
      new PartsMarketplaceService(db).reviewDealer('rev-1', 'seller-1', 'approve'),
    ).rejects.toMatchObject({ response: { code: 'INVALID_TRANSITION' } });
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'SELECT',
      'SELECT',
      'ROLLBACK',
    ]);
  });

  it('reinstate returns a suspended dealer to pending, never approved', async () => {
    const { db, calls } = fakeDb([
      () => [{ user_id: 'dealer-1' }],
      () => [{ status: 'suspended', user_id: 'dealer-1', active_penalty: false }],
      () => [{ id: 'seller-1', slug: 's', display_name: 'S', status: 'pending' }],
      () => [],
    ]);
    const out = (await new PartsMarketplaceService(db).reviewDealer(
      'rev-1',
      'seller-1',
      'reinstate',
    )) as { status: string };
    expect(out.status).toBe('pending');
    expect(calls[4].params).toEqual(['seller-1', 'pending']);
    expect(calls[5].params[1]).toBe('parts.dealer.reinstate');
    expect(JSON.parse(calls[5].params[4] as string)).toEqual({
      before: 'suspended',
      after: 'pending',
    });

    const notSuspended = fakeDb([
      () => [{ user_id: 'dealer-1' }],
      () => [{ status: 'approved', user_id: 'dealer-1', active_penalty: false }],
    ]);
    await expect(
      new PartsMarketplaceService(notSuspended.db).reviewDealer('rev-1', 'seller-1', 'reinstate'),
    ).rejects.toMatchObject({ response: { code: 'INVALID_TRANSITION' } });
  });

  it('a missing dealer rolls back with no audit row', async () => {
    const { db, calls } = fakeDb([() => []]);
    const svc = new PartsMarketplaceService(db);
    await expect(svc.reviewDealer('rev-1', 'seller-x', 'approve')).rejects.toThrow(
      'dealer not found',
    );
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual(['BEGIN', 'SELECT', 'ROLLBACK']);
  });
});

describe('admin parts queue (واجهة إدارة قطع): state/trust filters, detail, audit', () => {
  it('defaults to the in-review queue and maps trust_rank to trustLevel', async () => {
    const { db, calls } = fakeDb([
      () => [
        { id: 'offer-1', status: 'in_review', trust_rank: 1 },
        { id: 'offer-2', status: 'in_review', trust_rank: 3 },
        { id: 'offer-3', status: 'in_review', trust_rank: 0 },
      ],
    ]);
    const svc = new PartsMarketplaceService(db);
    const out = (await svc.reviewQueue()) as { trustLevel: string }[];
    expect(calls[0].params).toEqual(['in_review', null]);
    expect(calls[0].sql).toContain('o.status');
    expect(calls[0].sql).toContain('NOT f.is_reference_only');
    expect(out.map((r) => r.trustLevel)).toEqual(['dealer_claim', 'oem', 'none']);
    expect(calls[0].sql).toContain("'وخلفي'");
    expect(calls[0].sql).toContain("'وشمال'");
  });

  it('filters by any state (اتباعت = sold) and by trust', async () => {
    const { db, calls } = fakeDb([() => [], () => [], () => []]);
    const svc = new PartsMarketplaceService(db);
    await svc.reviewQueue({ status: 'sold', trust: 'reviewed' });
    expect(calls[0].params).toEqual(['sold', 2]);
    await svc.reviewQueue({ status: 'all', trust: 'dealer_claim' });
    expect(calls[1].params).toEqual([null, 1]);
    await svc.reviewQueue({ status: 'published' });
    expect(calls[2].params).toEqual(['published', null]);
    // The trust filter compares the same strongest-non-exclusion rank the
    // queue displays, so an exclusion alone cannot pass a trust filter.
    expect(calls[1].sql).toContain('e.is_exclusion AND NOT e.is_reference_only');
    expect(calls[1].sql).toContain(') = $2');
  });

  it('admin detail reads an offer in any state, with fitments and photos', async () => {
    const { db, calls } = fakeDb([
      () => [{ id: 'offer-1', status: 'suspended', definition_id: 'def-1' }],
      () => [{ car_brand: 'Hyundai', trust_level: 'dealer_claim' }],
      () => [{ kind: 'full', url: '/part-offers/photos/parts/u1/a.jpg' }],
    ]);
    const svc = new PartsMarketplaceService(db);
    const out = await svc.adminOfferDetail('offer-1');
    expect(calls[0].sql).not.toContain("status = 'published'");
    expect(out.offer.status).toBe('suspended');
    expect(out.fitments).toHaveLength(1);
    expect(out.photos).toHaveLength(1);
  });

  it('admin detail and audit 404 on a missing offer', async () => {
    const { db } = fakeDb([() => [], () => []]);
    const svc = new PartsMarketplaceService(db);
    await expect(svc.adminOfferDetail('offer-x')).rejects.toThrow('offer not found');
    await expect(svc.offerAudit('offer-x')).rejects.toThrow('offer not found');
  });

  it('audit reads the parts decisions from audit_logs, newest first', async () => {
    const { db, calls } = fakeDb([
      () => [{ id: 'offer-1' }],
      () => [{ action: 'parts.offer.reject', changes: { note: 'blurry' } }],
    ]);
    const svc = new PartsMarketplaceService(db);
    const out = (await svc.offerAudit('offer-1')) as { action: string }[];
    expect(calls[1].sql).toContain('FROM audit_logs');
    expect(calls[1].sql).toContain("entity_type = 'part_offers'");
    expect(calls[1].params).toEqual(['offer-1']);
    expect(out[0].action).toBe('parts.offer.reject');
  });

  it('reject/suspend without a reason are refused before any transaction', async () => {
    const { db, calls } = fakeDb([]);
    const svc = new PartsMarketplaceService(db);
    for (const action of ['reject', 'suspend'] as const) {
      await expect(svc.review('rev-1', 'offer-1', { action })).rejects.toThrow(
        'a reason is required',
      );
      await expect(svc.review('rev-1', 'offer-1', { action, note: '  ' })).rejects.toThrow(
        'a reason is required',
      );
    }
    expect(calls).toEqual([]);
  });
});

describe('dealer profile trust', () => {
  it('returns an approved dealer to pending when identity/contact fields change', async () => {
    const { db, calls } = fakeDb([
      () => [], // no active penalty: the profile gate passes
      () => [{ id: 'seller-1', slug: 's', display_name: 'S', status: 'pending' }],
    ]);
    const svc = new PartsMarketplaceService(db);
    await svc.upsertDealerProfile('user-1', { displayName: 'S', phone: '0100' } as never);
    expect(calls[0].sql).toContain('FROM user_penalties');
    expect(calls[1].sql).toContain("THEN 'pending'");
    expect(calls[1].sql).toContain(
      'sellers.phone IS DISTINCT FROM COALESCE(EXCLUDED.phone, sellers.phone)',
    );
    expect(calls[1].sql).toContain('address = COALESCE(EXCLUDED.address, sellers.address)');
    expect(calls[1].sql).toContain(
      'description = COALESCE(EXCLUDED.description, sellers.description)',
    );
    expect(calls[1].sql).toContain('approved_at = CASE');
  });

  it('a suspended account cannot write a dealer profile', async () => {
    const { db, calls } = fakeDb([
      () => [
        {
          id: 'pen-1',
          level: 'suspend',
          reason: 'spam',
          starts_at: new Date().toISOString(),
          expires_at: null,
          revoked_at: null,
        },
      ],
    ]);
    const svc = new PartsMarketplaceService(db);
    await expect(
      svc.upsertDealerProfile('user-1', { displayName: 'S', phone: '0100' } as never),
    ).rejects.toThrow();
    expect(calls).toHaveLength(1);
    expect(calls[0].sql).toContain('FROM user_penalties');
  });
});

describe('public parts reads', () => {
  it('suggestions come only from live offers by approved dealers', async () => {
    const { db, calls } = fakeDb([() => [], () => [], () => []]);
    await new PartsMarketplaceService(db).suggestions('x%_\\');
    expect(calls).toHaveLength(3);
    for (const call of calls) {
      expect(call.sql).toContain("status='published'");
      expect(call.sql).toContain('expires_at > now()');
      expect(call.sql).toContain("status='approved'");
      expect(call.sql).toContain('FROM user_penalties up');
    }
    /* Manufacturer/market-name needles stay escaped LIKE patterns; the
       city needle is folded (punctuation dropped) and matched against
       the folded stored city, so its wildcards never reach SQL either. */
    expect(calls[0].params).toEqual(['%x\\%\\_\\\\%']);
    expect(calls[1].params).toEqual(['%x\\%\\_\\\\%']);
    expect(calls[2].params).toEqual([['%x%']]);
    expect(calls[2].sql).toContain('LIKE ANY($1::text[])');
  });

  it('city suggestions expand across Arabic/English spellings of one place', async () => {
    const { db, calls } = fakeDb([() => [], () => [], () => [{ v: 'Cairo' }]]);
    const out = await new PartsMarketplaceService(db).suggestions('القاه');
    /* The stored value comes back as written, never rewritten. */
    expect(out.cities).toEqual(['Cairo']);
    const patterns = calls[2].params[0] as string[];
    expect(patterns).toContain('%cairo%');
    expect(patterns.some((pattern) => pattern.includes('قاهر'))).toBe(true);
  });

  it('free-text search folds the column the way it folds the term', async () => {
    const { db, calls } = fakeDb([() => []]);
    await new PartsMarketplaceService(db).search({ q: 'مراية إكسسوارات' });
    /* Terms ride folded («مرايه», «اكسسوارات»); the columns are folded
       in SQL with the same letter map, so a part stored «مراية» or
       «إكسسوارات» matches instead of only pre-folded spellings. */
    expect(calls[0].params).toContain('%مرايه%');
    expect(calls[0].params).toContain('%اكسسوارات%');
    expect(calls[0].sql).toContain(
      "translate(lower(coalesce(d.market_name, '')), 'أإآٱةىؤئ', 'ااااهيوي')",
    );
    expect(calls[0].sql).toContain('coalesce(d.manufacturer');
    expect(calls[0].sql).toContain('coalesce(d.part_model');
    expect(calls[0].sql).not.toContain('d.market_name ILIKE');
  });

  it('proximity ranks the same place in either language, city not governorate', async () => {
    const { db, calls } = fakeDb([() => []]);
    await new PartsMarketplaceService(db).search({ city: 'القاهرة' });
    const names = calls[0].params.find((param) => Array.isArray(param)) as string[];
    expect(names).toContain('cairo');
    expect(calls[0].sql).toContain('= ANY($');
    expect(calls[0].sql).not.toContain('lower(city) = lower(');

    const second = fakeDb([() => []]);
    await new PartsMarketplaceService(second.db).search({ city: 'طنطا' });
    const tanta = second.calls[0].params.find((param) => Array.isArray(param)) as string[];
    expect(tanta).toContain('tanta');
    expect(tanta).not.toContain('gharbia');
  });

  it('offer detail selects public columns, never review or spam internals', async () => {
    const { db, calls } = fakeDb([
      () => [{ id: 'offer-1', definition_id: 'def-1' }],
      () => [],
      () => [{ unreviewed_count: '2' }],
      () => [],
      () => [],
    ]);
    const detail = await new PartsMarketplaceService(db).offerDetail('offer-1');
    /* Unreviewed compatibility is counted and labelled, never listed. */
    expect(detail.unreviewedFitmentCount).toBe(2);
    expect(calls[1].sql).toContain("trust_level IN ('reviewed', 'oem')");
    expect(calls[2].sql).toContain("trust_level = 'dealer_claim'");
    expect(calls[0].sql).not.toContain('o.*');
    expect(calls[0].sql).not.toContain('review_note');
    expect(calls[0].sql).not.toContain('spam');
    expect(calls[0].sql.split('FROM part_offers')[0]).not.toContain('o.seller_id');
    expect(calls[0].sql).toContain('FROM user_penalties up');
    expect(calls[4].sql).toContain('FROM user_penalties up');
    /* Creator prose/guided fields are qualified like other_fitments, and
       the unreviewed count excludes exclusions. */
    expect(calls[0].sql).toContain('THEN d.description END AS description');
    expect(calls[0].sql).toContain("ELSE '{}'::jsonb END AS guided_fields");
    expect(calls[2].sql).toContain('NOT f.is_reference_only AND NOT f.is_exclusion');
  });
});
