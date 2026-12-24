import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TEMPLATE_IDS, renderEmail } from './email-templates.js';
import type { TemplateVars } from './email-templates.js';

const SENDER = { name: 'Abdelrahman Ashraf', email: 'press@example.test' };

const VARS: TemplateVars = {
  company: { name_en: 'BMW', country: 'Germany' },
  sender: SENDER,
  locale: 'en',
  sent_on: '2026-12-08',
  demo: { date: '2026-12-17', time: '10:00', timezone: 'Africa/Cairo' },
};

test('all three templates render in both languages, with no placeholder left', () => {
  for (const template of TEMPLATE_IDS) {
    for (const locale of ['en', 'ar'] as const) {
      const email = renderEmail(template, { ...VARS, locale });
      assert.equal(email.template, template);
      assert.equal(email.locale, locale);
      assert.ok(email.subject.length > 10, `${template}/${locale} has no subject`);
      assert.ok(email.body.length > 200, `${template}/${locale} body is too short`);
      assert.ok(
        !/\{\{|\}\}/.test(email.body + email.subject),
        `${template}/${locale} left a placeholder`,
      );
      assert.ok(email.body.includes(SENDER.email), `${template}/${locale} has no reply address`);
      assert.ok(email.body.includes('BMW'), `${template}/${locale} does not name the company`);
    }
  }
});

test('the intro asks for the three rights and claims none of them', () => {
  const email = renderEmail('intro', VARS);
  assert.match(email.subject, /Permission request/);
  assert.match(email.body, /images/);
  assert.match(email.body, /3D models/);
  assert.match(email.body, /technical data/);
  // The sentence that stops a reader from taking the ask for a permission.
  assert.match(email.body, /will not be until we hold your written permission/);
  assert.doesNotMatch(email.body, /thank you for (your )?(permission|approval)/i);
});

test('the follow-up names the day the first request went, and needs it', () => {
  const email = renderEmail('followup', VARS);
  assert.match(email.subject, /2026-12-08/);
  assert.match(email.body, /2026-12-08/);
  assert.throws(
    () => renderEmail('followup', { ...VARS, sent_on: undefined }),
    /first request went/,
  );
  assert.throws(
    () => renderEmail('followup', { ...VARS, sent_on: '8 December' }),
    /first request went/,
  );
});

test('the demo email carries the slot it proposes, and needs one', () => {
  const email = renderEmail('demo', VARS);
  assert.match(email.body, /2026-12-17 10:00 \(Africa\/Cairo\)/);
  assert.throws(
    () => renderEmail('demo', { ...VARS, demo: undefined }),
    /slot the scheduler proposed/,
  );
  assert.throws(
    () =>
      renderEmail('demo', {
        ...VARS,
        demo: { date: '17-12-2026', time: '10:00', timezone: 'Africa/Cairo' },
      }),
    /slot the scheduler proposed/,
  );
});

test('the Arabic body keeps the company name in English', () => {
  const email = renderEmail('intro', { ...VARS, locale: 'ar' });
  assert.ok(email.body.includes('BMW'));
  assert.match(email.subject, /BMW/);
});

test('every email ends with the way out, so a company can say stop', () => {
  for (const template of TEMPLATE_IDS) {
    const en = renderEmail(template, VARS);
    const ar = renderEmail(template, { ...VARS, locale: 'ar' });
    assert.match(en.body, /reply with "stop"/);
    assert.match(ar.body, /"توقف"/);
  }
});

test('a sender is required: no address is built into this file', () => {
  assert.throws(
    () => renderEmail('intro', { ...VARS, sender: undefined as unknown as TemplateVars['sender'] }),
    /needs a sender/,
  );
  assert.throws(
    () => renderEmail('intro', { ...VARS, sender: { name: ' ', email: SENDER.email } }),
    /no name/,
  );
  assert.throws(
    () => renderEmail('intro', { ...VARS, sender: { name: 'A', email: 'not-an-address' } }),
    /not an email/,
  );
});

test('a template with no company, or an unknown one, is refused', () => {
  assert.throws(
    () => renderEmail('intro', { ...VARS, company: { name_en: '  ', country: 'Germany' } }),
    /company it is addressed to/,
  );
  assert.throws(() => renderEmail('invoice' as never, VARS), /unknown template/);
});
