/**
 * Two import shapes that silently inflated first-load JS past the bundle
 * budget gate (measured 2027-01-01 against the seeded API, web-build job):
 *
 * 1. ShareButton called useTranslations, pulling the next-intl client
 *    runtime (~12 kB gz) into three otherwise server-only routes
 *    (workshops/[id], parts/dealers/[slug], parts/offers/[id]). Its strings
 *    now arrive as server-resolved labels, like CopyTextButton's.
 * 2. foldSearchText was imported from the SearchAutocomplete client
 *    component file, pulling the whole combobox into CommunityFeed and
 *    StudioApproved (the community chunk carried aria-autocomplete code).
 *    It lives in @/lib/search-fold now; only SearchAutocomplete itself may
 *    be imported from that file, and only by pages that render it.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...parts) => readFileSync(join(webRoot, ...parts), 'utf8');

test('ShareButton takes server-resolved labels, never useTranslations', () => {
  const source = read('src', 'components', 'ShareButton.tsx');
  assert.doesNotMatch(
    source,
    /from 'next-intl'/,
    'ShareButton must not import next-intl: it drags the client runtime into server-only routes',
  );
  assert.match(source, /labels: \{ share: string; shareCopied: string \}/);
});

test('foldSearchText is imported from lib, not the autocomplete component', () => {
  const components = readdirSync(join(webRoot, 'src', 'components')).filter((f) =>
    f.endsWith('.tsx'),
  );
  for (const file of components) {
    if (file === 'SearchAutocomplete.tsx') continue;
    const source = read('src', 'components', file);
    assert.doesNotMatch(
      source,
      /foldSearchText[^;]*from '[^']*SearchAutocomplete'/,
      `${file} imports foldSearchText from SearchAutocomplete; use @/lib/search-fold`,
    );
  }
  assert.match(read('src', 'lib', 'search-fold.ts'), /export function foldSearchText/);
});
