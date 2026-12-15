import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildProbePdfPages } from './parser.js';
import {
  TARGET_COLUMNS,
  extractFromPdf,
  loadTemplate,
  loadTemplateFile,
  parseYamlSubset,
  type PdfTemplate,
} from './extractor.js';

const SOURCE = 'bmw-press-spec-sheet';

function templatePath(name: string): string {
  return fileURLToPath(new URL(`./templates/${name}.yaml`, import.meta.url));
}

function bmw(): PdfTemplate {
  return loadTemplateFile(templatePath('bmw'));
}

test('the three shipped templates load, and every target is a real column', () => {
  for (const name of ['bmw', 'mercedes', 'toyota']) {
    const template = loadTemplateFile(templatePath(name));
    assert.equal(template.id, name, name);
    assert.ok(template.fields.length >= 10, `${name} has ${template.fields.length} fields`);
    assert.deepEqual(
      template.fields.map((field) => field.key).sort(),
      [...new Set(template.fields.map((field) => field.key))].sort(),
      `${name} repeats a key`,
    );
    for (const field of template.fields) {
      assert.ok(
        TARGET_COLUMNS[field.target.table]?.includes(field.target.column),
        `${name}.${field.key} targets ${field.target.table}.${field.target.column}`,
      );
      assert.ok(field.labels.length > 0, `${name}.${field.key} has no labels`);
      assert.ok(field.range !== null, `${name}.${field.key} has no plausible range`);
    }
  }
});

test('a figure is read from the line that prints it, with page and source', () => {
  const extraction = extractFromPdf(
    buildProbePdfPages([
      'BMW M4 Competition\nEngine capacity 2,993 cm3\nMax output 375 kW\nMax output 510 PS',
      'Length 4,794 mm\nWheelbase 2,857 mm\nUnladen weight 1,800 kg\nBoot capacity 440 l',
    ]),
    bmw(),
    { sourceId: SOURCE },
  );

  const byKey = new Map(extraction.specs.map((spec) => [spec.key, spec]));
  assert.equal(byKey.get('displacement_cc')?.value, 2993);
  assert.equal(byKey.get('displacement_cc')?.page, 1);
  assert.equal(byKey.get('displacement_cc')?.confidence, 1);
  assert.equal(byKey.get('displacement_cc')?.evidence, 'Engine capacity 2,993 cm3');
  assert.equal(byKey.get('power_kw')?.value, 375);
  assert.equal(byKey.get('power_hp')?.value, 510);
  assert.equal(byKey.get('length_mm')?.value, 4794);
  assert.equal(byKey.get('length_mm')?.page, 2);
  assert.equal(byKey.get('wheelbase_mm')?.value, 2857);
  assert.equal(byKey.get('curb_weight_kg')?.value, 1800);
  assert.equal(byKey.get('cargo_volume_l')?.value, 440);

  for (const spec of extraction.specs) {
    assert.equal(spec.source_id, SOURCE, spec.key);
    if (spec.value !== null) {
      assert.ok(spec.page !== null, `${spec.key} has a value but no page`);
      assert.ok(spec.confidence > 0, `${spec.key} has a value but no confidence`);
      assert.ok(spec.evidence !== null, `${spec.key} has a value but no evidence`);
    }
  }
  assert.equal(extraction.counts.fields, extraction.specs.length);
  assert.equal(extraction.counts.found + extraction.counts.missing, extraction.counts.fields);
});

test('a field the document does not print stays null: no default, no inference', () => {
  const extraction = extractFromPdf(
    buildProbePdfPages(['BMW M4 Competition', 'Engine capacity 2,993 cm3']),
    bmw(),
    { sourceId: SOURCE },
  );
  const width = extraction.specs.find((spec) => spec.key === 'width_mm');
  assert.equal(width?.value, null);
  assert.equal(width?.page, null);
  assert.equal(width?.confidence, 0);
  assert.equal(width?.evidence, null);
  assert.equal(width?.source_id, SOURCE);
  assert.deepEqual(width?.rejected, []);
});

test('a figure outside the plausible range is refused, and the field stays null', () => {
  const extraction = extractFromPdf(
    buildProbePdfPages(['Width 18,887 mm\nWidth 1,887 mm']),
    bmw(),
    { sourceId: SOURCE },
  );
  const width = extraction.specs.find((spec) => spec.key === 'width_mm');
  // The first line is out of range and is recorded; the second line is a usable figure.
  assert.equal(width?.value, 1887);
  assert.equal(width?.page, 1);
  assert.deepEqual(
    width?.rejected.map((rejection) => rejection.reason),
    ['out_of_range'],
  );

  const only = extractFromPdf(buildProbePdfPages(['Width 18,887 mm']), bmw(), { sourceId: SOURCE });
  const refused = only.specs.find((spec) => spec.key === 'width_mm');
  assert.equal(refused?.value, null);
  assert.equal(refused?.page, null);
  assert.equal(only.counts.rejected, 1);
});

test('a figure printed differently on two pages is kept apart, never averaged', () => {
  const extraction = extractFromPdf(
    buildProbePdfPages(['Length 4,794 mm', 'Length 4,800 mm']),
    bmw(),
    { sourceId: SOURCE },
  );
  const length = extraction.specs.find((spec) => spec.key === 'length_mm');
  assert.equal(length?.value, 4794);
  assert.equal(length?.page, 1);
  assert.deepEqual(length?.conflicts, [{ page: 2, value: 4800, confidence: 1 }]);
  assert.equal(extraction.counts.conflicts, 1);
});

test('a label alone on its line takes the figure under it, at lower confidence', () => {
  const extraction = extractFromPdf(buildProbePdfPages(['Wheelbase\n2,857 mm']), bmw(), {
    sourceId: SOURCE,
  });
  const wheelbase = extraction.specs.find((spec) => spec.key === 'wheelbase_mm');
  assert.equal(wheelbase?.value, 2857);
  assert.equal(wheelbase?.confidence, 0.6);
  assert.equal(wheelbase?.evidence, 'Wheelbase / 2,857 mm');
});

test('a figure whose unit the field requires but the line omits is refused', () => {
  const extraction = extractFromPdf(buildProbePdfPages(['Max torque 650']), bmw(), {
    sourceId: SOURCE,
  });
  const torque = extraction.specs.find((spec) => spec.key === 'torque_nm');
  assert.equal(torque?.value, null);
  assert.deepEqual(
    torque?.rejected.map((rejection) => rejection.reason),
    ['unit_missing'],
  );
});

test('a figure beside its label with no unit printed keeps the template unit at 0.9', () => {
  const extraction = extractFromPdf(buildProbePdfPages(['Acceleration 0-100 km/h 3.5']), bmw(), {
    sourceId: SOURCE,
  });
  const sprint = extraction.specs.find((spec) => spec.key === 'acceleration_0_100_s');
  assert.equal(sprint?.value, 3.5);
  assert.equal(sprint?.confidence, 0.9);
  assert.equal(sprint?.unit, 's');
});

test('both thousands conventions are read, and an integer field refuses a decimal', () => {
  const grouped = extractFromPdf(buildProbePdfPages(['Engine capacity 1.999 cm3']), bmw(), {
    sourceId: SOURCE,
  });
  assert.equal(grouped.specs.find((spec) => spec.key === 'displacement_cc')?.value, 1999);

  const decimal = extractFromPdf(buildProbePdfPages(['Engine capacity 1,9 cm3']), bmw(), {
    sourceId: SOURCE,
  });
  const refused = decimal.specs.find((spec) => spec.key === 'displacement_cc');
  assert.equal(refused?.value, null);
  assert.deepEqual(
    refused?.rejected.map((rejection) => rejection.reason),
    ['unparsable'],
  );
});

test('an encrypted document extracts nothing and says why', () => {
  const encrypted = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Encrypt 2 0 R >>\nendobj\n', 'latin1'),
  ]);
  const extraction = extractFromPdf(encrypted, bmw(), { sourceId: SOURCE });
  assert.equal(extraction.document.encrypted, true);
  assert.equal(extraction.counts.found, 0);
  assert.equal(extraction.counts.missing, extraction.counts.fields);
  assert.match(extraction.document.note, /encrypted/);
});

test('a source_id is required: a figure nobody can trace is not produced', () => {
  assert.throws(
    () => extractFromPdf(buildProbePdfPages(['Length 4,794 mm']), bmw(), { sourceId: '  ' }),
    /source_id is required/,
  );
});

test('a template that names a column the schema does not have is refused', () => {
  const text = [
    'id: test',
    'brand: Test',
    'fields:',
    '  - key: length_mm',
    '    target: dimensions.length_inches',
    '    type: integer',
    '    unit: mm',
    '    labels:',
    '      - Length',
    '    min: 1',
    '    max: 2',
  ].join('\n');
  assert.throws(() => loadTemplate(text, 'test.yaml'), /has no column "length_inches"/);
});

test('a template that repeats a key, or has a field with no labels, is refused', () => {
  const repeated = [
    'id: test',
    'brand: Test',
    'fields:',
    '  - key: length_mm',
    '    target: dimensions.length_mm',
    '    type: integer',
    '    unit: mm',
    '    labels:',
    '      - Length',
    '  - key: length_mm',
    '    target: dimensions.width_mm',
    '    type: integer',
    '    unit: mm',
    '    labels:',
    '      - Width',
  ].join('\n');
  assert.throws(() => loadTemplate(repeated, 'test.yaml'), /used twice/);

  const unlabelled = [
    'id: test',
    'brand: Test',
    'fields:',
    '  - key: length_mm',
    '    target: dimensions.length_mm',
    '    type: integer',
    '    unit: mm',
    '    labels: []',
  ].join('\n');
  assert.throws(() => loadTemplate(unlabelled, 'test.yaml'), /no labels/);
});

test('the YAML subset reads inline lists, comments and quoted scalars, and refuses a tab', () => {
  const parsed = parseYamlSubset(
    ['# a comment', 'id: test', 'languages: [en, de]', 'notes: "a, b"', 'count: 3'].join('\n'),
    'test.yaml',
  );
  assert.deepEqual(parsed, { id: 'test', languages: ['en', 'de'], notes: 'a, b', count: 3 });
  assert.throws(() => parseYamlSubset('id:\ttest', 'test.yaml'), /tab is not indentation/);
});
