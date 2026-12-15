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

test('every right is one of the five states', () => {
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
    assert.notEqual(line.status, 'pending', `${line.company_id}/${line.field} cites nothing`);
    assert.ok((line.source ?? '').trim().length > 0, `${line.company_id}/${line.field}`);
    assert.ok((line.quote ?? '').trim().length > 0, `${line.company_id}/${line.field}`);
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

type LogMessage = {
  time: string;
  company: string;
  address: string;
  company_id: string | null;
  cc?: string[];
};
type LogReply = {
  from: string;
  name: string;
  role: string;
  company: string;
  date: string;
  date_cairo: string;
  decision: string;
  subject: string;
  gmail_id: string;
  signature: string;
  body: string;
  body_full: string;
};
type RecipientGroup = { count: number; emails: string[] };
type ContactLog = {
  sent_at: string;
  total_sent: number;
  target_list: { count: number; messages: number; recipients: Record<string, RecipientGroup> };
  outside_target_list: { count: number; messages: number; companies: string[] };
  messages: LogMessage[];
  responses: LogReply[];
  pending: number;
  rejected: number;
  approved: number;
};

function readLog(): ContactLog {
  return JSON.parse(sourceText('docs/reports/contact-log.json')) as ContactLog;
}

test('the contact log holds all 37 messages, with the split the order states', () => {
  const log = readLog();
  assert.equal(log.sent_at, '2026-12-08');
  assert.equal(log.total_sent, 37);

  assert.equal(log.target_list.count, 10);
  assert.equal(log.target_list.messages, 11);
  assert.equal(log.outside_target_list.count, 26);
  assert.equal(log.outside_target_list.messages, 26);
  assert.equal(log.outside_target_list.companies.length, 26);
  assert.equal(log.target_list.messages + log.outside_target_list.messages, log.total_sent);

  // The eleven target messages, grouped under the ten companies: a count and the
  // address of each message, with the copy in the same list.
  const grouped = log.target_list.recipients;
  assert.equal(Object.keys(grouped).length, 10);
  assert.deepEqual(grouped['BMW'], {
    count: 1,
    emails: ['3d-administration@bmw.de', 'mediapool@bmw.de'],
  });
  assert.deepEqual(grouped['Mercedes-Benz'], {
    count: 1,
    emails: ['customersolutions@mercedes-benz.com'],
  });
  assert.deepEqual(grouped['Toyota'], {
    count: 2,
    emails: ['brand@toyota.com', 'customer.care@toyotaegypt.com.eg'],
  });
  assert.equal(
    Object.values(grouped).reduce((sum, entry) => sum + entry.count, 0),
    log.target_list.messages,
  );

  // The grouped view and the 37-row record are the same eleven messages.
  const targetRows = log.messages.filter((row) => row.company_id !== null);
  assert.equal(targetRows.length, 11);
  assert.deepEqual(
    Object.values(grouped)
      .flatMap((entry) => entry.emails)
      .sort(),
    targetRows.flatMap((row) => [row.address, ...(row.cc ?? [])]).sort(),
  );
  for (const row of targetRows) {
    assert.match(row.time, /^\d{2}:\d{2}:\d{2}$/, row.company);
    assert.ok(row.address.includes('@'), `${row.company}: ${row.address}`);
  }
  // Every company in the registry is in the grouped view, spelled the same way in
  // both views: Mercedes-Benz, never a bare Mercedes; Chevrolet/Cadillac, never "and".
  assert.equal(new Set(targetRows.map((row) => row.company_id)).size, 10);
  for (const name of Object.keys(grouped)) {
    assert.notEqual(name, 'Mercedes', 'the marque is Mercedes-Benz');
    assert.equal(name.includes(' and '), false, `${name}: a company name spelled with "and"`);
  }
  for (const row of targetRows) {
    assert.notEqual(row.company, 'Mercedes', `${row.company}: the marque is Mercedes-Benz`);
    assert.equal(row.company.includes(' and '), false, `${row.company}: spelled with "and"`);
  }

  // The 37-row record is kept alongside the summary.
  assert.equal(log.messages.length, 37);
});

test('the contact log holds the one reply, and it is a refusal', () => {
  const log = readLog();
  assert.equal(log.responses.length, 1);
  const answer = log.responses[0];
  assert.equal(answer.from, 'niklas.fischer@mercedes-benz.com');
  assert.equal(answer.name, 'Niklas Fischer');
  assert.equal(answer.role, 'Contract Manager Licensing');
  assert.equal(answer.company, 'Mercedes-Benz Customer Solutions GmbH');
  assert.equal(answer.date, '2026-12-09T06:26:25Z');
  assert.equal(answer.date_cairo, '2026-12-09T08:26:25+02:00');
  assert.equal(answer.gmail_id, '1a2597b67d01ff38');
  assert.equal(answer.signature, 'Mit freundlichen Grüßen');
  assert.ok(answer.signature.includes('ü'), 'the signature lost its umlaut');
  assert.match(
    answer.subject,
    /^AW: Permission request: Mercedes-Benz 3D models, images and trademarks/,
  );
  assert.equal(answer.decision, 'rejected');
  assert.notEqual(answer.decision, 'approved');
  assert.equal(log.pending, 9);
  assert.equal(log.rejected, 1);
  assert.equal(log.approved, 0);
});

test('the reply is quoted in the evidence file in full, word for word', () => {
  const log = readLog();
  const body = log.responses[0].body_full;
  const evidence = sourceText('docs/reports/RIGHTS_EVIDENCE.md');

  // The whole body, as the blockquote the evidence file carries.
  const block = body
    .split('\n\n')
    .map((paragraph) =>
      paragraph
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n'),
    )
    .join('\n>\n');
  assert.ok(evidence.includes(block), 'the reply is not quoted in full in RIGHTS_EVIDENCE.md');

  // The parts a record must not quietly drop.
  assert.ok(body.includes('keep your inquiry on file'));
  assert.ok(evidence.includes('keep your inquiry on file'));
  assert.ok(evidence.includes('Dear Mr. Ashraf,'));
  assert.ok(evidence.includes('Mit freundlichen Grüßen/Kind regards,'));
  assert.ok(evidence.includes('Vertragsmanagement Lizenzen/ Contract Manager licensing'));
  // And it must say, in words, what that courtesy is not.
  assert.match(evidence, /\*\*The reply is a refusal\.\*\*/);
  assert.match(evidence, /not a\s+permission and not a promise/);

  assert.ok(evidence.includes('niklas.fischer@mercedes-benz.com'));
  assert.ok(evidence.includes('2026-12-09 06:26:25 UTC'));
  assert.ok(evidence.includes('Niklas Fischer'));
  assert.ok(evidence.includes('Contract Manager Licensing'));
});

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The file an evidence line points at, read from the repository. */
function sourceText(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8');
}

test('every evidence quote is in the file it is attributed to, character for character', () => {
  for (const line of RIGHTS_EVIDENCE) {
    const where = `${line.company_id}/${line.field}`;
    assert.ok(line.source, `${where}: no source`);
    assert.ok(line.quote, `${where}: no quote`);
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

test('no evidence line waits for a record: every line carries its source and its quote', () => {
  for (const line of RIGHTS_EVIDENCE) {
    const where = `${line.company_id}/${line.field}`;
    assert.equal('awaiting_source' in line, false, `${where} is still marked as waiting`);
    assert.equal('missing' in line, false, `${where} still names something it is missing`);
    assert.ok(line.source, `${where}: no source`);
    assert.ok(line.quote, `${where}: no quote`);
  }
});

test('no record cites the wrong source: no order 015, no waiting marker left in the data', () => {
  const files = [
    'scripts/company/company-registry.ts',
    'docs/reports/RIGHTS_EVIDENCE.md',
    'docs/reports/contact-log.json',
    'docs/architecture/company-rights-status.md',
  ];
  for (const path of files) {
    const text = sourceText(path);
    assert.equal(text.includes('per order 015'), false, `${path} still cites order 015`);
    assert.equal(text.includes('Order 015'), false, `${path} still cites order 015`);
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
  assert.ok(line?.source && line.quote);
  const text = sourceText(line.source);
  assert.equal(text.includes(line.quote), false);
});

const REFUSAL =
  'Unfortunately, your proposed project does not currently align with our licensing strategy and brand positioning. Therefore, we are unable to support your request at this time.';

test('the refusals rest on the refusal sentence itself, not on the signature', () => {
  const log = readLog();
  const evidence = sourceText('docs/reports/RIGHTS_EVIDENCE.md');

  assert.equal(log.responses[0].body, REFUSAL, 'the abridged body is not the refusal sentence');
  assert.ok(log.responses[0].body_full.includes(REFUSAL), 'the full body lost the refusal');
  assert.ok(evidence.includes(REFUSAL), 'RIGHTS_EVIDENCE.md does not quote the refusal');

  for (const field of ['image_rights', 'model_3d_rights'] as const) {
    const lines = RIGHTS_EVIDENCE.filter(
      (line) =>
        line.company_id === 'mercedes-benz' &&
        line.field === field &&
        line.source === 'docs/reports/contact-log.json',
    );
    assert.equal(lines.length, 1, `${field}: the reply is not cited exactly once`);
    assert.equal(lines[0].quote, REFUSAL, `${field} quotes something other than the refusal`);
    assert.equal(lines[0].quote.includes('Grüßen'), false, `${field} quotes the signature`);
  }
});

test('a flipped record fails: an approval, or a right the email never granted', () => {
  const log = readLog();
  const evidence = sourceText('docs/reports/RIGHTS_EVIDENCE.md');

  const honest = (candidate: ContactLog, text: string) => {
    if (candidate.responses[0]?.decision !== 'rejected')
      throw new Error('the reply is not a refusal');
    if (!text.includes(REFUSAL)) throw new Error('the refusal sentence is not quoted');
    for (const claim of ['images allowed', 'images approved', '3D approved', 'data rejected']) {
      if (text.includes(claim)) throw new Error(`the record claims ${claim}`);
    }
  };

  // The record as committed passes.
  honest(log, evidence);

  const approved = structuredClone(log);
  approved.responses[0].decision = 'approved';
  assert.throws(() => honest(approved, evidence), /not a refusal/);

  for (const claim of [
    'Mercedes images allowed',
    'Mercedes 3D approved',
    'Mercedes data rejected',
  ]) {
    assert.throws(() => honest(log, `${evidence}\n${claim}\n`), /the record claims/);
  }
});
