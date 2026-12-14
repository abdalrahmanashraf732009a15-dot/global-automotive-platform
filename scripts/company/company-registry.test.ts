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

test('the registry holds exactly the 10 target brands', () => {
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

test('all ten were contacted on 2026-12-08, and only Mercedes-Benz answered', () => {
  for (const company of COMPANIES) {
    assert.equal(
      company.outreach_status,
      company.id === 'mercedes-benz' ? 'rejected' : 'contacted',
    );
    assert.equal(company.outreach_date, '2026-12-08', company.id);
    if (company.id === 'mercedes-benz') {
      assert.equal(company.response_date, '2026-12-09');
    } else {
      assert.equal(company.response_date, undefined, company.id);
    }
  }
});

test('the contact log agrees with the registry about who was written to and who answered', () => {
  const log = JSON.parse(sourceText('docs/reports/contact-log.json')) as {
    sent_at: string;
    total_sent: number;
    recipients: Record<string, string[]>;
    responses: { company: string; date: string; decision: string; role: string }[];
    pending: number;
    rejected: number;
    approved: number;
  };
  assert.equal(log.sent_at, '2026-12-08');
  assert.equal(log.total_sent, 37);

  // The log names companies the way a person writes them; the registry uses slugs.
  const loggedIds = new Set(
    Object.keys(log.recipients).map((name) =>
      name.startsWith('GM ') ? 'chevrolet' : name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    ),
  );
  for (const company of COMPANIES) {
    assert.ok(loggedIds.has(company.id), `${company.id} is not in the contact log`);
    assert.equal(company.outreach_date, log.sent_at, company.id);
  }

  assert.equal(log.responses.length, 1);
  const answer = log.responses[0];
  assert.match(answer.company, /^Mercedes-Benz/);
  const mercedes = companyById('mercedes-benz');
  assert.ok(mercedes);
  assert.equal(answer.date.slice(0, 10), mercedes.response_date);
  assert.equal(answer.decision, mercedes.outreach_status);
  assert.equal(answer.role, 'Contract Manager Licensing');
  assert.equal(log.pending, 9);
  assert.equal(log.rejected, 1);
  assert.equal(log.approved, 0);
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

test('the documents the rights record rests on are in the repository and say what they must', () => {
  // Content, not length: a file that exists and is empty, or one that lost the case it
  // documents, has to fail rather than pass on byte count.
  const status = sourceText('docs/architecture/company-rights-status.md');
  assert.match(status, /Mercedes/, 'the decided case is missing from company-rights-status.md');
  assert.match(status, /\ballowed\b/, 'the state the case turns on is missing');
  assert.match(status, /\brejected\b/, 'the refusals are missing');
  for (const state of RIGHTS_STATUSES) {
    assert.match(status, new RegExp(`\\b${state}\\b`), `the state ${state} is not named`);
  }

  // WP9 owns company-licensing.md and its four rights classes; WP10 must not replace it.
  const licensing = sourceText('docs/architecture/company-licensing.md');
  assert.match(licensing, /Mercedes-Benz/, 'company-licensing.md lost its Mercedes-Benz case');

  assert.ok(sourceText('docs/legal/nominative-use.md').includes('nominative'));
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
