/**
 * The licence gate's own tests: the policy verdicts, the scope rule, the gate as a program, and
 * the compatibility of this policy with the image pipeline's validator on the WP16 branch.
 *
 * Order 018 (2026-12-14) refuses CC-BY-SA for 2D, and order 068 §4 (2026-12-18) allows it for 3D
 * model files, so a gate that only checks "the file is listed" is not enough: it has to check the
 * licence type the record names, against the half of the policy that record belongs to.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import {
  POLICY,
  POLICY_2D,
  POLICY_3D,
  allowedFor,
  checkLicenseType,
  normalizeLicenseType,
  refusalClasses,
  scopeOfFiles,
} from './license-policy.mjs';

const ROOT = join(__dirname, '..', '..');

test('every licence type the order names as refused is refused', () => {
  for (const refused of POLICY.refused) {
    assert.equal(refusalClasses(refused).length > 0, true, `${refused} must be a refused class`);
    assert.equal(checkLicenseType(refused).ok, false, `${refused} must be refused`);
  }
});

test('CC-BY-SA-4.0 is refused in the 2D scopes and allowed for 3D model files', () => {
  assert.equal(checkLicenseType('CC-BY-SA-4.0', 'media').ok, false);
  assert.equal(checkLicenseType('CC-BY-SA-4.0', 'fonts').ok, false);
  // Order 068 §4: the 3D half allows it, because the credit and the licence are published
  // beside the model.
  assert.equal(checkLicenseType('CC-BY-SA-4.0', 'models3d').ok, true);
  assert.equal(checkLicenseType('CC BY-SA 4.0', 'models3d').ok, true, 'the display name too');
  assert.deepEqual(refusalClasses('CC-BY-SA-4.0'), ['share-alike']);
  // the display name a source reports is the same licence
  assert.deepEqual(refusalClasses('CC BY-SA 4.0'), ['share-alike']);
  assert.deepEqual(refusalClasses('CC BY-NC-SA 4.0'), ['share-alike', 'non-commercial']);
});

test('the seven media types are allowed, and nothing else is', () => {
  for (const type of allowedFor('media')) {
    assert.equal(checkLicenseType(type).ok, true, `${type} must be allowed`);
  }
  for (const type of ['CC-BY-SA-4.0', 'MIT', 'OFL-1.1', 'proprietary-source', 'unknown', '']) {
    assert.equal(checkLicenseType(type).ok, false, `${type} must not be a media type`);
  }
});

test('public domain is a type of its own, not a spelling of CC0', () => {
  // Order 022 item 3: the two are recorded separately and never merged.
  assert.equal(checkLicenseType('PUBLIC-DOMAIN').ok, true);
  assert.equal(checkLicenseType('public domain').ok, true, 'the display name resolves to the type');
  assert.notEqual(normalizeLicenseType('public domain'), normalizeLicenseType('CC0-1.0'));
  assert.notEqual(normalizeLicenseType('PUBLIC-DOMAIN'), normalizeLicenseType('CC0'));
  assert.deepEqual(refusalClasses('public domain'), []);
});

test('a missing licence type is a refusal, not an unknown', () => {
  assert.equal(checkLicenseType(undefined).ok, false);
  assert.match(checkLicenseType(undefined).reason, /no licenseType/);
});

test('the database spelling project_generated is the same type as PROJECT-GENERATED', () => {
  assert.equal(
    normalizeLicenseType('project_generated'),
    normalizeLicenseType('PROJECT-GENERATED'),
  );
  assert.equal(checkLicenseType('project_generated').ok, true);
});

test('a record is a font record only when it lists font files and no other asset', () => {
  assert.equal(scopeOfFiles(['apps/web/public/fonts/Cairo.woff2']), 'fonts');
  assert.equal(
    scopeOfFiles(['apps/web/public/fonts/Cairo.woff2', 'apps/web/public/fonts/Cairo.OFL.txt']),
    'fonts',
  );
  assert.equal(scopeOfFiles(['apps/web/public/models/coupe.high.glb']), 'models3d');
  assert.equal(
    scopeOfFiles(['apps/web/public/models/coupe.gltf', 'apps/web/public/models/coupe.bin']),
    'models3d',
  );
  // An HDRI or a texture is a still image under the 2D rule, whatever pipeline it feeds.
  assert.equal(scopeOfFiles(['apps/web/public/hdr/studio.hdr']), 'media');
  assert.equal(scopeOfFiles([]), 'media');
});

test('the two halves of the policy disagree only about ShareAlike', () => {
  for (const type of POLICY_3D.refused) {
    assert.equal(checkLicenseType(type, 'models3d').ok, false, `${type} must be refused for 3D`);
  }
  for (const type of ['CC-BY-NC-4.0', 'CC-BY-ND-4.0', 'CC-BY-NC-ND-4.0']) {
    assert.equal(checkLicenseType(type, 'media').ok, false, `${type} must be refused for 2D`);
  }
  const only2d = POLICY_2D.refused.filter((t: string) => !POLICY_3D.refused.includes(t));
  assert.deepEqual(only2d.sort(), ['CC-BY-SA-2.0', 'CC-BY-SA-3.0', 'CC-BY-SA-4.0']);
});

test('an unknown scope is an error, not a silent default', () => {
  assert.throws(() => checkLicenseType('CC0-1.0', 'models' as never), /unknown licence scope/);
});

test('every record in the licence tables names a type its scope allows', () => {
  for (const file of ['3d-models.json', 'fonts.json', 'images.json']) {
    const table = JSON.parse(readFileSync(join(ROOT, 'docs/licenses', file), 'utf8'));
    for (const asset of table.assets ?? []) {
      /* `remoteFiles` scope a record the repository does not host (the catalogue serves its
         models from a dataset repo) without claiming they are on disk. */
      const scope = scopeOfFiles([...(asset.files ?? []), ...(asset.remoteFiles ?? [])]);
      const verdict = checkLicenseType(asset.licenseType, scope);
      assert.equal(verdict.ok, true, `${file} ${asset.id}: ${verdict.reason}`);
    }
  }
});

test('the gate passes on this repository', () => {
  const out = execFileSync('node', [join(ROOT, 'tools/licenses/check-licenses.mjs')], {
    encoding: 'utf8',
  });
  assert.match(out, /LICENSE CHECK: PASS/);
});

test('the gate refuses a 2D record whose type is not on the allow-list', () => {
  // The gate reads the tables through checkLicenseType, so the refusal path is the policy's.
  // This asserts the message an operator would see, which is what makes a failure fixable.
  const verdict = checkLicenseType('CC-BY-SA-4.0');
  assert.match(verdict.reason ?? '', /share-alike/);
  assert.match(verdict.reason ?? '', /spread to the whole platform/);
});

/**
 * Compatibility with the image sourcing pipeline (WP16: scripts/images/license-validator.ts, on
 * feat/vision-phase-a since PR #194). That validator works on the display names the stock sources
 * report and allows CC0, CC-BY, Pexels, Unsplash and public domain. Every media type this policy
 * allows that WP16 could ever see must be one of those; the two project types
 * (PROJECT-GENERATED, OWNER-GENERATED) never come from a stock source. Neither list may allow a
 * refused class, and public domain is one type in both lists, kept apart from CC0 (Order 022).
 */
test('the policy agrees with the WP16 image validator about what is refused', () => {
  const wp16Allowed = new Set([
    'cc0',
    'cc-by',
    'pexels license',
    'unsplash license',
    'public domain',
  ]);
  const wp16Rejected = new Set([
    'cc-by-sa',
    'cc-by-nc',
    'cc-by-nd',
    'cc-by-nc-sa',
    'cc-by-nc-nd',
    'unknown',
    'copyright',
  ]);
  const wp16Key = (type: string): string => {
    const normalized = normalizeLicenseType(type);
    if (normalized.startsWith('CC0')) return 'cc0';
    if (normalized.startsWith('CC-BY-SA')) return 'cc-by-sa';
    if (normalized.startsWith('CC-BY-NC')) return 'cc-by-nc';
    if (normalized.startsWith('CC-BY-ND')) return 'cc-by-nd';
    if (normalized.startsWith('CC-BY')) return 'cc-by';
    if (normalized.startsWith('PEXELS')) return 'pexels license';
    if (normalized.startsWith('UNSPLASH')) return 'unsplash license';
    if (normalized.startsWith('PUBLIC-DOMAIN')) return 'public domain';
    return normalized.toLowerCase();
  };
  for (const type of allowedFor('media')) {
    const key = wp16Key(type);
    assert.equal(wp16Rejected.has(key), false, `${type} is rejected by WP16 and allowed here`);
    if (!['project-generated', 'owner-generated'].includes(key)) {
      assert.equal(
        wp16Allowed.has(key),
        true,
        `${type} is not a WP16 licence and not a project type`,
      );
    }
  }
  assert.equal(checkLicenseType('CC-BY-SA-4.0').ok, false);
  assert.equal(wp16Rejected.has('cc-by-sa'), true);
  // public domain is allowed by both, as its own key, and is not merged into CC0
  assert.equal(wp16Allowed.has('public domain'), true);
  assert.equal(wp16Key('PUBLIC-DOMAIN'), 'public domain');
  assert.notEqual(wp16Key('PUBLIC-DOMAIN'), wp16Key('CC0-1.0'));
});

test('every 3D model record states its scope, so the validator does not read it as a picture', () => {
  /* The models are served from the dataset repo, so a record lists `remoteFiles` and not
     `files`. Reading only `files` left every one of them scoped as media, where CC-BY-SA is
     refused — three models failed the sweep for a licence the 3D policy allows (order 088). */
  const table = JSON.parse(readFileSync(join(ROOT, 'docs/licenses/3d-models.json'), 'utf8'));
  const models = table.assets.filter((asset) =>
    [...(asset.files ?? []), ...(asset.remoteFiles ?? [])].some((file) =>
      String(file).toLowerCase().endsWith('.glb'),
    ),
  );
  assert.ok(models.length > 0, 'the table carries 3D models');
  for (const asset of models) {
    assert.equal(asset.license_scope, '3d', `${asset.id} must state its scope`);
  }

  const fonts = table.assets.filter((asset) => asset.id.startsWith('font-'));
  assert.ok(fonts.length > 0, 'the table also carries fonts');
  for (const asset of fonts) {
    assert.equal(asset.license_scope, undefined, `${asset.id} must not claim the 3D scope`);
    assert.equal(scopeOfFiles(asset.files ?? asset.remoteFiles ?? []), 'fonts');
  }
});
