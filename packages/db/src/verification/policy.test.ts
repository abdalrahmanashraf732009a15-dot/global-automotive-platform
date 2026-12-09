/**
 * Decision 1 as code: the same six sentences the database test proves, proved here against
 * the functions the importer calls.
 *
 * These tests are the ones that can run anywhere, with no database: they fix the rule, the
 * reason a value is refused, and the reason a publisher is refused. The schema test beside
 * this one (0021-rules.test.ts) proves the database agrees.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  confirmRefusal,
  importedValueVerification,
  independentPublishers,
  presentedAs,
  publisherProblem,
  verificationStateOf,
  type Claim,
  type PublisherRegistration,
} from './policy.js';

function claim(
  publisherGroupKey: string,
  agreement: Claim['agreement'] = 'agrees',
  publisherKey = `${publisherGroupKey}-site`,
): Claim {
  return { publisherKey, publisherGroupKey, agreement };
}

const TOYOTA = claim('toyota', 'agrees', 'toyota');
const TOYOTA_DISTRIBUTOR = claim('toyota', 'agrees', 'toyota-ksa-alj');
const NISSAN = claim('nissan', 'agrees', 'nissan');

describe('rule 1: a manufacturer and its official distributor are one publisher', () => {
  it('counts two pages of one group as one publisher', () => {
    assert.deepEqual(independentPublishers([TOYOTA, TOYOTA_DISTRIBUTOR]), ['toyota']);
  });

  it('counts two groups as two publishers', () => {
    assert.deepEqual(independentPublishers([TOYOTA, NISSAN]), ['nissan', 'toyota']);
  });

  it('accepts a distributor registered in its manufacturer group', () => {
    const known = new Map<string, PublisherRegistration>([
      ['toyota', { key: 'toyota', name: 'Toyota', kind: 'manufacturer', groupKey: 'toyota' }],
    ]);
    assert.equal(
      publisherProblem(
        {
          key: 'toyota-ksa-alj',
          name: 'Abdul Latif Jameel',
          kind: 'official_distributor',
          groupKey: 'toyota',
          manufacturerKey: 'toyota',
        },
        known,
      ),
      null,
    );
  });

  it('refuses a distributor registered in a group of its own', () => {
    const known = new Map<string, PublisherRegistration>([
      ['toyota', { key: 'toyota', name: 'Toyota', kind: 'manufacturer', groupKey: 'toyota' }],
    ]);
    const problem = publisherProblem(
      {
        key: 'toyota-ksa-alj',
        name: 'Abdul Latif Jameel',
        kind: 'official_distributor',
        groupKey: 'alj',
        manufacturerKey: 'toyota',
      },
      known,
    );
    assert.equal(problem?.reasonCode, 'distributor_group_differs');
    assert.match(problem!.reason, /count as one publisher/);
  });

  it('refuses a distributor that names no manufacturer', () => {
    const problem = publisherProblem(
      { key: 'lonely', name: 'Lonely', kind: 'official_distributor', groupKey: 'lonely' },
      new Map(),
    );
    assert.equal(problem?.reasonCode, 'distributor_without_manufacturer');
  });
});

describe('rule 2: the second source must be genuinely independent', () => {
  it('does not confirm on two pages of one publisher', () => {
    const state = verificationStateOf([TOYOTA, TOYOTA_DISTRIBUTOR]);
    assert.equal(state, 'incomplete');
    assert.equal(presentedAs(state), 'unconfirmed');
  });

  it('confirms on two independent publishers that agree', () => {
    assert.equal(verificationStateOf([TOYOTA, NISSAN]), 'confirmed');
    assert.equal(presentedAs(verificationStateOf([TOYOTA, NISSAN])), 'confirmed');
  });

  it('counts a claim that does not agree as no publisher at all', () => {
    assert.deepEqual(independentPublishers([claim('nissan', 'unclear'), TOYOTA]), ['toyota']);
  });
});

describe('rule 3: a government body or accredited database may be the independent source', () => {
  const base = {
    key: 'gulf-db',
    name: 'GCC homologation database',
    kind: 'accredited_database' as const,
    groupKey: 'gulf-homologation',
  };

  it('refuses one whose entity is not documented', () => {
    const problem = publisherProblem(
      {
        ...base,
        termsUrl: 'https://example.org/terms',
        termsSummary: 'reuse allowed',
        termsCheckedAt: '2026-12-09',
      },
      new Map(),
    );
    assert.equal(problem?.reasonCode, 'publisher_entity_not_documented');
  });

  it('refuses one whose terms are not documented', () => {
    const problem = publisherProblem(
      { ...base, legalName: 'GCC Standardization Organization' },
      new Map(),
    );
    assert.equal(problem?.reasonCode, 'publisher_terms_not_documented');
  });

  it('refuses one that shares a manufacturer group', () => {
    const known = new Map<string, PublisherRegistration>([
      ['toyota', { key: 'toyota', name: 'Toyota', kind: 'manufacturer', groupKey: 'toyota' }],
    ]);
    const problem = publisherProblem(
      {
        ...base,
        key: 'toyota-gov',
        groupKey: 'toyota',
        legalName: 'Toyota government desk',
        termsUrl: 'https://example.org/terms',
        termsSummary: 'reuse allowed',
        termsCheckedAt: '2026-12-09',
      },
      known,
    );
    assert.equal(problem?.reasonCode, 'publisher_not_independent');
  });

  it('accepts one with the entity and the terms documented', () => {
    const problem = publisherProblem(
      {
        ...base,
        legalName: 'GCC Standardization Organization',
        termsUrl: 'https://example.org/terms',
        termsSummary: 'reuse allowed with attribution',
        termsCheckedAt: '2026-12-09',
      },
      new Map(),
    );
    assert.equal(problem, null);
  });
});

describe('rule 4: data is not confirmed until two independent sources agree', () => {
  it('refuses confirmation on one publisher', () => {
    const refusal = confirmRefusal([TOYOTA]);
    assert.equal(refusal?.reasonCode, 'not_two_independent_publishers');
    assert.match(refusal!.reason, /requires two independent publishers/);
  });

  it('refuses confirmation on no claim at all', () => {
    assert.equal(confirmRefusal([])?.reasonCode, 'not_two_independent_publishers');
  });

  it('refuses confirmation when a source disagrees', () => {
    const refusal = confirmRefusal([TOYOTA, NISSAN, claim('mitsubishi', 'disagrees')]);
    assert.equal(refusal?.reasonCode, 'sources_disagree');
  });

  it('allows confirmation when two independent publishers agree and nothing disagrees', () => {
    assert.equal(confirmRefusal([TOYOTA, NISSAN]), null);
  });
});

describe('rule 5: one source is the incomplete state, never a confirmation', () => {
  it('writes one source as unverified and incomplete', () => {
    assert.deepEqual(importedValueVerification([TOYOTA]), {
      verificationStatus: 'unverified',
      state: 'incomplete',
    });
  });

  it('writes no source as unverified with no state', () => {
    assert.deepEqual(importedValueVerification([]), {
      verificationStatus: 'unverified',
      state: 'unverified',
    });
  });

  it('writes a disagreement as conflicting, not as a confirmation', () => {
    assert.deepEqual(importedValueVerification([TOYOTA, claim('nissan', 'disagrees')]), {
      verificationStatus: 'unverified',
      state: 'conflicting',
    });
  });

  it('never presents anything but the confirmed state as confirmed', () => {
    assert.equal(presentedAs('unverified'), 'unconfirmed');
    assert.equal(presentedAs('incomplete'), 'unconfirmed');
    assert.equal(presentedAs('conflicting'), 'unconfirmed');
    assert.equal(presentedAs('confirmed'), 'confirmed');
  });
});
