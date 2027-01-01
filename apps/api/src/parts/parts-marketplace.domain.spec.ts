import {
  PART_TYPES,
  canTransition,
  checkSubmission,
  compareOffers,
  completenessScore,
  distinctOfferPhotos,
  confirmAvailability,
  expandSynonyms,
  guidedMountingPosition,
  isOfferExpired,
  mountingComponents,
  normalizeGuidedFields,
  normalizePartNumber,
  offerExpiresAt,
  partFingerprint,
  trustLevel,
  type OfferDraft,
} from './parts-marketplace.domain';

const photos = [
  { kind: 'full' as const, url: 'https://example.test/full.jpg' },
  { kind: 'label' as const, url: 'https://example.test/label.jpg' },
  { kind: 'mounting' as const, url: 'https://example.test/mount.jpg' },
];

const baseOffer: OfferDraft = {
  partTypeCode: 'spark-plug',
  marketName: 'بوجيه إيريديوم',
  manufacturer: 'NGK',
  partModel: 'Laser Iridium',
  manufacturerNumber: 'ILZKR7B-11',
  oemNumber: '12290-R48-H01',
  alternateNumbers: ['5787'],
  countryOfOrigin: 'اليابان',
  manufactureYear: 2025,
  description: 'بوجيه إيريديوم أصلي',
  guidedFields: {
    threadSize: 'M12',
    electrodeMaterial: 'إيريديوم',
    gap: '1.1',
    quantityPerPack: '4',
  },
  fitments: [{ carBrand: 'Honda', carModel: 'Accord' }],
  photos,
  condition: 'new',
  quantity: 10,
  priceAmount: 450,
  city: 'القاهرة',
  warranty: '6 شهور',
  contactPhone: '01000000000',
};

describe('part types registry', () => {
  it('has at least 17 types, each with 3-6 guided fields', () => {
    expect(PART_TYPES.length).toBeGreaterThanOrEqual(17);
    for (const t of PART_TYPES) {
      expect(t.guidedFields.length).toBeGreaterThanOrEqual(3);
      expect(t.guidedFields.length).toBeLessThanOrEqual(6);
    }
  });
});

describe('synonym expansion', () => {
  it('maps the baseline market words بوجيهات and تيل فرامل', () => {
    expect(expandSynonyms('بوجيهات').typeCodes).toEqual(['spark-plug']);
    expect(expandSynonyms('عاوز تيل فرامل').typeCodes).toEqual(['brake-pad']);
    expect(expandSynonyms('تيل').typeCodes).toEqual(['brake-pad']);
  });
  it('reads market forms with the definite article and punctuation', () => {
    expect(expandSynonyms('تيل الفرامل').typeCodes).toEqual(['brake-pad']);
    expect(expandSynonyms('تيل الفرامل').terms).toEqual([]);
    expect(expandSynonyms('بوجيهات،').typeCodes).toEqual(['spark-plug']);
    expect(expandSynonyms('البوجيهات').typeCodes).toEqual(['spark-plug']);
  });
  it('folds Arabic spelling variants', () => {
    expect(expandSynonyms('بطاريه').typeCodes).toEqual(['battery']);
    expect(expandSynonyms('شمعة احتراق').typeCodes).toEqual(['spark-plug']);
  });
  it('keeps leftover terms and detects a number candidate', () => {
    const r = expandSynonyms('بوجيهات NGK');
    expect(r.typeCodes).toEqual(['spark-plug']);
    expect(r.terms).toContain('ngk');
    expect(expandSynonyms('ILZKR7B-11').numberCandidate).toBe('ILZKR7B11');
    expect(expandSynonyms('بوجيهات').numberCandidate).toBe('');
  });
  it('reads a separator number beside a maker or market word as a number search', () => {
    for (const q of ['ILZKR7B-11', 'بوجيهات ILZKR7B-11', 'NGK ILZKR7B-11', 'ILZKR7B 11']) {
      expect(expandSynonyms(q).numberCandidates).toContain('ILZKR7B11');
    }
    const maker = expandSynonyms('NGK ILZKR7B-11');
    expect(maker.terms).toEqual(['ngk']);
    const pads = expandSynonyms('تيل فرامل ATE 12345');
    expect(pads.typeCodes).toEqual(['brake-pad']);
    expect(pads.numberCandidates).toContain('12345');
    expect(pads.terms).toEqual(['ate']);
    expect(expandSynonyms('بوجيهات ٥٧٨٧').numberCandidates).toContain('5787');
  });
});

describe('fingerprint', () => {
  it('links two dealers describing the same numbered part', () => {
    const a = partFingerprint(baseOffer);
    const b = partFingerprint({
      ...baseOffer,
      marketName: 'اسم سوق مختلف',
      manufacturerNumber: 'ilzkr7b 11',
      oemNumber: null,
    });
    expect(a).toBe(b);
  });
  it('separates different numbers, types and manufacturers', () => {
    const a = partFingerprint(baseOffer);
    expect(partFingerprint({ ...baseOffer, manufacturerNumber: 'OTHER-1' })).not.toBe(a);
    expect(partFingerprint({ ...baseOffer, partTypeCode: 'ignition-coil' })).not.toBe(a);
    expect(partFingerprint({ ...baseOffer, manufacturer: 'Bosch' })).not.toBe(a);
  });
  it('uses model + guided fields when there is no visible number', () => {
    const unnumbered = {
      ...baseOffer,
      manufacturerNumber: null,
      oemNumber: null,
      alternateNumbers: [],
      noVisibleNumber: true,
    };
    expect(partFingerprint(unnumbered)).toBe(partFingerprint({ ...unnumbered }));
    expect(
      partFingerprint({
        ...unnumbered,
        guidedFields: { ...unnumbered.guidedFields, gap: '0.8' },
      }),
    ).not.toBe(partFingerprint(unnumbered));
  });
  it('keeps number namespaces apart so an alternate cannot inherit a definition', () => {
    const numbered = partFingerprint(baseOffer);
    const alternateOnly = partFingerprint({
      ...baseOffer,
      manufacturerNumber: null,
      oemNumber: null,
      alternateNumbers: ['ILZKR7B-11'],
    });
    expect(alternateOnly).not.toBe(numbered);
    const oemOnly = partFingerprint({
      ...baseOffer,
      manufacturerNumber: null,
      oemNumber: 'ILZKR7B-11',
      alternateNumbers: [],
    });
    expect(oemOnly).not.toBe(numbered);
    expect(oemOnly).not.toBe(alternateOnly);
  });
  it('separates guided variants of the same numbered part', () => {
    expect(
      partFingerprint({
        ...baseOffer,
        guidedFields: { ...baseOffer.guidedFields, gap: '0.8' },
      }),
    ).not.toBe(partFingerprint(baseOffer));
  });
  it('normalizes numbers separator-free', () => {
    expect(normalizePartNumber('03.0137-0150.2')).toBe('03013701502');
  });
});

describe('completeness', () => {
  it('scores a full listing high and a thin one low', () => {
    expect(completenessScore(baseOffer)).toBeGreaterThanOrEqual(90);
    expect(
      completenessScore({
        partTypeCode: 'spark-plug',
        marketName: 'بوجيه',
        manufacturer: 'NGK',
      }),
    ).toBeLessThan(30);
  });
  it('rewards photos and the label photo', () => {
    const without = completenessScore({ ...baseOffer, photos: [] });
    expect(completenessScore(baseOffer)).toBeGreaterThan(without);
  });
  it('gives unreviewed dealer text no completeness or ranking points', () => {
    const bare = { ...baseOffer, description: null, notes: null };
    expect(completenessScore({ ...bare, description: 'يركب على كورولا أكيد' })).toBe(
      completenessScore(bare),
    );
    expect(completenessScore({ ...bare, notes: 'توافق مؤكد OEM' })).toBe(completenessScore(bare));
  });
  it('counts one photo file once, however many kinds or spellings repeat it', () => {
    const repeated = Array.from({ length: 6 }, (_, i) => ({
      kind: (['full', 'label', 'mounting'] as const)[i % 3],
      url: 'https://EXAMPLE.test/photos/part.jpg/?b=2&a=1#front',
    }));
    expect(distinctOfferPhotos(repeated)).toHaveLength(1);
    expect(completenessScore({ ...baseOffer, photos: repeated })).toBe(
      completenessScore({ ...baseOffer, photos: [repeated[0]] }),
    );
    const uploaded = distinctOfferPhotos([
      { kind: 'full', url: '/api/part-offers/photos/parts/user-1/photo-1.jpg' },
      {
        kind: 'label',
        url: 'https://vision.example/api/v1/part-offers/photos/parts/user-1/photo-1.jpg?x=1',
      },
    ]);
    expect(uploaded).toHaveLength(1);
    const sameFile = distinctOfferPhotos([
      { kind: 'full', url: 'https://cdn.example.test/a.jpg' },
      { kind: 'label', url: 'https://cdn.example.test:443/a.jpg' },
      { kind: 'mounting', url: 'https://cdn.example.test./a.jpg' },
    ]);
    expect(sameFile).toHaveLength(1);
    /* Query/scheme spellings of one external file are one photo: they
       must not pass the three-photo gate or earn completeness thrice. */
    const querySpellings = distinctOfferPhotos([
      { kind: 'full', url: 'https://cdn.example.test/part.jpg?x=1' },
      { kind: 'label', url: 'https://cdn.example.test/part.jpg?x=2' },
      { kind: 'mounting', url: 'http://cdn.example.test/part.jpg?x=3' },
    ]);
    expect(querySpellings).toHaveLength(1);
  });
  it('gives unreviewed dealer fitments no completeness or ranking points', () => {
    expect(completenessScore({ ...baseOffer, fitments: [] })).toBe(completenessScore(baseOffer));
    expect(
      completenessScore({
        ...baseOffer,
        fitments: [{ carBrand: 'Hyundai', carModel: 'Elantra', isExclusion: true }],
      }),
    ).toBe(completenessScore({ ...baseOffer, fitments: [] }));
  });
});

describe('submission check', () => {
  it('accepts a complete offer', () => {
    expect(checkSubmission(baseOffer)).toEqual({ ok: true, errors: [], stricterReview: false });
  });
  it('requires name, manufacturer, model-or-number and one number', () => {
    const r = checkSubmission({ partTypeCode: 'spark-plug', marketName: '', manufacturer: '' });
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/market name/);
    expect(r.errors.join(' ')).toMatch(/manufacturer/);
    expect(r.errors.join(' ')).toMatch(/one number/);
  });
  it('allows no-visible-number but flags stricter review', () => {
    const r = checkSubmission({
      ...baseOffer,
      manufacturerNumber: null,
      oemNumber: null,
      alternateNumbers: [],
      noVisibleNumber: true,
    });
    expect(r.ok).toBe(true);
    expect(r.stricterReview).toBe(true);
  });
  it('a blank-named fitment names no car and does not pass the gate', () => {
    const r = checkSubmission({
      ...baseOffer,
      fitments: [{ carBrand: '', carModel: ' ' }],
    } as Parameters<typeof checkSubmission>[0]);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/at least one car fitment/);
  });
  it('requires 3 directed photos, and a defect photo for used parts', () => {
    expect(checkSubmission({ ...baseOffer, photos: photos.slice(0, 2) }).ok).toBe(false);
    expect(
      checkSubmission({
        ...baseOffer,
        photos: [
          { kind: 'full', url: 'a' },
          { kind: 'full', url: 'b' },
          { kind: 'full', url: 'c' },
        ],
      }).errors.join(' '),
    ).toMatch(/label/);
    const samePhoto = checkSubmission({
      ...baseOffer,
      photos: [
        { kind: 'full', url: 'https://example.test/part.jpg' },
        { kind: 'label', url: 'https://example.test/part.jpg/' },
        { kind: 'mounting', url: 'https://example.test/part.jpg#side' },
      ],
    });
    expect(samePhoto.ok).toBe(false);
    expect(samePhoto.errors.join(' ')).toMatch(/same photo/);
    expect(samePhoto.errors.join(' ')).toMatch(/at least 3 photos/);
    expect(checkSubmission({ ...baseOffer, condition: 'used' }).errors.join(' ')).toMatch(/defect/);
    expect(
      checkSubmission({
        ...baseOffer,
        condition: 'used',
        photos: [...photos, { kind: 'defect', url: 'd' }],
      }).ok,
    ).toBe(true);
  });
});

describe('submission gate details', () => {
  it('requires mounting position for types that filter by it', () => {
    const pads = { ...baseOffer, partTypeCode: 'brake-pad', guidedFields: {} };
    expect(checkSubmission(pads).errors.join(' ')).toMatch(/mounting position/);
    expect(checkSubmission({ ...pads, guidedFields: { mountingPosition: 'أمامي' } }).ok).toBe(true);
    expect(
      checkSubmission({
        ...pads,
        fitments: [{ carBrand: 'Honda', carModel: 'Accord', mountingPosition: 'أمامي' }],
      }).ok,
    ).toBe(true);
    expect(
      checkSubmission({
        ...pads,
        guidedFields: { mountingPosition: 'أمامي' },
        fitments: [{ carBrand: 'Honda', carModel: 'Accord', mountingPosition: 'خلفي' }],
      }).errors.join(' '),
    ).toMatch(/contradicts/);
  });
  it('two-axis mounting types keep axle and side as separate fields', () => {
    const shock = {
      ...baseOffer,
      partTypeCode: 'shock-absorber',
      guidedFields: { mountingAxle: 'أمامي', mountingSide: 'يمين' },
    };
    expect(checkSubmission(shock).ok).toBe(true);
    expect(guidedMountingPosition('shock-absorber', shock.guidedFields)).toBe('أمامي يمين');
    expect(
      checkSubmission({ ...shock, guidedFields: { mountingAxle: 'أمامي' } }).errors.join(' '),
    ).toMatch(/mounting position/);
    expect(
      checkSubmission({
        ...shock,
        fitments: [{ carBrand: 'Honda', carModel: 'Accord', mountingPosition: 'خلفي يمين' }],
      }).errors.join(' '),
    ).toMatch(/contradicts/);
    /* A stored legacy composite reads back into the two declared axes. */
    expect(
      normalizeGuidedFields('shock-absorber', { mountingPosition: 'أمامي يمين' }).values,
    ).toEqual({ mountingAxle: 'أمامي', mountingSide: 'يمين' });
    expect(
      checkSubmission({ ...shock, guidedFields: { mountingPosition: 'front right' } }).ok,
    ).toBe(true);
  });
  it('non-axial mounting types accept their declared mounting values only', () => {
    for (const [code, value] of [
      ['fuel-filter', 'خارجي'],
      ['fuel-filter', 'داخل التانك'],
      ['fuel-pump', 'داخل التانك'],
      ['fuel-pump', 'خارجية'],
      ['lambda-sensor', 'قبل علبة البيئة'],
      ['lambda-sensor', 'بعد علبة البيئة'],
      ['wiper-blade', 'سائق'],
      ['wiper-blade', 'راكب'],
      ['wiper-blade', 'خلفية'],
    ] as const) {
      expect(normalizeGuidedFields(code, { mountingPosition: value }).errors).toEqual([]);
      expect(
        checkSubmission({
          ...baseOffer,
          partTypeCode: code,
          guidedFields: { mountingPosition: value },
        }).ok,
      ).toBe(true);
    }
    /* Free compatibility prose in the mounting field still refuses. */
    expect(
      normalizeGuidedFields('fuel-filter', {
        mountingPosition: 'يركب على كورولا مؤكد',
      }).errors.join(' '),
    ).toMatch(/declared mounting values/);
  });
  it('refuses invented guided fields and a zero quantity', () => {
    const invented = {
      ...baseOffer,
      guidedFields: { ...baseOffer.guidedFields, trust: 'OEM confirmed' },
    };
    expect(checkSubmission(invented).errors.join(' ')).toMatch(/unknown guided field/);
    expect(normalizeGuidedFields('spark-plug', invented.guidedFields).values).not.toHaveProperty(
      'trust',
    );
    expect(normalizeGuidedFields('spark-plug', { gap: 'x'.repeat(121) }).errors.join(' ')).toMatch(
      /too long/,
    );
    expect(normalizeGuidedFields('spark-plug', { gap: { value: '0.8' } }).errors.join(' ')).toMatch(
      /must be text/,
    );
    expect(
      checkSubmission({
        ...baseOffer,
        fitments: [{ carBrand: 'Honda', carModel: 'Accord', isExclusion: true }],
      }).errors.join(' '),
    ).toMatch(/at least one car fitment/);
    expect(
      checkSubmission({
        ...baseOffer,
        fitments: [
          { carBrand: 'Honda', carModel: 'Accord' },
          { carBrand: 'Honda', carModel: 'Civic', isExclusion: true },
        ],
      }).ok,
    ).toBe(true);
    expect(checkSubmission({ ...baseOffer, quantity: 0 }).errors.join(' ')).toMatch(
      /positive quantity/,
    );
  });
  it('refuses punctuation-only part numbers and unbounded alternates', () => {
    expect(
      checkSubmission({
        ...baseOffer,
        partModel: null,
        manufacturerNumber: '---',
        oemNumber: null,
        alternateNumbers: [],
      }).errors.join(' '),
    ).toMatch(/must contain a letter or digit/);
    expect(checkSubmission({ ...baseOffer, alternateNumbers: ['///'] }).errors.join(' ')).toMatch(
      /alternate number 1 must contain/,
    );
    expect(
      checkSubmission({ ...baseOffer, alternateNumbers: ['A'.repeat(121)] }).errors.join(' '),
    ).toMatch(/alternate number 1 is too long/);
    expect(checkSubmission({ ...baseOffer, manufacturerNumber: 'ILZKR7B-11' }).ok).toBe(true);
  });
  it('refuses a reversed fitment year range and a zero price', () => {
    expect(
      checkSubmission({
        ...baseOffer,
        fitments: [{ carBrand: 'Honda', carModel: 'Accord', yearFrom: 2025, yearTo: 2020 }],
      }).errors.join(' '),
    ).toMatch(/year range is reversed/);
    expect(checkSubmission({ ...baseOffer, priceAmount: 0 }).errors.join(' ')).toMatch(
      /positive price/,
    );
  });
});

describe('trust', () => {
  it('never upgrades a dealer claim or a transferred reference', () => {
    expect(trustLevel({ oemNumber: 'X', reviewed: false })).toBe('dealer_claim');
    expect(trustLevel({ oemNumber: 'X', reviewed: true, referenceOnly: true })).toBe(
      'dealer_claim',
    );
    expect(trustLevel({ reviewed: true })).toBe('reviewed');
    expect(trustLevel({ oemNumber: 'X', reviewed: true })).toBe('oem');
  });
});

describe('expiry (30 days)', () => {
  const published = new Date('2026-12-31T10:00:00Z');
  it('expires exactly 30 days after publishing', () => {
    expect(offerExpiresAt(published).toISOString()).toBe('2027-01-30T10:00:00.000Z');
    expect(isOfferExpired(offerExpiresAt(published), new Date('2027-01-30T09:59:00Z'))).toBe(false);
    expect(isOfferExpired(offerExpiresAt(published), new Date('2027-01-30T10:00:00Z'))).toBe(true);
  });
  it('confirmation restarts the clock without stacking', () => {
    const confirmAt = new Date('2027-01-20T10:00:00Z');
    const { lastConfirmedAt, expiresAt } = confirmAvailability(confirmAt);
    expect(lastConfirmedAt).toEqual(confirmAt);
    expect(expiresAt.toISOString()).toBe('2027-02-19T10:00:00.000Z');
  });
});

describe('status transitions', () => {
  it('publishes only out of review', () => {
    expect(canTransition('draft', 'published')).toBe(false);
    expect(canTransition('draft', 'in_review')).toBe(true);
    expect(canTransition('in_review', 'published')).toBe(true);
    expect(canTransition('published', 'sold')).toBe(true);
    expect(canTransition('published', 'expired')).toBe(true);
    expect(canTransition('sold', 'published')).toBe(false);
    expect(canTransition('expired', 'in_review')).toBe(true);
    expect(canTransition('expired', 'sold')).toBe(true);
    expect(canTransition('expired', 'published')).toBe(false);
  });
});

describe('search ranking', () => {
  const offer = (over: Partial<Parameters<typeof compareOffers>[0]>) => ({
    exactNumberMatch: false,
    trust: 'dealer_claim' as const,
    completeness: 50,
    sameCity: false,
    freshnessAt: 1000,
    priceAmount: 100,
    ...over,
  });
  it('orders exact number > trust > completeness > proximity > freshness > price', () => {
    const sorted = [
      offer({ priceAmount: 10 }), // cheapest but nothing else: last
      offer({ freshnessAt: 2000 }),
      offer({ sameCity: true }),
      offer({ completeness: 90 }),
      offer({ trust: 'reviewed' }),
      offer({ trust: 'oem' }),
      offer({ exactNumberMatch: true }),
    ].sort(compareOffers);
    expect(sorted[0].exactNumberMatch).toBe(true);
    expect(sorted[1].trust).toBe('oem');
    expect(sorted[2].trust).toBe('reviewed');
    expect(sorted[3].completeness).toBe(90);
    expect(sorted[4].sameCity).toBe(true);
    expect(sorted[5].freshnessAt).toBe(2000);
    expect(sorted[6].priceAmount).toBe(10);
  });
});

describe('guided mounting values state components only', () => {
  it('refuses a compatibility claim smuggled into a mounting field', () => {
    const out = normalizeGuidedFields('shock-absorber', {
      mountingAxle: 'أمامي يركب كورولا 2020 توافق مؤكد',
      mountingSide: 'يمين',
    });
    expect(out.errors.join(' ')).toMatch(/mounting components/);
    expect(out.values.mountingAxle).toBeUndefined();
    expect(out.values.mountingSide).toBe('يمين');
  });
  it('canonicalizes English mounting components', () => {
    expect(
      normalizeGuidedFields('shock-absorber', {
        mountingAxle: 'front',
        mountingSide: 'right',
      }).values,
    ).toEqual({ mountingAxle: 'أمامي', mountingSide: 'يمين' });
  });
});

describe('composite mounting read-back', () => {
  it('reads the Arabic conjunction forms as both components', () => {
    expect(mountingComponents('أمامي وخلفي')).toEqual({ axle: 'أمامي وخلفي', side: null });
    expect(mountingComponents('يمين وشمال')).toEqual({ axle: null, side: 'يمين وشمال' });
    expect(mountingComponents('أمامي وخلفي يمين وشمال')).toEqual({
      axle: 'أمامي وخلفي',
      side: 'يمين وشمال',
    });
  });
});
