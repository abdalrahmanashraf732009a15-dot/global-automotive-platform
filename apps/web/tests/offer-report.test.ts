/**
 * Part-offer reports (بلاغات عروض): the buyer form and the admin queue share
 * one contract with the API — categories, reason bounds, error mapping and
 * payload shapes — and every message key they render resolves in both
 * locales, market names (بوجيهات، تيل فرامل) included.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/offer-report.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  OFFER_REPORT_CATEGORIES,
  OFFER_REPORT_STATUSES,
  buildOfferReportPayload,
  buildResolveOfferReportPayload,
  isOfferReportCategory,
  isValidOfferReportReason,
  offerReportErrorKey,
  resolveOfferReportErrorKey,
} from '../src/lib/offer-report.ts';

const load = (locale: string) =>
  JSON.parse(
    readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8'),
  ) as Record<string, unknown>;
const messages = { en: load('en'), ar: load('ar') };
const get = (doc: unknown, path: string) =>
  path
    .split('.')
    .reduce<unknown>((o, s) => (o == null ? o : (o as Record<string, unknown>)[s]), doc);
const resolves = (path: string) =>
  typeof get(messages.en, path) === 'string' && typeof get(messages.ar, path) === 'string';

test('categories mirror the API enum exactly', () => {
  assert.deepEqual(
    [...OFFER_REPORT_CATEGORIES],
    ['scam', 'wrong_part', 'wrong_price', 'unavailable', 'abusive', 'other'],
  );
  assert.equal(isOfferReportCategory('wrong_part'), true);
  assert.equal(isOfferReportCategory('spam'), false);
  assert.equal(isOfferReportCategory(''), false);
  assert.equal(isOfferReportCategory(undefined), false);
  assert.deepEqual([...OFFER_REPORT_STATUSES], ['open', 'resolved', 'dismissed']);
});

test('reason bounds match the DTO: 3–500 after trimming', () => {
  assert.equal(isValidOfferReportReason('ab'), false);
  assert.equal(isValidOfferReportReason('  ab  '), false);
  assert.equal(isValidOfferReportReason('abc'), true);
  assert.equal(isValidOfferReportReason('بوجيهات تقليد مش أصلية'), true);
  assert.equal(isValidOfferReportReason('x'.repeat(500)), true);
  assert.equal(isValidOfferReportReason('x'.repeat(501)), false);
});

test('buyer payload trims, and refuses an unchosen category or short reason', () => {
  assert.deepEqual(buildOfferReportPayload('wrong_part', '  تيل فرامل لا يركب  '), {
    category: 'wrong_part',
    reason: 'تيل فرامل لا يركب',
  });
  assert.equal(buildOfferReportPayload('', 'سبب كافٍ هنا'), null);
  assert.equal(buildOfferReportPayload('nope', 'سبب كافٍ هنا'), null);
  assert.equal(buildOfferReportPayload('scam', 'ab'), null);
});

test('resolution comment is optional; suspendOffer only rides with a resolution', () => {
  assert.deepEqual(buildResolveOfferReportPayload('resolved', '  ثبت التضليل  ', true), {
    action: 'resolved',
    comment: 'ثبت التضليل',
    suspendOffer: true,
  });
  assert.deepEqual(buildResolveOfferReportPayload('resolved', '', false), {
    action: 'resolved',
  });
  assert.deepEqual(buildResolveOfferReportPayload('dismissed', '   ', true), {
    action: 'dismissed',
  });
  assert.deepEqual(buildResolveOfferReportPayload('dismissed', 'بلاغ غير صحيح', true), {
    action: 'dismissed',
    comment: 'بلاغ غير صحيح',
  });
  assert.equal(buildResolveOfferReportPayload('resolved', 'x'.repeat(501), true), null);
});

test('buyer refusals map to the message the buyer can act on', () => {
  assert.equal(offerReportErrorKey(401), 'login');
  assert.equal(offerReportErrorKey(403, 'OWN_OFFER'), 'ownOffer');
  assert.equal(offerReportErrorKey(409, 'OFFER_REPORT_EXISTS'), 'alreadyReported');
  assert.equal(offerReportErrorKey(404), 'offerGone');
  assert.equal(offerReportErrorKey(500), 'generic');
  assert.equal(offerReportErrorKey(400, 'VALIDATION'), 'generic');
});

test('admin refusals distinguish already-closed from a real failure', () => {
  assert.equal(resolveOfferReportErrorKey(400, 'INVALID_TRANSITION'), 'transition');
  assert.equal(resolveOfferReportErrorKey(404, 'OFFER_REPORT_NOT_FOUND'), 'notFound');
  assert.equal(resolveOfferReportErrorKey(500), 'generic');
});

test('every buyer and admin message key resolves in both locales', () => {
  const buyer = [
    'button',
    'title',
    'lead',
    'category',
    'categoryPlaceholder',
    'reason',
    'reasonPlaceholder',
    'reasonHint',
    'submit',
    'cancel',
    'sent',
    'loginCta',
    ...OFFER_REPORT_CATEGORIES.map((c) => `categories.${c}`),
    ...['login', 'ownOffer', 'alreadyReported', 'offerGone', 'generic'].map((e) => `errors.${e}`),
  ];
  for (const key of buyer) assert.ok(resolves(`partsMarket.report.${key}`), key);

  const admin = [
    'title',
    'lead',
    'filterStatus',
    'total',
    'loading',
    'retry',
    'colCategory',
    'colReason',
    'colOffer',
    'colDealer',
    'colOpenReports',
    'reporter',
    'resolutionComment',
    'commentOptional',
    'suspendOffer',
    'suspendUnavailable',
    'dismissNote',
    'working',
    'noticeResolved',
    'noticeResolvedSuspended',
    'noticeDismissed',
    ...OFFER_REPORT_STATUSES.map((s) => `status.${s}`),
    ...OFFER_REPORT_STATUSES.map((s) => `empty.${s}`),
    ...OFFER_REPORT_CATEGORIES.map((c) => `categories.${c}`),
    ...['draft', 'in_review', 'published', 'sold', 'suspended', 'expired'].map(
      (s) => `offerStatus.${s}`,
    ),
    ...['load', 'transition', 'notFound', 'generic'].map((e) => `errors.${e}`),
  ];
  for (const key of admin) assert.ok(resolves(`admin.moderation.offerReports.${key}`), key);
});

test('Arabic copy names parts by their market names', () => {
  const hint = get(messages.ar, 'partsMarket.report.reasonHint') as string;
  const placeholder = get(messages.ar, 'partsMarket.report.reasonPlaceholder') as string;
  assert.ok(hint.includes('بوجيهات') && hint.includes('تيل فرامل'), hint);
  assert.ok(placeholder.includes('بوجيهات') && placeholder.includes('تيل فرامل'), placeholder);
  assert.equal(get(messages.ar, 'admin.moderation.offerReports.offerStatus.sold'), 'اتباعت');
});
