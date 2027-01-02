import { REGISTERED_SOURCE_NAMES, publicSourceName } from './source-allowlist';

describe('publicSourceName', () => {
  it('shows every registered source name as itself', () => {
    expect(REGISTERED_SOURCE_NAMES.length).toBeGreaterThan(0);
    expect(new Set(REGISTERED_SOURCE_NAMES).size).toBe(REGISTERED_SOURCE_NAMES.length);
    for (const name of REGISTERED_SOURCE_NAMES) {
      expect(publicSourceName(name)).toBe(name);
    }
  });

  it('trims surrounding whitespace before matching', () => {
    const name = REGISTERED_SOURCE_NAMES[0] as string;
    expect(publicSourceName(`  ${name}  `)).toBe(name);
  });

  it('returns null for a missing or blank name', () => {
    expect(publicSourceName(null)).toBeNull();
    expect(publicSourceName('')).toBeNull();
    expect(publicSourceName('   ')).toBeNull();
  });

  it('returns null for a source nobody registered', () => {
    expect(publicSourceName('Some Dealer Website')).toBeNull();
    expect(publicSourceName('Wikipedia')).toBeNull();
  });

  it('matches registered names exactly, case and suffix included', () => {
    const name = REGISTERED_SOURCE_NAMES[0] as string;
    expect(publicSourceName(name.toLowerCase())).toBeNull();
    expect(publicSourceName(`${name} (mirror)`)).toBeNull();
    expect(publicSourceName(name.slice(0, -1))).toBeNull();
  });

  it('never shows a name that calls itself a fixture, preview or placeholder', () => {
    for (const name of [
      'Fixture parts feed',
      'parts PREVIEW feed',
      'dummy catalogue',
      'Sample supplier list',
      'placeholder source',
      'test feed',
      'Testing feed',
      'a test of the importer',
    ]) {
      expect(publicSourceName(name)).toBeNull();
    }
  });
});
