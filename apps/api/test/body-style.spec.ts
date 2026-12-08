import { BODY_STYLE_ALIASES, BODY_STYLE_SQL, canonicalBodyStyle } from '../src/vehicles/body-style';

/**
 * The catalogue stores the label a publisher printed, and the imported rows hold "SUV" 24 times
 * and "suv" once (plus "coupe", "hatchback", "roadster"). Grouping on the stored string offered
 * two SUV options with counts that were true only for their own spelling, while the filter
 * returned every SUV for either one. These tests pin the one rule both sides now read.
 */
describe('canonicalBodyStyle', () => {
  it('folds the spellings the catalogue actually holds into one value', () => {
    expect(canonicalBodyStyle('SUV')).toBe('SUV');
    expect(canonicalBodyStyle('suv')).toBe('SUV');
    expect(canonicalBodyStyle(' SuV ')).toBe('SUV');
    expect(canonicalBodyStyle('coupe')).toBe('Coupe');
    expect(canonicalBodyStyle('hatchback')).toBe('Hatchback');
    expect(canonicalBodyStyle('roadster')).toBe('Roadster');
    expect(canonicalBodyStyle('SEDAN')).toBe('Sedan');
  });

  it('reads the longer printed forms as the shape they name', () => {
    expect(canonicalBodyStyle('Sports Utility Vehicle')).toBe('SUV');
    expect(canonicalBodyStyle('station wagon')).toBe('Wagon');
    expect(canonicalBodyStyle('estate')).toBe('Wagon');
  });

  it('keeps a label it does not know, spelled the way the SQL spells it', () => {
    expect(canonicalBodyStyle('sports-utility')).toBe('Sports-Utility');
    expect(canonicalBodyStyle('  fast back ')).toBe('Fast Back');
  });

  it('a row that publishes no body style stays null and matches no filter', () => {
    expect(canonicalBodyStyle(null)).toBeNull();
    expect(canonicalBodyStyle(undefined)).toBeNull();
    expect(canonicalBodyStyle('')).toBeNull();
    expect(canonicalBodyStyle('   ')).toBeNull();
  });
});

describe('BODY_STYLE_SQL', () => {
  it('carries every alias the TypeScript side uses, so the two cannot drift', () => {
    for (const [alias, canonical] of Object.entries(BODY_STYLE_ALIASES)) {
      expect(BODY_STYLE_SQL).toContain(`WHEN '${alias}' THEN '${canonical}'`);
    }
    expect(BODY_STYLE_SQL).toContain("WHEN '' THEN NULL");
  });

  it('is built from the catalogue columns, and every alias is a plain lowercase key', () => {
    expect(BODY_STYLE_SQL).toContain('coalesce(t.body_style, vm.body_style');
    for (const alias of Object.keys(BODY_STYLE_ALIASES)) {
      expect(alias).toBe(alias.toLowerCase());
      expect(alias).toMatch(/^[\p{Ll} ]+$/u);
    }
  });
});
