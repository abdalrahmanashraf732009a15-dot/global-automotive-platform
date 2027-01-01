import assert from 'node:assert/strict';
import test from 'node:test';
import { orderCandidatePool, POOL_NEED_2000 } from './candidate-pool-order.mjs';

const dims = (over = {}) => ({
  dimensionFields: 8,
  valueFields: 8,
  notPublishedFields: 0,
  notApplicableFields: 0,
  derivedFields: 0,
  unresolvedFields: 0,
  ...over,
});
const candidate = (name, dimensions, extra = {}) => ({ name, dimensions, ...extra });

test('officially complete first, documented unpublished next, impossible last', () => {
  const pool = [
    candidate('Impossible', dims({ valueFields: 2, unresolvedFields: 6 }), {
      impossible: {
        reason: 'manufacturer publishes no dimensions for this model',
        evidence: 'official spec sheet checked 2026-12-31, dimensions absent',
      },
    }),
    candidate('Partial', dims({ valueFields: 5, unresolvedFields: 3 })),
    candidate('Documented unpublished', dims({ valueFields: 7, notPublishedFields: 1 })),
    candidate('Officially complete', dims()),
    candidate('Nearly partial', dims({ valueFields: 7, unresolvedFields: 1 })),
  ];
  const result = orderCandidatePool(pool, 3);
  assert.deepEqual(
    result.ordered.map((c) => c.name),
    ['Officially complete', 'Documented unpublished', 'Nearly partial', 'Partial', 'Impossible'],
  );
  assert.deepEqual(
    result.selected.map((c) => c.tierName),
    ['officially_complete', 'resolution_complete', 'partial'],
  );
  assert.equal(result.deferred.length, 2);
  assert.equal(result.shortfall, 0);
  assert.equal(result.newBatchSize, 0);
});

test('1682 against a need of 1405 leaves a 277 surplus and no new batch', () => {
  const pool = Array.from({ length: 1682 }, (_, i) =>
    candidate(`Candidate ${String(i).padStart(4, '0')}`, dims()),
  );
  const result = orderCandidatePool(pool);
  assert.equal(result.need, POOL_NEED_2000);
  assert.equal(result.poolSize, 1682);
  assert.equal(result.selected.length, 1405);
  assert.equal(result.deferred.length, 277);
  assert.equal(result.surplus, 277);
  assert.equal(result.shortfall, 0);
  assert.equal(result.newBatchSize, 0);
});

test('a pool below the need sizes a new batch exactly to the shortfall', () => {
  const pool = Array.from({ length: 1400 }, (_, i) => candidate(`C${i}`, dims()));
  const result = orderCandidatePool(pool);
  assert.equal(result.selected.length, 1400);
  assert.equal(result.shortfall, 5);
  assert.equal(result.newBatchSize, 5);
});

test('undocumented impossible and unaccounted counts are refused, not invented', () => {
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('No evidence', dims({ valueFields: 0, unresolvedFields: 8 }), {
          impossible: { reason: 'cannot obtain' },
        }),
      ]),
    /documented resolution/,
  );
  assert.throws(
    () => orderCandidatePool([candidate('Bad counts', dims({ valueFields: 9 }))]),
    /account for 9 of 8/,
  );
  assert.throws(
    () => orderCandidatePool([{ name: 'No resolution' }]),
    /dimensions resolution is required/,
  );
});

test('duplicate or identityless candidates cannot inflate the pool', () => {
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('Toyota Corolla', dims()),
        candidate('Toyota-Corolla', dims()),
      ]),
    /duplicate candidate identity/,
  );
  assert.throws(() => orderCandidatePool([{ dimensions: dims() }]), /a model name is required/);
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('Toyota Corolla', dims(), { id: 'c1' }),
        candidate('Toyota Corolla', dims(), { id: 'c2' }),
      ]),
    /duplicate candidate identity/,
  );
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('كورولة', dims(), { brand: 'Toyota' }),
        candidate('كوروله', dims(), { brand: 'Toyota' }),
      ]),
    /duplicate candidate identity/,
  );
  const sameNameDifferentBrands = orderCandidatePool([
    candidate('Pickup', dims(), { brand: 'Toyota' }),
    candidate('Pickup', dims(), { brand: 'Nissan' }),
  ]);
  assert.equal(sameNameDifferentBrands.poolSize, 2);
});

test('full-name and accented spellings do not inflate the pool', () => {
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('Corolla', dims(), { brand: 'Toyota' }),
        candidate('Toyota Corolla', dims()),
      ]),
    /duplicate candidate identity/,
  );
  assert.throws(
    () => orderCandidatePool([candidate('Citroën C3', dims()), candidate('Citroen C3', dims())]),
    /duplicate candidate identity/,
  );
  // A full-name alias is the same model as the branded bare name.
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('Altis', dims(), { brand: 'Toyota', aliases: ['Toyota Corolla'] }),
        candidate('Corolla', dims(), { brand: 'Toyota' }),
      ]),
    /duplicate candidate identity/,
  );
  // Brand letters inside a model name are not a brand prefix: MG5 is not "5".
  const mg = orderCandidatePool([
    candidate('MG5', dims(), { brand: 'MG' }),
    candidate('5', dims(), { brand: 'MG' }),
  ]);
  assert.equal(mg.poolSize, 2);
});

test('glued brand spelling does not inflate the pool', () => {
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('Cruze', dims(), { brand: 'Chevrolet' }),
        candidate('ChevroletCruze', dims(), { brand: 'Chevrolet' }),
      ]),
    /duplicate candidate identity/,
  );
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('كورولا', dims(), { brand: 'Chevrolet' }),
        candidate('شيفروليهكورولا', dims(), { brand: 'Chevrolet' }),
      ]),
    /duplicate candidate identity/,
  );
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('GLC', dims(), { brand: 'Mercedes-Benz' }),
        candidate('Mercedes-Benz GLC', dims(), { brand: 'Mercedes' }),
      ]),
    /duplicate candidate identity/,
  );
});

test('alias, slug and modelId collisions and id-only candidates are refused', () => {
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), { brand: 'Toyota', aliases: ['كورولا'] }),
          candidate('كورولا', dims(), { brand: 'Toyota' }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), { brand: 'Toyota', modelId: 'm-1' }),
          candidate('Corolla Cross', dims(), { brand: 'Toyota', model_id: 'm-1' }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), { brand: 'Toyota', slug: 'toyota-corolla' }),
          candidate('Corolla Altis', dims(), { brand: 'Toyota', slug: 'toyota-corolla' }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
  assert.throws(
    () => orderCandidatePool([{ id: 'only-id', dimensions: dims() }], 1),
    /a model name is required/,
  );
});

test('alias Arabic name and Arabic digits are identity, not decoration', () => {
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), {
            brand: 'Toyota',
            aliases: [{ name: 'Uno', nameAr: 'كورولا' }],
          }),
          candidate('كورولا', dims(), { brand: 'Toyota' }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla 3', dims(), { brand: 'Toyota' }),
          candidate('Corolla ٣', dims(), { brand: 'Toyota' }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
});

test('same slug or alias under different brands stays distinct', () => {
  const ordered = orderCandidatePool(
    [
      candidate('Duster', dims(), { brand: 'Renault', slug: 'duster', aliases: ['دوستر'] }),
      candidate('Duster', dims(), { brand: 'Dacia', slug: 'duster', aliases: ['دوستر'] }),
    ],
    2,
  );
  assert.equal(ordered.selected.length, 2);
});

test('slug collides with name and alias identity, malformed aliases fail closed', () => {
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('Corolla', dims(), { brand: 'Toyota' }),
        candidate('Altis', dims(), { brand: 'Toyota', slug: 'corolla' }),
      ]),
    /duplicate candidate identity/,
  );
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('Corolla', dims(), { brand: 'Toyota', aliases: ['Altis'] }),
        candidate('Altis Sedan', dims(), { brand: 'Toyota', slug: 'altis' }),
      ]),
    /duplicate candidate identity/,
  );
  for (const aliases of [[null], [{}], [{ aliasName: 'Uno' }], ['']]) {
    assert.throws(
      () => orderCandidatePool([candidate('Corolla', dims(), { brand: 'Toyota', aliases })]),
      /every alias must carry/,
    );
  }
});

test('non-array aliases fail closed instead of being ignored', () => {
  assert.throws(
    () => orderCandidatePool([candidate('Toyota Corolla', dims(), { aliases: 'Uno' })]),
    /aliases must be an array/,
  );
});

test('non-text identity refuses and id/modelId namespaces do not collide', () => {
  assert.throws(
    () => orderCandidatePool([candidate({}, dims(), { brand: 'Toyota' })]),
    /name must be non-empty text/,
  );
  assert.throws(
    () => orderCandidatePool([candidate('Corolla', dims(), { brand: 123 })]),
    /brand must be non-empty text/,
  );
  const ordered = orderCandidatePool(
    [
      candidate('Corolla', dims(), { brand: 'Toyota', id: 'model:abc' }),
      candidate('Camry', dims(), { brand: 'Toyota', modelId: 'abc' }),
    ],
    2,
  );
  assert.equal(ordered.poolSize, 2);
});

test('brand split, unicode names and non-text impossible docs are handled honestly', () => {
  const split = orderCandidatePool(
    [
      candidate('Defender', dims(), { brand: 'Land Rover' }),
      candidate('Rover Defender', dims(), { brand: 'Land' }),
      candidate('北京 BJ40', dims(), { brand: 'BAIC' }),
      candidate('上海 BJ40', dims(), { brand: 'BAIC' }),
    ],
    4,
  );
  assert.equal(split.poolSize, 4);
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('No doc', dims({ valueFields: 0, unresolvedFields: 8 }), {
          impossible: { reason: {}, evidence: {} },
        }),
      ]),
    /documented resolution/,
  );
});

test('brandless bare identity collides with the branded model in either order', () => {
  for (const candidates of [
    [candidate('Corolla', dims()), candidate('Corolla', dims(), { brand: 'Toyota' })],
    [candidate('Corolla', dims(), { brand: 'Toyota' }), candidate('Corolla', dims())],
    [
      candidate('Altis', dims(), { aliases: ['corolla'] }),
      candidate('Corolla', dims(), { brand: 'Toyota' }),
    ],
    [
      candidate('Altis', dims(), { slug: 'corolla' }),
      candidate('Corolla', dims(), { brand: 'Toyota' }),
    ],
  ]) {
    assert.throws(() => orderCandidatePool(candidates, 2), /duplicate candidate identity/);
  }
});

test('legal brand suffix does not create a second brand identity', () => {
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Toyota Corolla', dims(), { brand: 'Toyota Motor' }),
          candidate('Corolla', dims(), { brand: 'Toyota' }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
});

test('corporate suffixes, full names and Latin specials do not inflate the pool', () => {
  for (const candidates of [
    [
      candidate('Corolla', dims(), { brand: 'Toyota Motor Corporation' }),
      candidate('Toyota Motor Corolla', dims(), { brand: 'Toyota' }),
    ],
    [
      candidate('Rio', dims(), { brand: 'Kia Corporation' }),
      candidate('Kia Rio', dims(), { brand: 'Kia' }),
    ],
    [
      candidate('Æon', dims(), { brand: 'Fixture' }),
      candidate('Aeon', dims(), { brand: 'Fixture' }),
    ],
    [
      candidate('Straße', dims(), { brand: 'Fixture' }),
      candidate('Strasse', dims(), { brand: 'Fixture' }),
    ],
    [
      candidate('Łódź', dims(), { brand: 'Fixture' }),
      candidate('Lodz', dims(), { brand: 'Fixture' }),
    ],
  ]) {
    assert.throws(() => orderCandidatePool(candidates, 2), /duplicate candidate identity/);
  }
  const distinct = orderCandidatePool(
    [
      candidate('Duster', dims(), { brand: 'Renault' }),
      candidate('Duster', dims(), { brand: 'Dacia' }),
    ],
    2,
  );
  assert.equal(distinct.poolSize, 2);
});

test('an alias declaring another brand collides with that brand model', () => {
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), {
            brand: 'Toyota',
            aliases: [{ name: 'Civic', brand: 'Honda' }],
          }),
          candidate('Civic', dims(), { brand: 'Honda' }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
});

test('dimension total is the fixed 0067 eight, not caller-chosen', () => {
  assert.throws(
    () =>
      orderCandidatePool(
        [candidate('Corolla', dims({ dimensionFields: 1, valueFields: 1 }), { brand: 'Toyota' })],
        1,
      ),
    /dimensionFields must be 8/,
  );
});

test('legal suffix in alias brand and brandless full name still collides', () => {
  for (const candidates of [
    [
      candidate('Corolla', dims(), {
        brand: 'Toyota',
        aliases: [{ name: 'Civic', brand: 'Honda Motor' }],
      }),
      candidate('Civic', dims(), { brand: 'Honda' }),
    ],
    [candidate('Toyota Motor Corolla', dims()), candidate('Corolla', dims(), { brand: 'Toyota' })],
  ]) {
    assert.throws(() => orderCandidatePool(candidates, 2), /duplicate candidate identity/);
  }
});

test('placeholder identity and UUID case do not inflate the pool', () => {
  assert.throws(
    () => orderCandidatePool([candidate('Unknown', dims(), { brand: 'Unknown' })], 1),
    /placeholder/,
  );
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), { brand: 'Toyota', modelId: id }),
          candidate('Camry', dims(), { brand: 'Toyota', modelId: id.toUpperCase() }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
});

test('nameAr, modelSlug, alias brandSlug and both modelId spellings are identity', () => {
  const base = candidate('Corolla', dims(), { brand: 'Toyota', nameAr: 'كورولا' });
  assert.throws(
    () => orderCandidatePool([base, candidate('كورولا', dims(), { brand: 'Toyota' })], 2),
    /duplicate/,
  );
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), { brand: 'Toyota', modelSlug: 'toyota-corolla' }),
          candidate('Corolla', dims(), { brand: 'Toyota', slug: 'toyota-corolla' }),
        ],
        2,
      ),
    /duplicate/,
  );
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), {
            brand: 'Toyota',
            aliases: [{ name: 'Civic', brandSlug: 'honda' }],
          }),
          candidate('Civic', dims(), { brand: 'Honda' }),
        ],
        2,
      ),
    /duplicate/,
  );
  assert.throws(
    () =>
      orderCandidatePool(
        [candidate('Corolla', dims(), { brand: 'Toyota', modelId: 'aaa', model_id: 'bbb' })],
        1,
      ),
    /disagree/,
  );
});

test('the pending ten cannot be selected or counted toward the need', () => {
  for (const held of [
    candidate('Optra', dims(), { brand: 'Chevrolet' }),
    candidate('Chevrolet Optra', dims()),
    candidate('Optra', dims(), { brand: 'Chevrolet', slug: 'chevrolet-optra' }),
    candidate('Cruze', dims(), { brand: 'Chevrolet', aliases: ['Optra'] }),
    candidate('Van', dims(), { brand: 'Ram Trucks' }),
    candidate('ChevroletOptra', dims()),
    candidate('RamVan', dims()),
  ]) {
    assert.throws(() => orderCandidatePool([held], 1), /pending model candidate is held/);
  }
});

test('brand aliases, Arabic held names and na/test placeholders refuse', () => {
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Cruze', dims(), { brand: 'Chevrolet' }),
          candidate('Cruze', dims(), { brand: 'Chevy' }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
  assert.throws(
    () =>
      orderCandidatePool(
        [candidate('Lacetti', dims(), { brand: 'Chevrolet', nameAr: 'أوبترا' })],
        1,
      ),
    /pending model candidate is held/,
  );
  assert.throws(
    () => orderCandidatePool([candidate('Test Model', dims(), { brand: 'Toyota' })], 1),
    /placeholder/,
  );
  assert.throws(
    () =>
      orderCandidatePool([candidate('Corolla', dims(), { brand: 'Toyota', nameAr: 'مجهول' })], 1),
    /placeholder/,
  );
});

test('brand-prefix spellings duplicate, Arabic brand unifies, bare held names refuse', () => {
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Cruze', dims(), { brand: 'Chevrolet' }),
          candidate('Chevy Cruze', dims(), { brand: 'Chevrolet' }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Cruze', dims(), { brand: 'Chevrolet' }),
          candidate('Cruze', dims(), { brand: 'شيفروليه' }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
  for (const held of [
    candidate('Optra', dims()),
    candidate('أوبترا', dims()),
    candidate('Van', dims()),
    candidate('Cruze', dims(), { slug: 'optra' }),
    candidate('Cruze', dims(), { aliases: ['Optra'] }),
    candidate('Chevy Optra', dims(), { brand: 'Chevrolet' }),
    candidate('Optra', dims(), { brand: 'شيفروليه' }),
  ]) {
    assert.throws(() => orderCandidatePool([held], 1), /pending model candidate is held/);
  }
});

test('a non-text alias brand refuses instead of escaping the pending hold', () => {
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Lacetti', dims(), {
            brand: 'Chevrolet',
            aliases: [{ name: 'Optra', brand: 123 }],
          }),
        ],
        1,
      ),
    /alias brand must be a non-empty name/,
  );
});

test('pool identity fields cannot smuggle a held model', () => {
  for (const held of [
    candidate('Corolla', dims(), { brand: 'Toyota', nameAr: 'شيفروليه أوبترا' }),
    candidate('Erga', dims(), { brand: 'Daihatsu', trim: 'J' }),
    candidate('Cruze', dims(), {
      brand: 'Chevrolet',
      aliases: [{ name: 'Cruze', slug: 'optra' }],
    }),
  ]) {
    assert.throws(() => orderCandidatePool([held], 1), /pending model candidate is held/);
  }
});

test('parent brand, Arabic brand, article and body variant do not inflate the pool', () => {
  for (const pair of [
    [
      candidate('Cruze', dims(), { brand: 'Chevrolet' }),
      candidate('Cruze', dims(), { brand: 'GM Chevrolet' }),
    ],
    [
      candidate('Corolla', dims(), { brand: 'Toyota' }),
      candidate('Corolla', dims(), { brand: 'تويوتا' }),
    ],
    [
      candidate('Corolla', dims(), { brand: 'Toyota' }),
      candidate('The Corolla', dims(), { brand: 'Toyota' }),
    ],
    [
      candidate('Corolla', dims(), { brand: 'Toyota' }),
      candidate('Corolla Sedan', dims(), { brand: 'Toyota' }),
    ],
  ]) {
    assert.throws(() => orderCandidatePool(pair), /duplicate candidate identity/);
  }
});

test('conflicting slug and alias-brand fields cannot shadow a held model', () => {
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Lacetti', dims(), {
            brand: 'Chevrolet',
            modelSlug: 'lacetti',
            model_slug: 'optra',
          }),
        ],
        1,
      ),
    /pending model candidate is held/,
  );
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), {
            brand: 'Toyota',
            aliases: [{ brand: 'Toyota', brandSlug: 'chevrolet', name: 'Optra' }],
          }),
        ],
        1,
      ),
    /pending model candidate is held/,
  );
  /* An alias slug is identity under its brand, like its name. */
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('Corolla', dims(), {
          brand: 'Toyota',
          aliases: [{ name: 'Foo', slug: 'camry' }],
        }),
        candidate('Camry', dims(), { brand: 'Toyota' }),
      ]),
    /duplicate candidate identity/,
  );
});

test('name_ar is identity and extended-Arabic spellings collide', () => {
  assert.throws(
    () =>
      orderCandidatePool(
        [candidate('Lacetti', dims(), { brand: 'Chevrolet', name_ar: 'أوبترا' })],
        1,
      ),
    /pending model candidate is held/,
  );
  assert.throws(
    () =>
      orderCandidatePool([
        candidate('Vento', dims(), { brand: 'Volkswagen', nameAr: 'فينتو' }),
        candidate('ڤينتو', dims(), { brand: 'Volkswagen' }),
      ]),
    /duplicate candidate identity/,
  );
  assert.throws(
    () => orderCandidatePool([candidate('Æolus', dims(), { brand: 'Dongfeng' })], 1),
    /pending model candidate is held/,
  );
});

test('alternate identity fields cannot shadow the held ten', () => {
  assert.throws(
    () =>
      orderCandidatePool(
        [candidate('Optra', dims(), { brand: 'Toyota', brandSlug: 'chevrolet' })],
        1,
      ),
    /pending model held|conflicting brand/,
  );
  assert.throws(
    () =>
      orderCandidatePool([candidate('Lacetti', dims(), { brand: 'Chevrolet', model: 'Optra' })], 1),
    /pending model held/,
  );
  assert.throws(
    () =>
      orderCandidatePool(
        [candidate('Something', dims(), { aliases: [{ name: 'Foo', slug: 'optra' }] })],
        1,
      ),
    /pending model candidate is held/,
  );
});

test('body variants and trim-first spellings are one distinct model', () => {
  for (const [brand, a, b] of [
    ['Toyota', 'Hilux', 'Hilux Pickup'],
    ['Ford', 'Transit', 'Transit Van'],
    ['Audi', 'A5', 'A5 Sportback'],
    ['Audi', 'A6', 'A6 Avant'],
    ['Skoda', 'Octavia', 'Octavia Combi'],
    ['Volkswagen', 'Golf', 'Golf Variant'],
    ['Toyota', 'Corolla', 'LS Corolla'],
  ]) {
    assert.throws(
      () =>
        orderCandidatePool([candidate(a, dims(), { brand }), candidate(b, dims(), { brand })], 2),
      /duplicate candidate identity/,
      `${brand} ${a} / ${b}`,
    );
  }
  /* A lone body word is still a model name. */
  const lone = orderCandidatePool(
    [
      candidate('Van', dims(), { brand: 'Fixture' }),
      candidate('Pickup', dims(), { brand: 'Fixture' }),
    ],
    2,
  );
  assert.equal(lone.poolSize, 2);
});

test('alternate identity fields collide instead of inflating the pool', () => {
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), { brand: 'Toyota' }),
          candidate('Camry', dims(), { brand: 'Toyota', model: 'Corolla' }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), { brand: 'Toyota' }),
          candidate('Corolla', dims(), { brand: 'Fixture', make: 'Toyota' }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
});

test('brandName alternate field cannot hide a held pair', () => {
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), {
            brand: 'Toyota',
            brandName: 'Chevrolet',
            modelName: 'Optra',
          }),
        ],
        1,
      ),
    /pending model held|conflicting brand identity/,
  );
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), {
            brand: 'Toyota',
            aliases: [{ name: 'Optra', brandName: 'Chevrolet' }],
          }),
        ],
        1,
      ),
    /held/,
  );
});

test('alias make/manufacturer and name_ar cannot hide a held model', () => {
  for (const [brand, name, aliases] of [
    ['Toyota', 'Corolla', [{ make: 'Chevrolet', name: 'Optra' }]],
    ['Toyota', 'Corolla', [{ manufacturer: 'Chevrolet', name: 'Optra' }]],
    ['Chevrolet', 'Lacetti', [{ name: 'Lacetti', name_ar: 'أوبترا' }]],
  ]) {
    assert.throws(
      () => orderCandidatePool([candidate(name, dims(), { brand, aliases })], 1),
      /held/,
    );
  }
  /* slug split from its trim: Erga alone is free, Erga + trim J is held. */
  assert.throws(
    () =>
      orderCandidatePool(
        [candidate('Something', dims(), { brand: 'Daihatsu', slug: 'erga', trim: 'J' })],
        1,
      ),
    /held/,
  );
});

test('prefix generation/door/body configurations and Arabic alias brands count once', () => {
  for (const [brand, a, b] of [
    ['Volkswagen', 'Golf', 'Mk8 Golf'],
    ['Volkswagen', 'Golf', 'Mark 8 Golf'],
    ['Toyota', 'Corolla', '5-Door Corolla'],
    ['Toyota', 'Hilux', 'Double Cab Hilux'],
    ['Alfa Romeo', 'Giulia', null],
    ['Great Wall', 'Jolion', null],
    ['BYD', 'Atto 3', null],
  ]) {
    const pool = [candidate(a, dims(), { brand })];
    if (b) pool.push(candidate(b, dims(), { brand }));
    else {
      const arBrand = { 'Alfa Romeo': 'ألفا روميو', 'Great Wall': 'جريت وول', BYD: 'بي واي دي' }[
        brand
      ];
      pool.push(candidate(a, dims(), { brand: arBrand }));
    }
    assert.throws(() => orderCandidatePool(pool, 2), /duplicate candidate identity/);
  }
});

test('alternate identity fields cannot hide a held model or split identity', () => {
  for (const extra of [
    { brand: 'Toyota', brandAr: 'شيفروليه', name: 'Optra' },
    { brand: 'Toyota', manufacturerSlug: 'chevrolet', name: 'Optra' },
    { brand: 'Toyota', makeSlug: 'chevrolet', name: 'Optra' },
    { brand: 'Chevrolet', name: 'Lacetti', alsoKnownAs: 'Optra' },
    { brand: 'Chevrolet', name: 'Lacetti', formerName: 'Optra' },
    { brand: 'Chevrolet', name: 'Lacetti', alias: 'Optra' },
    { brand: 'Chevrolet', name: 'Lacetti', modelAr: 'أوبترا' },
  ]) {
    const { name, ...rest } = extra;
    assert.throws(
      () => orderCandidatePool([candidate(name, dims(), rest)], 1),
      /pending model held/,
      JSON.stringify(extra),
    );
  }
  assert.throws(
    () =>
      orderCandidatePool(
        [
          candidate('Corolla', dims(), { brand: 'Toyota' }),
          candidate('Camry', dims(), { brand: 'Toyota', nameEn: 'Corolla' }),
        ],
        2,
      ),
    /duplicate candidate identity/,
  );
});
