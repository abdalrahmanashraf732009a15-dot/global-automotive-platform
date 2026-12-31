import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { validateBatchImageManifest } from '../batch-image-manifest.js';

/* Fixture values only: no real Commons file, licence, author or checksum is claimed. */
function ccByEntry(overrides: Record<string, unknown> = {}) {
  return {
    recordId: 'example-make-example-model-2026',
    make: 'Example',
    model: 'Model',
    year: 2026,
    commonsTitle: 'File:Example Model fixture.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Example_Model_fixture.jpg',
    fileUrl: 'https://upload.wikimedia.org/wikipedia/commons/0/00/Example_Model_fixture.jpg',
    licenseRaw: 'CC BY 4.0',
    licenseType: 'CC-BY-4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    author: 'Fixture Author',
    attributionText:
      'Fixture Author / https://commons.wikimedia.org/wiki/File:Example_Model_fixture.jpg / CC BY 4.0',
    retrievedAt: '2026-12-31',
    sha256: 'a'.repeat(64),
    byteSize: 123456,
    width: 1600,
    height: 1000,
    mime: 'image/jpeg',
    viewType: 'exterior',
    depicts: 'Fixture statement: front three-quarter view of the claimed generation and body.',
    ...overrides,
  };
}

describe('validateBatchImageManifest', () => {
  it('accepts a complete CC-BY-4.0 proposal for human review, attaching nothing', () => {
    const verdict = validateBatchImageManifest({ entries: [ccByEntry()] });
    assert.equal(verdict.ok, true, verdict.errors.join('\n'));
    assert.equal(verdict.summary.market, 'missing');
    assert.equal(verdict.summary.attachesOrPublishes, false);
    assert.match(verdict.warnings.join('\n'), /does not currently expose or render attribution/);
  });

  it('accepts an empty manifest: no picture proposed is a valid, honest state', () => {
    const verdict = validateBatchImageManifest({ entries: [] });
    assert.equal(verdict.ok, true);
    assert.equal(verdict.summary.entries, 0);
  });

  it('refuses CC-BY-2.0 even though the search gate accepts the CC-BY family', () => {
    const verdict = validateBatchImageManifest({
      entries: [ccByEntry({ licenseRaw: 'CC BY 2.0', licenseType: 'CC-BY-2.0' })],
    });
    assert.equal(verdict.ok, false);
    assert.match(verdict.errors.join('\n'), /cannot reach a 2D vehicle_images row/);
  });

  it('refuses relabelling a CC BY 2.0 file as CC-BY-4.0', () => {
    const verdict = validateBatchImageManifest({
      entries: [ccByEntry({ licenseRaw: 'CC BY 2.0', licenseType: 'CC-BY-4.0' })],
    });
    assert.equal(verdict.ok, false);
    assert.match(verdict.errors.join('\n'), /does not state the claimed CC-BY-4\.0/);
  });

  it('refuses CC-BY-SA for a 2D catalogue picture', () => {
    const verdict = validateBatchImageManifest({
      entries: [ccByEntry({ licenseRaw: 'CC BY-SA 4.0', licenseType: 'CC-BY-SA-4.0' })],
    });
    assert.equal(verdict.ok, false);
  });

  it('requires author and a complete attribution line for CC-BY-4.0', () => {
    const verdict = validateBatchImageManifest({
      entries: [ccByEntry({ author: '', attributionText: 'someone / CC BY' })],
    });
    assert.equal(verdict.ok, false);
    assert.match(verdict.errors.join('\n'), /requires the author/);
    assert.match(verdict.errors.join('\n'), /must contain the Commons source page/);
  });

  it('requires real Commons hosts, a real checksum shape and identity evidence', () => {
    const verdict = validateBatchImageManifest({
      entries: [
        ccByEntry({
          sourceUrl: 'https://example.com/wiki/File:Example_Model_fixture.jpg',
          fileUrl: 'https://example.com/Example_Model_fixture.jpg',
          sha256: 'not-a-checksum',
          depicts: 'a car',
        }),
      ],
    });
    assert.equal(verdict.ok, false);
    assert.match(verdict.errors.join('\n'), /commons\.wikimedia\.org/);
    assert.match(verdict.errors.join('\n'), /upload\.wikimedia\.org/);
    assert.match(verdict.errors.join('\n'), /64-hex SHA-256/);
    assert.match(verdict.errors.join('\n'), /not identity evidence/);
  });

  it('refuses one downloaded file proposed for two different rows', () => {
    const verdict = validateBatchImageManifest({
      entries: [ccByEntry(), ccByEntry({ recordId: 'another-record-2026' })],
    });
    assert.equal(verdict.ok, false);
    assert.match(verdict.errors.join('\n'), /one photograph cannot prove two rows/);
  });

  it('keeps market missing when EG is proposed without a reviewer decision', () => {
    const verdict = validateBatchImageManifest({
      entries: [ccByEntry()],
      proposedMarketCode: 'EG',
    });
    assert.equal(verdict.ok, false);
    assert.equal(verdict.summary.market, 'missing');
    assert.match(verdict.errors.join('\n'), /reviewer decision/);
  });

  it('records EG only with a complete reviewer-decision record', () => {
    const verdict = validateBatchImageManifest({
      entries: [],
      proposedMarketCode: 'EG',
      marketDecision: {
        marketCode: 'EG',
        decidedBy: 'Fixture Reviewer',
        decidedAt: '2026-12-31',
        rationale: 'Fixture rationale recorded for the validator test.',
        evidenceUrl: 'https://example.com/fixture-decision',
      },
    });
    assert.equal(verdict.ok, true, verdict.errors.join('\n'));
    assert.equal(verdict.summary.market, 'EG');
    assert.equal(verdict.summary.attachesOrPublishes, false);
  });
});
