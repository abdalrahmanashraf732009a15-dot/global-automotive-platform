import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDesign } from '../src/lib/3d/studio-design-state.ts';
import {
  ENV_PRESETS,
  LIGHTING_PRESETS,
  glassOpacityForTint,
  materialGroup,
  optionSwatchBackground,
  stageFromDesign,
  tyreColourForOption,
  unavailableCategories,
} from '../src/lib/3d/studio-stage.ts';
import { STUDIO_CATEGORIES } from '../src/lib/3d/studio-approved-catalog.ts';

test('default design opens on the night-city environment with gloss paint', () => {
  const stage = stageFromDesign(emptyDesign());
  assert.equal(stage.env, ENV_PRESETS[7]); // env-8 city night
  assert.equal(stage.env.city, true);
  assert.equal(stage.finish.id, 'gloss');
  assert.equal(stage.paintColor, '#266ae9');
});

test('every category option changes the stage parameters it claims to', () => {
  const base = stageFromDesign(emptyDesign());
  const vary = (catId: string) => {
    const cat = STUDIO_CATEGORIES.find((c) => c.id === catId);
    assert.ok(cat, catId);
    return cat.options.map((o) => {
      const design = emptyDesign();
      design.selections[catId] = o.id;
      return JSON.stringify(stageFromDesign(design));
    });
  };
  /* Paint/wheels/tyres/tint/lights/interior/environment/lighting and the
     Mazda trim categories must not contain a dead (duplicate) option. */
  for (const catId of [
    'paint',
    'wheels',
    'tyres',
    'tint',
    'lights',
    'interior',
    'environment',
    'lighting',
    'grille',
    'splitters',
    'bumpers',
    'exhaust',
  ]) {
    const seen = vary(catId);
    assert.equal(new Set(seen).size, seen.length, `${catId} has a dead option`);
  }
  assert.notEqual(JSON.stringify(base), vary('paint')[1]);
});

test('wheel options cycle the three real designs and four rim colours', () => {
  const designs = [1, 2, 3, 4].map((n) => {
    const design = emptyDesign();
    design.selections.wheels = `wheel-${n}`;
    const stage = stageFromDesign(design);
    return `${stage.wheelDesign}/${stage.rimColor}`;
  });
  assert.deepEqual(designs, [
    'original/#c8ccd2',
    'aero/#c8ccd2',
    'spoke/#c8ccd2',
    'original/#15171a',
  ]);
});

test('finish and custom colour reach the stage', () => {
  const design = emptyDesign();
  design.finish = 'matte';
  design.customColors.paint = '#112233';
  const stage = stageFromDesign(design);
  assert.equal(stage.finish.id, 'matte');
  assert.equal(stage.finish.clearcoat, 0);
  assert.equal(stage.paintColor, '#112233');
});

test('Mazda material groups map the generic GLB names to real parts', () => {
  assert.equal(materialGroup('mazda-3-hatchback', 'Material.023'), 'paint');
  assert.equal(materialGroup('mazda-3-hatchback', 'Material.040'), 'glass');
  assert.equal(materialGroup('mazda-3-hatchback', 'Material.028'), 'tyre');
  assert.equal(materialGroup('mazda-3-hatchback', 'Material.030'), 'rim');
  assert.equal(materialGroup('mazda-3-hatchback', 'Material.999'), null);
  assert.equal(materialGroup('coupe', 'Azura_Body'), 'paint');
  assert.equal(materialGroup('coupe', 'Azura_Glass_Red'), 'lights');
  assert.equal(materialGroup('suv', 'Optics_7'), 'lights');
});

test('categories without separate geometry are honestly unavailable', () => {
  for (const model of ['mazda-3-hatchback', 'coupe', 'suv'] as const) {
    const off = unavailableCategories(model);
    for (const catId of ['spoiler', 'mirrors', 'roof', 'seats']) {
      assert.ok(off.has(catId), `${model} ${catId}`);
    }
    for (const catId of ['paint', 'wheels', 'tyres', 'tint', 'lights', 'environment', 'lighting']) {
      assert.ok(!off.has(catId), `${model} ${catId}`);
    }
  }
  assert.ok(!unavailableCategories('mazda-3-hatchback').has('grille'));
  assert.ok(unavailableCategories('coupe').has('grille'));
  assert.ok(unavailableCategories('suv').has('interior'));
});

test('paint names promising a finish carry that finish; other shades carry none', () => {
  const paint = STUDIO_CATEGORIES.find((c) => c.id === 'paint');
  assert.ok(paint);
  const byId = new Map(paint.options.map((o) => [o.id, o.finish]));
  assert.equal(byId.get('paint-4'), 'metallic'); // Metallic Blue
  assert.equal(byId.get('paint-6'), 'pearl'); // Pearl White
  assert.equal(byId.get('paint-11'), 'gloss'); // Gloss Black
  assert.equal(byId.get('paint-12'), 'matte'); // Matte Black
  assert.equal(byId.get('paint-28'), 'matte'); // Matte Blue
  assert.equal(byId.get('paint-42'), 'pearl'); // Pearl Black
  assert.equal(byId.get('paint-1'), undefined); // VISION Blue: no finish promised
  assert.equal(byId.get('paint-13'), undefined); // Sport Red
});

test('option swatches show the colour the stage actually draws', () => {
  const cat = (id: string) => {
    const found = STUDIO_CATEGORIES.find((c) => c.id === id);
    assert.ok(found, id);
    return found;
  };
  /* Tyre catalogue seeds are bright (white/yellow/blue/red); the
     sidewall renders a near-black shade of the seed. */
  for (const opt of cat('tyres').options) {
    assert.equal(optionSwatchBackground('tyres', opt), tyreColourForOption(opt));
    assert.notEqual(optionSwatchBackground('tyres', opt), opt.color);
  }
  const design = emptyDesign();
  design.selections.tyres = 'tyre-4';
  assert.equal(stageFromDesign(design).tyreColor, tyreColourForOption(cat('tyres').options[3]));
  /* Lighting swatch is the preset sun colour, tint swatch carries the
     rendered opacity, environment swatch is the backdrop gradient. */
  assert.equal(
    optionSwatchBackground('lighting', cat('lighting').options[2]),
    LIGHTING_PRESETS[2].sunColor,
  );
  assert.equal(optionSwatchBackground('tint', cat('tint').options[0]), 'rgba(16, 22, 31, 0.25)');
  assert.match(
    optionSwatchBackground('environment', cat('environment').options[7]) ?? '',
    /linear-gradient/,
  );
  /* Tint names state actual glass opacity: first 25%, last 97%. */
  assert.equal(Math.round(glassOpacityForTint(cat('tint').options[0]) * 100), 25);
  assert.equal(Math.round(glassOpacityForTint(cat('tint').options[11]) * 100), 97);
});
