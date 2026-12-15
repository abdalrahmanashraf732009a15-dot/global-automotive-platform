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
// Order 022 adds public domain as a seventh accepted form, kept apart from CC0.
const ACCEPTED = [
  'CC0',
  'cc0',
  'CC-BY',
  'cc-by',
  'Pexels License',
  'Unsplash License',
  'Public domain',
  'PD-USGov',
];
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

  it('allows exactly the five licences on the allowed list', () => {
    assert.deepEqual([...ALLOWED_LICENSES].sort(), [
      'cc-by',
      'cc0',
      'pexels license',
      'public domain',
      'unsplash license',
    ]);
    for (const license of ALLOWED_LICENSES) {
      assert.equal(validateImageLicense(license).ok, true, license);
    }
  });

  it('keeps public domain apart from CC0 (Order 022)', () => {
    assert.equal(canonicalizeImageLicense('Public domain'), 'public domain');
    assert.equal(canonicalizeImageLicense('PD-USGov'), 'public domain');
    assert.equal(canonicalizeImageLicense('PDM'), 'public domain');
    assert.notEqual(canonicalizeImageLicense('Public domain'), canonicalizeImageLicense('CC0'));
    assert.equal(requireAttribution('Public domain'), false);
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

  it('accepts public domain as its own type (Order 022 widened the list)', () => {
    // Order 016 refused it as "not on the allow-list". Order 022 adds it, as its own key: a work
    // whose copyright expired or never existed is not a CC0 waiver and must not be recorded as one.
    assert.equal(canonicalizeImageLicense('Public domain'), 'public domain');
    assert.deepEqual(validateImageLicense('Public domain'), { ok: true });
    assert.notEqual(canonicalizeImageLicense('Public domain'), canonicalizeImageLicense('CC0'));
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
