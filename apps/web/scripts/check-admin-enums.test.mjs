/**
 * Admin enums must never reach a screen as raw codes.
 *
 * The admin users screen renders user roles (user, moderator, admin) and account
 * statuses (pending, active, suspended, deleted). Before this test existed the
 * component printed the codes themselves, so the Arabic screen showed "user",
 * "moderator" and "active" in English inside an Arabic table.
 *
 * The canonical lists live in src/lib/admin-enums.json, which the component and
 * this test both read, so adding a code without a label fails here instead of
 * shipping an English word onto the Arabic screen.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const enums = JSON.parse(readFileSync(join(root, 'src/lib/admin-enums.json'), 'utf8'));
const LOCALES = ['ar', 'en'];

function readMessages(locale) {
  return JSON.parse(readFileSync(join(root, 'messages', `${locale}.json`), 'utf8'));
}

// Returns the codes in `list` that have no usable label in messages.<section>.
export function unlabelled(messages, list, section) {
  const table = messages?.admin?.users?.[section] ?? {};
  return list.filter((code) => {
    const label = table[code];
    if (typeof label !== 'string') return true;
    if (label.trim() === '') return true;
    // a label that is the code itself is the defect, not a translation
    if (label === code) return true;
    return false;
  });
}

test('every admin role and status has a label in every locale', () => {
  for (const locale of LOCALES) {
    const messages = readMessages(locale);
    assert.deepEqual(
      unlabelled(messages, enums.roles, 'roles'),
      [],
      `${locale}: roles with no label`,
    );
    assert.deepEqual(
      unlabelled(messages, enums.statuses, 'statuses'),
      [],
      `${locale}: statuses with no label`,
    );
  }
});

test('the Arabic labels are Arabic, not the English code', () => {
  const messages = readMessages('ar');
  const arabic = /[\u0600-\u06FF]/;
  for (const code of enums.roles) {
    assert.match(messages.admin.users.roles[code], arabic, `ar role ${code}`);
  }
  for (const code of enums.statuses) {
    assert.match(messages.admin.users.statuses[code], arabic, `ar status ${code}`);
  }
});

test('the check itself fails when a label is missing or is just the code', () => {
  const synthetic = {
    admin: {
      users: { roles: { user: 'مستخدم', moderator: 'مشرف' }, statuses: { active: 'active' } },
    },
  };
  assert.deepEqual(unlabelled(synthetic, enums.roles, 'roles'), ['admin']);
  assert.deepEqual(unlabelled(synthetic, enums.statuses, 'statuses'), [
    'pending',
    'active',
    'suspended',
    'deleted',
  ]);
  assert.deepEqual(unlabelled({}, enums.roles, 'roles'), ['user', 'moderator', 'admin']);
});

test('UsersAdmin resolves every role and status through a label lookup', () => {
  const component = readFileSync(join(root, 'src/app/[locale]/admin/users/UsersAdmin.tsx'), 'utf8');
  assert.match(component, /import adminEnums from '@\/lib\/admin-enums\.json'/);
  // Every position counts, not just one. The screen resolves a role label in three
  // places (filter list, table row, detail panel) and a status label in two (table row,
  // detail panel). One position reverting to the raw code is a defect, so the counts are
  // fixed and any single reverted position fails here.
  const roleLookups = component.match(/t\(`roles\.\$\{/g) ?? [];
  const statusLookups = component.match(/t\(`statuses\.\$\{/g) ?? [];
  assert.equal(roleLookups.length, 3, 'role labels are resolved in exactly 3 positions');
  assert.equal(statusLookups.length, 2, 'status labels are resolved in exactly 2 positions');
  for (const code of [...enums.roles, ...enums.statuses]) {
    assert.ok(
      !new RegExp(`>\\s*${code}\\s*<`).test(component),
      `${code} is rendered as a raw code`,
    );
  }
});
