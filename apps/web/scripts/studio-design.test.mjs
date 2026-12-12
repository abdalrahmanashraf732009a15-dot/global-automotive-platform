// Unit tests for the studio's design model and its name rules (WP7).
// Run with: node --test --experimental-strip-types
//
// The two name cases below are the reason the rules are ordered the way they are, and
// they are real meshes from the shipped files, not invented ones:
//   - the coupe's texture atlas "Body_Azura_Textures_0" must not be repainted, while
//     "Body_Azura_Body_0" (material Azura_Body) must be;
//   - the SUV's body mesh is called "Wheel_E_Body_0", so a rule that read the mesh name
//     would skip the paint.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_CONFIG,
  PLANNED_FEATURE_COUNT,
  IMPLEMENTED_FEATURES,
  isAvailable,
  validateConfig,
} from '../src/lib/3d/config.ts';
import {
  PAINT_FINISH_PARAMS,
  INTERIOR_TRIM_COLORS,
  applyMaterialsToMesh,
  meshRole,
} from '../src/lib/3d/materials.ts';

const MODELS = [
  {
    id: 'coupe',
    labelKey: 'coupe',
    files: {
      0: '/models/coupe.high.glb',
      1: '/models/coupe.medium.glb',
      2: '/models/coupe.low.glb',
    },
    license: 'CC-BY-4.0',
    licenseUrl: 'http://creativecommons.org/licenses/by/4.0/',
    attribution: '',
    author: '',
    sourceUrl: '',
    approvalStatus: 'spike only, NOT approved for production use',
    capabilities: { interior: false, wheels: false, spoiler: true, bodyKit: true },
  },
];

function mesh(name, materialName) {
  /* A stand-in for a three.js mesh: the only parts materials.ts touches are the name,
     the colour setter and the PBR numbers, so a plain object is a faithful double. */
  const holder = {
    name: materialName,
    value: '',
    color: {
      set: (v) => {
        holder.value = v;
      },
    },
  };
  return { isMesh: true, name, material: holder };
}

test('the implemented features are the six that are proven on the models that exist', () => {
  assert.equal(IMPLEMENTED_FEATURES.length, 6);
  assert.deepEqual(
    [...IMPLEMENTED_FEATURES],
    ['exterior', 'wheels', 'paint', 'spoiler', 'bodyKit', 'save'],
  );
  /* The interior view is not counted: no shipped model has a cockpit. */
  assert.ok(!IMPLEMENTED_FEATURES.includes('interior'));
  assert.equal(IMPLEMENTED_FEATURES.length + PLANNED_FEATURE_COUNT, 20);
});

test('a valid design survives validation unchanged', () => {
  const result = validateConfig(DEFAULT_CONFIG, MODELS);
  assert.equal(result.ok, true);
  assert.deepEqual(result.config, DEFAULT_CONFIG);
});

test('an unknown model is replaced, not passed to the loader', () => {
  const result = validateConfig({ ...DEFAULT_CONFIG, modelId: 'not-a-model' }, MODELS);
  assert.equal(result.ok, false);
  assert.equal(result.config.modelId, 'coupe');
  assert.match(result.errors.join(' '), /unknown modelId/);
});

test('a colour that is not #rrggbb falls back to the default', () => {
  const result = validateConfig(
    { ...DEFAULT_CONFIG, paint: { color: 'red', finish: 'gloss' } },
    MODELS,
  );
  assert.equal(result.ok, false);
  assert.equal(result.config.paint.color, DEFAULT_CONFIG.paint.color);
});

test('an unknown finish, wheel, trim or part is replaced and reported', () => {
  const result = validateConfig(
    {
      ...DEFAULT_CONFIG,
      paint: { color: '#123456', finish: 'chrome' },
      wheels: 'mag',
      spoiler: 'gt3',
    },
    MODELS,
  );
  assert.equal(result.ok, false);
  assert.equal(result.config.paint.color, '#123456');
  assert.equal(result.config.paint.finish, 'gloss');
  assert.equal(result.config.wheels, 'original');
  assert.equal(result.config.spoiler, 'none');
  assert.equal(result.errors.length, 3);
});

test('a config that is not an object is refused and replaced', () => {
  for (const value of [null, 42, 'design', []]) {
    const result = validateConfig(value, MODELS);
    assert.equal(result.ok, false);
    assert.equal(result.config.modelId, 'coupe');
  }
});

test('the coupe can paint its body and can swap neither four wheels nor see a cockpit', () => {
  assert.equal(isAvailable('wheels', MODELS[0]), false);
  assert.equal(isAvailable('interior', MODELS[0]), false);
  assert.equal(isAvailable('save', MODELS[0]), true);
});

test('material name decides before mesh name: the coupe atlas stays unpainted', () => {
  assert.equal(meshRole('Body_Azura_Body_0', 'Azura_Body'), 'body');
  assert.equal(meshRole('Body_Azura_Textures_0', 'Azura_Textures'), 'unknown');
});

test('mesh name decides when the material name says nothing: the SUV body is painted', () => {
  assert.equal(meshRole('Wheel_E_Body_0', 'Body_7'), 'body');
  assert.equal(meshRole('Wheel_E_Wheel_0', 'Wheel_6'), 'wheel');
  assert.equal(meshRole('SUV Body_Glass_0', 'Glass_7'), 'glass');
  assert.equal(meshRole('SUV Body_Optics_0', 'Optics_7'), 'details');
});

test('the test vehicles keep their interior and wheels apart', () => {
  assert.equal(meshRole('interior', 'Trim'), 'interior');
  assert.equal(meshRole('wheel_anchor_fl', 'Tire'), 'wheel');
  assert.equal(meshRole('body', 'Body'), 'body');
  assert.equal(meshRole('details', 'Light'), 'details');
});

test('applying a paint writes the colour and the finish numbers', () => {
  const target = mesh('Body_Azura_Body_0', 'Azura_Body');
  const applied = applyMaterialsToMesh(target, {
    ...DEFAULT_CONFIG,
    paint: { color: '#B00020', finish: 'matte' },
  });
  assert.deepEqual(applied, { body: 1, interior: 0 });
  assert.equal(target.material.value, '#B00020');
  const material = target.material;
  assert.equal(material.metalness, PAINT_FINISH_PARAMS.matte.metalness);
  assert.equal(material.roughness, PAINT_FINISH_PARAMS.matte.roughness);
});

test('applying an interior trim writes the trim colour, not the paint colour', () => {
  const target = mesh('interior', 'Trim');
  const applied = applyMaterialsToMesh(target, { ...DEFAULT_CONFIG, interior: 'tan' });
  assert.deepEqual(applied, { body: 0, interior: 1 });
  assert.equal(target.material.value, INTERIOR_TRIM_COLORS.tan);
});

test('glass and wheels are left alone', () => {
  for (const [name, material] of [
    ['Glass_Azura_Glass_0', 'Azura_Glass'],
    ['WH_FL_Azura_Tire_0', 'Azura_Tire'],
    ['Shadow_Azura_Shadow_0', 'Azura_Shadow'],
  ]) {
    const target = mesh(name, material);
    assert.deepEqual(applyMaterialsToMesh(target, DEFAULT_CONFIG), { body: 0, interior: 0 });
    assert.equal(target.material.value, '');
  }
});
