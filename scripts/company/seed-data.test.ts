import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { COMPANIES } from './company-registry.js';

/**
 * The database seed is a second copy of the registry, and this is what stops it
 * drifting from the first.
 *
 * `packages/db/seed/companies.json` is what `pnpm db:seed` writes into `companies`
 * and `company_outreach` (migration 0015). It is generated from
 * `scripts/company/company-registry.ts` and `docs/reports/contact-log.json`, so
 * every value in it has a source in this repository - but a generated file is only
 * as good as the check that it was generated, and a hand edit to the JSON would
 * otherwise reach the admin console as a company fact nobody recorded. This test
 * fails on one: a company the registry does not have, a right that differs, a touch
 * whose address is not in the contact log, a reply that is not in it either.
 */

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

interface SeedCompany {
  id: string;
  name_en: string;
  name_ar: string;
  country: string;
  website: string;
  data_rights: string;
  image_rights: string;
  model_3d_rights: string;
  outreach_status: string;
  notes: string;
}

interface SeedTouch {
  company_id: string;
  direction: string;
  channel: string;
  occurred_on: string;
  contact: string;
  subject?: string;
  notes?: string;
}

const seed = JSON.parse(readFileSync(`${ROOT}packages/db/seed/companies.json`, 'utf8')) as {
  companies: SeedCompany[];
  touches: SeedTouch[];
};

const log = JSON.parse(readFileSync(`${ROOT}docs/reports/contact-log.json`, 'utf8')) as {
  sent_at: string;
  messages: { company_id: string | null; address: string }[];
  responses: { from: string; date: string; decision: string }[];
};

test('the seed holds exactly the registry companies, with the same values', () => {
  assert.equal(seed.companies.length, COMPANIES.length);
  assert.deepEqual(seed.companies.map((c) => c.id).sort(), COMPANIES.map((c) => c.id).sort());
  for (const company of COMPANIES) {
    const row = seed.companies.find((c) => c.id === company.id);
    assert.ok(row, `${company.id} is in the registry and not in the seed`);
    assert.deepEqual(row, {
      id: company.id,
      name_en: company.name_en,
      name_ar: company.name_ar,
      country: company.country,
      website: company.website,
      data_rights: company.data_rights,
      image_rights: company.image_rights,
      model_3d_rights: company.model_3d_rights,
      outreach_status: company.outreach_status,
      notes: company.notes,
    });
  }
});

test('every seeded touch is a message the contact log records', () => {
  const logged = log.messages.filter((m) => m.company_id !== null);
  const sent = seed.touches.filter((t) => t.direction === 'outbound');
  assert.equal(sent.length, logged.length);
  for (const message of logged) {
    const touch = sent.find(
      (t) => t.company_id === message.company_id && t.contact === message.address,
    );
    assert.ok(
      touch,
      `${message.company_id} <${message.address}> is in the log and not in the seed`,
    );
    assert.equal(touch.occurred_on, log.sent_at);
    assert.equal(touch.channel, 'email');
  }
  // The other way round: the seed does not carry a message the log does not have.
  for (const touch of sent) {
    assert.ok(
      logged.some((m) => m.company_id === touch.company_id && m.address === touch.contact),
      `${touch.company_id} <${touch.contact}> is in the seed and not in the log`,
    );
  }
});

test('the one reply is a touch too, and it is the only inbound one', () => {
  const inbound = seed.touches.filter((t) => t.direction === 'inbound');
  assert.equal(inbound.length, log.responses.length);
  for (const response of log.responses) {
    const touch = inbound.find((t) => t.contact === response.from);
    assert.ok(touch, `${response.from} answered and the seed does not record it`);
    assert.equal(touch.occurred_on, response.date.slice(0, 10));
  }
});

test('every company is connected to the outreach record, and no follow-up is invented', () => {
  for (const company of seed.companies) {
    assert.ok(
      seed.touches.some((t) => t.company_id === company.id),
      `${company.id} is seeded with no touch, so the record does not reach it`,
    );
  }
  const fields = new Set(Object.keys(seed.touches[0]));
  assert.ok(!fields.has('due_on'), 'a seeded follow-up is a date the project has not decided');
  assert.ok(!fields.has('reason'));
});

test('migration 0015 is the outreach migration the register reserves', () => {
  const register = readFileSync(`${ROOT}docs/migrations-numbering.md`, 'utf8');
  assert.match(register, /\| 0015\s+\| WP17\s+\| outreach\s+\|/);
  const sql = readFileSync(`${ROOT}packages/db/migrations/0015_outreach.sql`, 'utf8');
  assert.match(sql, /CREATE TABLE companies \(/);
  assert.match(sql, /CREATE TABLE company_outreach \(/);
  assert.match(sql, /DROP TABLE IF EXISTS company_outreach;/);
  assert.match(sql, /DROP TABLE IF EXISTS companies;/);
});
