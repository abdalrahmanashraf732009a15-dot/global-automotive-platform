import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ALLOWED_LICENSES,
  REJECTED_LICENSES,
  attributionLine,
  canonicalizeImageLicense,
  requireAttribution,
  validateImageLicense,
} from '../license-validator.js';

// Order 016: six accepted forms, six refused forms, three attribution answers.
const ACCEPTED = ['CC0', 'cc0', 'CC-BY', 'cc-by', 'Pexels License', 'Unsplash License'];
const REFUSED = ['CC-BY-SA', 'CC-BY-NC', 'CC-BY-ND', 'unknown', 'copyright', 'CC-BY-NC-ND'];

describe('validateImageLicense', () => {
  for (const license of ACCEPTED) {
    it(`accepts ${license}`, () => {
      assert.deepEqual(validateImageLicense(license), { ok: true });
    });
  }

  for (const license of REFUSED) {
    it(`rejects ${license}`, () => {
      const result = validateImageLicense(license);
      assert.equal(result.ok, false);
      assert.ok(result.reason, `${license} must carry a reason`);
    });
  }

  it('refuses every licence on the rejected list', () => {
    for (const license of REJECTED_LICENSES) {
      const result = validateImageLicense(license);
      assert.equal(result.ok, false, license);
      assert.ok(result.reason, license);
    }
  });

  it('allows exactly the four licences on the allowed list', () => {
    assert.deepEqual([...ALLOWED_LICENSES].sort(), [
      'cc-by',
      'cc0',
      'pexels license',
      'unsplash license',
    ]);
    for (const license of ALLOWED_LICENSES) {
      assert.equal(validateImageLicense(license).ok, true, license);
    }
  });

  it('names ShareAlike in the reason, so the refusal is not read as an accident', () => {
    const result = validateImageLicense('CC-BY-SA');
    assert.equal(result.ok, false);
    assert.match(result.reason ?? '', /not allowed/);
  });

  it('refuses an empty licence instead of treating it as permissive', () => {
    assert.equal(validateImageLicense('').ok, false);
    assert.equal(validateImageLicense('   ').ok, false);
  });
});

describe('requireAttribution', () => {
  it('requires attribution for CC-BY', () => {
    assert.equal(requireAttribution('CC-BY'), true);
  });

  it('does not require attribution for CC0', () => {
    assert.equal(requireAttribution('CC0'), false);
  });

  it('does not require attribution for Pexels or Unsplash', () => {
    assert.equal(requireAttribution('Pexels License'), false);
    assert.equal(requireAttribution('Unsplash License'), false);
  });
});

describe('canonicalizeImageLicense', () => {
  it('resolves the versioned names Commons reports', () => {
    assert.equal(canonicalizeImageLicense('CC BY 4.0'), 'cc-by');
    assert.equal(canonicalizeImageLicense('CC BY-SA 4.0'), 'cc-by-sa');
    assert.equal(canonicalizeImageLicense('CC BY-NC 4.0'), 'cc-by-nc');
    assert.equal(canonicalizeImageLicense('CC BY-ND 4.0'), 'cc-by-nd');
    assert.equal(canonicalizeImageLicense('CC BY-NC-SA 3.0'), 'cc-by-nc-sa');
    assert.equal(canonicalizeImageLicense('CC BY-NC-ND 4.0'), 'cc-by-nc-nd');
    assert.equal(canonicalizeImageLicense('CC0 1.0'), 'cc0');
  });

  it('resolves a ported CC BY name without inventing a modifier', () => {
    assert.equal(canonicalizeImageLicense('CC BY 2.0 de'), 'cc-by');
  });

  it('leaves public domain unknown: it is not on the allow-list', () => {
    assert.equal(canonicalizeImageLicense('Public domain'), 'unknown');
    assert.equal(validateImageLicense('Public domain').ok, false);
  });

  it('refuses ShareAlike however the source spells it', () => {
    for (const name of ['CC-BY-SA', 'cc by sa', 'CC BY-SA 4.0', 'cc-by-sa 3.0']) {
      assert.equal(validateImageLicense(name).ok, false, name);
    }
  });
});

describe('attributionLine', () => {
  it('builds the footer line for a CC-BY image', () => {
    assert.equal(
      attributionLine({
        attribution: 'Jane Doe',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:X.jpg',
        license: 'CC BY 4.0',
      }),
      'Jane Doe / https://commons.wikimedia.org/wiki/File:X.jpg / CC BY',
    );
  });

  it('returns null for a licence that asks for no credit', () => {
    assert.equal(
      attributionLine({
        attribution: 'Jane Doe',
        sourceUrl: 'https://example.test',
        license: 'CC0',
      }),
      null,
    );
  });
});
