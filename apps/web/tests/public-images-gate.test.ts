import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(
  'data:text/javascript,' +
    encodeURIComponent(`
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (error) {
    if (specifier.startsWith('.') && !/\\.[cm]?[jt]s$/.test(specifier)) {
      return next(specifier + '.ts', context);
    }
    throw error;
  }
}`),
);

process.chdir(new URL('..', import.meta.url).pathname);
const { publicImageFromPath, servePublicImage } = await import('../src/lib/public-images-gate.ts');

const DISPLAYED = {
  display_status: 'displayed',
  licence: 'OWNER-GENERATED',
  reason: 'OWNER-GENERATED: made for this project',
  verified_by: 'owner',
  verified_at: '2026-12-31T00:00:00+02:00',
};
const req = { method: 'GET', headers: { get: () => null } };

test('path shapes: only the three withheld groups, no traversal', () => {
  assert.equal(
    publicImageFromPath(['images', 'sections', 'exterior.jpg'])?.assetId,
    'img-home-section-cards',
  );
  assert.equal(
    publicImageFromPath(['images', 'vehicles', 'ai', 'manifest.json'])?.assetId,
    'img-vehicle-ai-renders',
  );
  assert.equal(
    publicImageFromPath(['images', 'vehicles', 'ai', '840', 'x.jpg'])?.assetId,
    'img-vehicle-ai-renders',
  );
  assert.equal(
    publicImageFromPath(['images', 'maps', 'world-ne-110m.svg'])?.assetId,
    'map-world-ne-110m',
  );
  assert.equal(publicImageFromPath(['images', 'maps', 'other.svg']), null);
  assert.equal(publicImageFromPath(['images', 'sections', '..', 'secret.jpg']), null);
  assert.equal(publicImageFromPath(['images', 'hero', 'x.jpg']), null);
});

test('withheld record refuses the direct URL; displayed serves the file', async () => {
  const withheld = await servePublicImage(req, ['images', 'sections', 'exterior.jpg'], {
    readState: async () => ({
      'img-home-section-cards': { ...DISPLAYED, display_status: 'not_displayed' },
    }),
  });
  assert.equal(withheld.status, 404);
  assert.equal(withheld.body, null);

  const noState = await servePublicImage(req, ['images', 'sections', 'exterior.jpg'], {
    readState: async () => ({}),
  });
  assert.equal(noState.status, 404);

  const served = await servePublicImage(req, ['images', 'sections', 'exterior.jpg'], {
    readState: async () => ({ 'img-home-section-cards': DISPLAYED }),
  });
  assert.equal(served.status, 200);
  assert.ok((served.body?.byteLength ?? 0) > 0);
});
