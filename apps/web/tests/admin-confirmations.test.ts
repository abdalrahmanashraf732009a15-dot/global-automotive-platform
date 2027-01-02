/**
 * Sensitive admin actions confirm before they execute (batch6), and the
 * account rail anchors are unique and live.
 *
 * Roles, session revocation and penalty issue (above all a permanent ban)
 * arm a snapshot on the first click and execute only from the confirmation
 * step; the server-form writes (review, bulk approve, manufacturer,
 * image display, 3D publish/archive) sit behind a no-JS disclosure plus a
 * required confirmation tick that actions.ts re-checks fail-closed. The
 * account page had a duplicate #account-profile id and plain-text
 * preferences/privacy rail items although those sections exist.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/admin-confirmations.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sameRoleSet } from '../src/lib/admin-users.ts';
import { buildCreatePenaltyPayload, penaltyEffectiveDays } from '../src/lib/penalties.ts';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const USER = '123e4567-e89b-12d3-a456-426614174000';

test('sameRoleSet is order-blind and duplicate/unknown-safe', () => {
  assert.equal(sameRoleSet(['user', 'admin'], ['admin', 'user']), true);
  assert.equal(sameRoleSet(['user'], ['user', 'admin']), false, 'granting admin differs');
  assert.equal(sameRoleSet(['user', 'admin'], ['user']), false, 'revoking admin differs');
  assert.equal(sameRoleSet(['user', 'user'], ['user', 'admin']), false);
  assert.equal(sameRoleSet([], []), true);
  assert.equal(sameRoleSet([], ['user']), false);
});

test('penaltyEffectiveDays shows the real duration before confirming', () => {
  const ban = buildCreatePenaltyPayload({
    userId: USER,
    level: 'ban',
    reason: 'repeat abuse',
    durationDays: '',
  });
  assert.ok(ban.ok);
  assert.equal(penaltyEffectiveDays(ban.payload), null, 'empty-duration ban is permanent');
  const timed = buildCreatePenaltyPayload({
    userId: USER,
    level: 'ban',
    reason: 'repeat abuse',
    durationDays: '90',
  });
  assert.ok(timed.ok);
  assert.equal(penaltyEffectiveDays(timed.payload), 90);
  const warn = buildCreatePenaltyPayload({
    userId: USER,
    level: 'warn',
    reason: 'spam',
    durationDays: '',
  });
  assert.ok(warn.ok);
  assert.equal(penaltyEffectiveDays(warn.payload), 30, 'level default, not blank');
});

test('every server-form sensitive action refuses an unconfirmed post', () => {
  const actions = read('../src/app/[locale]/admin/actions.ts');
  assert.match(actions, /text\(form, 'confirmed'\) === '1'/);
  for (const fn of [
    'reviewAction',
    'bulkApproveAction',
    'companyStatusAction',
    'imageDisplayAction',
    'modelStatusAction',
  ]) {
    const start = actions.indexOf(`export async function ${fn}`);
    assert.ok(start >= 0, fn);
    const next = actions.indexOf('\nexport async function', start + 1);
    const body = actions.slice(start, next === -1 ? undefined : next);
    const gate = body.indexOf('if (!confirmed(form))');
    assert.ok(gate >= 0, `${fn} checks the confirmation tick`);
    const write = Math.min(
      ...['await call(', 'await apiWithAuth(']
        .map((needle) => body.indexOf(needle))
        .filter((i) => i >= 0),
    );
    assert.ok(gate < write, `${fn} refuses before any API write`);
  }
});

test('the console forms gate every sensitive submit behind disclosure + tick', () => {
  const sections = read('../src/app/[locale]/admin/sections.tsx');
  assert.match(sections, /<details>/, 'no-JS disclosure, console stays script-free');
  assert.match(sections, /name="confirmed" value="1" required/);
  // review (approve+reject share one mapped gate), bulk, manufacturers, images, 3D
  assert.equal(sections.match(/<ConfirmGate/g)?.length, 5);
  assert.equal(sections.match(/<ConfirmTick/g)?.length, 5);
  /* Batch7: every gate names its exact action, target and consequence —
     per-direction title/body/tick keys with the row interpolated, never
     the generic common.confirm tick or a shared confirmTitle/Body. */
  for (const key of [
    'review.${action}ConfirmTitle',
    'review.${action}ConfirmBody',
    'review.${action}ConfirmTick',
    'bulk.confirmTitle',
    'bulk.confirmBody',
    'bulk.confirmTick',
    "manufacturers.${row.is_active ? 'deactivate' : 'activate'}ConfirmTitle",
    "manufacturers.${row.is_active ? 'deactivate' : 'activate'}ConfirmBody",
    "manufacturers.${row.is_active ? 'deactivate' : 'activate'}ConfirmTick",
    "images.${shown ? 'hide' : 'show'}ConfirmTitle",
    "images.${shown ? 'hide' : 'show'}ConfirmBody",
    "images.${shown ? 'hide' : 'show'}ConfirmTick",
    "models3d.${published ? 'archive' : 'publish'}ConfirmTitle",
    "models3d.${published ? 'archive' : 'publish'}ConfirmBody",
    "models3d.${published ? 'archive' : 'publish'}ConfirmTick",
  ]) {
    assert.ok(sections.includes(key), `confirmation copy used: ${key}`);
  }
  assert.doesNotMatch(sections, /common\.confirm/, 'no generic confirm tick left');
  assert.doesNotMatch(
    sections,
    /(manufacturers|images|models3d)\.confirm(Title|Body)'/,
    'no shared generic title/body left',
  );
  for (const param of ['target: row.label ?? row.id', 'name: row.name', 'version: row.version']) {
    assert.ok(sections.includes(param), `target interpolated: ${param}`);
  }
});

test('users console executes roles/revoke only from the armed snapshot', () => {
  const users = read('../src/app/[locale]/admin/users/UsersAdmin.tsx');
  assert.match(users, /if \(!pending \|\| pending\.kind !== 'roles' \|\| busy\) return;/);
  assert.match(users, /if \(!pending \|\| pending\.kind !== 'revoke' \|\| busy\) return;/);
  assert.match(users, /sameRoleSet\(detail\.roles, savedRoles\)/, 'unchanged save not offered');
  assert.doesNotMatch(users, /onClick=\{\(\) => void saveRoles\(\)\}/, 'first click only arms');
  assert.doesNotMatch(users, /onClick=\{\(\) => void revokeSessions\(\)\}/);
  assert.match(users, /setPending\(null\);/, 'session loss / cancel disarms');
});

test('penalty issue arms a snapshot; only the modal confirm executes it', () => {
  const penalties = read('../src/app/[locale]/admin/penalties/PenaltiesAdmin.tsx');
  assert.match(penalties, /onClick=\{armIssue\}/, 'form click validates and arms only');
  assert.match(penalties, /if \(!pendingIssue \|\| issuing\) return;/);
  assert.match(penalties, /penaltyEffectiveDays\(pendingIssue\) === null/);
  assert.match(penalties, /t\('permanent' as never\)/, 'permanent ban reads permanent');
  assert.equal(
    penalties.match(/void issue\(\)/g)?.length,
    1,
    'exactly one execute call site: the confirmation modal',
  );
});

test('account rail anchors exist exactly once and all four items link', () => {
  const page = read('../src/app/[locale]/account/page.tsx');
  const profile = read('../src/components/AccountProfile.tsx');
  const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;
  assert.equal(
    count(page, 'id="account-profile"') + count(profile, 'id="account-profile"'),
    1,
    'no duplicate #account-profile',
  );
  for (const id of ['account-preferences', 'account-privacy']) {
    // once as the non-ready anchor, once on the real ready section
    assert.equal(count(profile, `id="${id}"`), 2, id);
    assert.ok(page.includes(`'#${id}'`), `rail links to #${id}`);
  }
  assert.ok(page.includes("'#account-session'"));
  assert.match(page, /profileOpen \|\| idx === 1/, 'closed surface: session link only');
});

test('client confirm dialogs name the exact action, target and consequence (batch7)', () => {
  const users = read('../src/app/[locale]/admin/users/UsersAdmin.tsx');
  for (const key of [
    'confirmRolesTitle',
    'confirmRolesBody',
    'confirmRolesButton',
    'confirmRevokeTitle',
    'confirmRevokeBody',
    'confirmRevokeButton',
  ]) {
    assert.ok(users.includes(key), `users confirmation copy: ${key}`);
  }
  assert.match(users, /from: savedRoles\.join/, 'roles change reads from -> to');
  assert.match(users, /sessions: pending\.sessions/, 'revoke names the session count');

  const penalties = read('../src/app/[locale]/admin/penalties/PenaltiesAdmin.tsx');
  for (const key of [
    'issueConfirmTitle',
    'issueConfirmBody',
    'issueConfirmButton',
    'revokeConfirmTitle',
    'revokeConfirmBody',
    'revokeConfirmButton',
  ]) {
    assert.ok(penalties.includes(key), `penalties confirmation copy: ${key}`);
  }
  assert.doesNotMatch(penalties, /t\('confirm' as never\)/, 'no generic confirm button left');

  const moderation = read('../src/app/[locale]/admin/moderation/ModerationAdmin.tsx');
  for (const key of ['confirmItemButton', 'confirmReportButton', 'confirmReport']) {
    assert.ok(moderation.includes(key), `moderation confirmation copy: ${key}`);
  }
  assert.doesNotMatch(moderation, /t\('confirm' as never\)/, 'no generic confirm button left');

  const offerReports = read('../src/app/[locale]/admin/moderation/OfferReportsAdmin.tsx');
  for (const key of [
    'offerReports.confirmResolvedBody',
    'offerReports.confirmResolvedSuspendBody',
    'offerReports.confirmDismissedBody',
    'offerReports.confirmResolvedSuspendButton',
  ]) {
    assert.ok(offerReports.includes(key), `offer-report confirmation copy: ${key}`);
  }
  assert.doesNotMatch(offerReports, /t\('confirm' as never\)/, 'no generic confirm button left');

  const parts = read('../src/app/[locale]/admin/parts/PartsAdmin.tsx');
  for (const key of [
    'confirmApproveBody',
    'confirmRejectBody',
    'confirmSuspendBody',
    'confirmApproveButton',
    'dealerApproveConfirmNamed',
    'dealerSuspendConfirmNamed',
    'dealerReinstateConfirmNamed',
    'deletePhotoConfirmNamed',
  ]) {
    assert.ok(parts.includes(key), `parts confirmation copy: ${key}`);
  }
  assert.match(parts, /dealer: dealer\.display_name/, 'dealer confirm names the dealer');
  assert.doesNotMatch(parts, /t\('confirm' as never\)/, 'no generic confirm button left');
});

test('studio refusals name their cause: save limit, snapshot too large, build-save failure', () => {
  const approved = read('../src/components/StudioApproved.tsx');
  assert.match(approved, /plan\.reason === 'count'/, 'count cap told apart from size cap');
  for (const label of [
    'studioSaveLimitReached',
    'studioSaveListTooLarge',
    'studioSnapshotTooLarge',
    'studioBuildSaveFailed',
  ]) {
    assert.ok(approved.includes(label), `approved studio notice: ${label}`);
  }
  assert.match(approved, /detail\?\.error === 'snapshot-too-large'/);
  assert.match(approved, /MAX_SAVED_DESIGNS/, 'limit notice carries the real cap');

  const configurator = read('../src/components/studio/StudioConfigurator.tsx');
  assert.match(
    configurator,
    /list\.length >= MAX_SAVED_TOKENS && !list\.includes\(token\)/,
    'build save refuses at the cap instead of evicting the oldest',
  );
  for (const label of ['limitReached', 'saveFailed', 'tooLarge']) {
    assert.ok(configurator.includes(label), `build studio notice: ${label}`);
  }
  const share = read('../src/components/studio/StudioShare.tsx');
  assert.match(share, /data-save-notice/, 'refused build save is shown, not silent');
});
