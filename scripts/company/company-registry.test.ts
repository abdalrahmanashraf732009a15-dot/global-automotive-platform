import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  COMPANIES,
  RIGHTS_EVIDENCE,
  RIGHTS_FIELDS,
  RIGHTS_STATUSES,
  assertRegistryIsHonest,
  companyById,
  evidenceFor,
  evidenceOutOfStep,
  refusedRights,
  undecidedWithoutEvidence,
} from './company-registry.js';

test('the registry holds the ten companies, once each', () => {
  assert.equal(COMPANIES.length, 10);
  assert.equal(new Set(COMPANIES.map((company) => company.id)).size, 10);
  for (const company of COMPANIES) {
    assert.match(company.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, company.id);
    assert.ok(company.name_en.length > 0, company.id);
    assert.ok(company.name_ar.length > 0, company.id);
    assert.ok(company.country.length > 0, company.id);
    assert.ok(company.website.startsWith('https://'), company.id);
    assert.ok(company.notes.length > 0, company.id);
  }
});

test('every right is one of the four states', () => {
  for (const company of COMPANIES) {
    for (const field of RIGHTS_FIELDS) {
      assert.ok(RIGHTS_STATUSES.includes(company[field]), `${company.id}/${field}`);
    }
  }
});

test('no right is approved without an evidence line behind it', () => {
  assert.deepEqual(undecidedWithoutEvidence(), []);
  assertRegistryIsHonest();
});

test('every approved right in the registry has at least one line citing approved', () => {
  for (const company of COMPANIES) {
    for (const field of RIGHTS_FIELDS) {
      if (company[field] !== 'approved') continue;
      const lines = evidenceFor(company.id, field).filter((line) => line.status === 'approved');
      assert.ok(lines.length > 0, `${company.id}/${field} is approved with nothing to cite`);
    }
  }
});

test('no evidence line outlives the status it was written for', () => {
  assert.deepEqual(evidenceOutOfStep(), []);
});

test('every evidence line names a source and quotes it', () => {
  for (const line of RIGHTS_EVIDENCE) {
    assert.ok(line.source.trim().length > 0, `${line.company_id}/${line.field}`);
    assert.ok(line.quote.trim().length > 0, `${line.company_id}/${line.field}`);
    assert.notEqual(line.status, 'pending', `${line.company_id}/${line.field} cites nothing`);
  }
});

test('a pending right carries no evidence, so the table cannot claim a decision', () => {
  for (const company of COMPANIES) {
    for (const field of RIGHTS_FIELDS) {
      if (company[field] !== 'pending') continue;
      assert.equal(evidenceFor(company.id, field).length, 0, `${company.id}/${field}`);
    }
  }
});

test('Mercedes-Benz is the one decided company: data allowed, images and 3D rejected', () => {
  const mercedes = companyById('mercedes-benz');
  assert.ok(mercedes);
  assert.equal(mercedes.data_rights, 'allowed');
  // `allowed` is not a grant: descriptive data carries no licence to be granted, and
  // reading it as an approval is the mistake the two states exist to prevent.
  assert.notEqual(mercedes.data_rights, 'approved');
  assert.equal(mercedes.image_rights, 'rejected');
  assert.equal(mercedes.model_3d_rights, 'rejected');
  assert.equal(mercedes.approval_date, '2026-12-09');
});

test('the other nine are all pending on all three rights', () => {
  for (const company of COMPANIES) {
    if (company.id === 'mercedes-benz') continue;
    for (const field of RIGHTS_FIELDS) {
      assert.equal(company[field], 'pending', `${company.id}/${field}`);
    }
    assert.equal(company.approval_date, undefined, company.id);
  }
});

test('the refusals name the three assets Mercedes-Benz refused', () => {
  assert.deepEqual(refusedRights(), [
    { company_id: 'mercedes-benz', field: 'image_rights' },
    { company_id: 'mercedes-benz', field: 'model_3d_rights' },
  ]);
});

test('an invented approval is refused rather than trusted', () => {
  const invented = COMPANIES.map((company) =>
    company.id === 'bmw' ? { ...company, image_rights: 'approved' as const } : company,
  );
  assert.deepEqual(undecidedWithoutEvidence(invented), ['bmw/image_rights=approved']);
  assert.throws(() => assertRegistryIsHonest(invented), /bmw\/image_rights=approved/);
});

test('evidence left behind by a changed status is refused', () => {
  const changed = COMPANIES.map((company) =>
    company.id === 'mercedes-benz' ? { ...company, image_rights: 'pending' as const } : company,
  );
  const outOfStep = evidenceOutOfStep(changed);
  assert.equal(outOfStep.length, 2);
  assert.match(
    outOfStep[0],
    /mercedes-benz\/image_rights: evidence says rejected, row says pending/,
  );
});

test('an unknown id resolves to nothing rather than to a neighbour', () => {
  assert.equal(companyById('mercedes'), undefined);
  assert.equal(companyById(''), undefined);
});

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The file an evidence line points at, read from the repository. */
function sourceText(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8');
}

test('every evidence quote is in the file it is attributed to, character for character', () => {
  for (const line of RIGHTS_EVIDENCE) {
    const where = `${line.company_id}/${line.field}`;
    let text: string;
    try {
      text = sourceText(line.source);
    } catch {
      assert.fail(`${where}: source is not a file in this repository: ${line.source}`);
    }
    assert.ok(
      text.includes(line.quote),
      `${where}: the quote is not in ${line.source} — ${JSON.stringify(line.quote)}`,
    );
  }
});

test('the two documents the rights record rests on are in the repository', () => {
  for (const path of ['docs/architecture/company-licensing.md', 'docs/legal/nominative-use.md']) {
    assert.ok(sourceText(path).length > 0, path);
  }
});

test('a quote that drifted from its source is refused', () => {
  const drifted = RIGHTS_EVIDENCE.map((line) =>
    line.field === 'data_rights' ? { ...line, quote: `${line.quote} (approved)` } : line,
  );
  const line = drifted.find((candidate) => candidate.field === 'data_rights');
  assert.ok(line);
  const text = sourceText(line.source);
  assert.equal(text.includes(line.quote), false);
});
