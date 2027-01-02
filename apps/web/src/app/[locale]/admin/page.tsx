import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { apiWithAuth } from '@/lib/server-auth';
import {
  AuditSection,
  BulkSection,
  ManufacturersSection,
  ImagesSection,
  Models3dSection,
  ReviewSection,
} from './sections';
import { QualityDashboard } from './QualityDashboard';
import { TABS, type Tab } from './tabs';

// Session-gated: never prerender this route at build time.
export const dynamic = 'force-dynamic';

/**
 * The console: the dashboard, and the six review sections as tabs of this route.
 *
 * Order 045 decided the sections are tabs of `/[locale]/admin?tab=…` rather than
 * pages of their own, because a new route needs a baseline in
 * apps/web/bundle-budget.json and that file is the record of a decision, not
 * something a feature branch edits. The shape follows WP23's `?tab=quality`: the
 * tab strip is a list of links, so it works with JavaScript off, every tab is one
 * Tab press away, the URL is shareable and the active tab carries aria-current.
 *
 * Nothing on this route is a client component: the filters are GET forms and the
 * actions are server actions that redirect back to the same tab with `?ok=` or
 * `?error=`. The console therefore adds no first-load JavaScript at all.
 */

const ERROR_KEYS: Record<string, string> = {
  ALREADY_VERIFIED: 'alreadyVerified',
  LICENCE_EVIDENCE_REQUIRED: 'evidenceRequired',
  LICENCE_NOT_APPROVED: 'licenceNotApproved',
  LICENCE_NOT_DISPLAYABLE: 'licenceNotDisplayable',
  LICENCE_REQUIRED: 'noLicence',
  NO_LICENCE: 'noLicence',
  POLY_COUNT_REQUIRED: 'polyCountRequired',
  REASON_REQUIRED: 'reasonRequired',
  REASON_MUST_NAME_LICENCE: 'reasonMustNameLicence',
  RECORD_NOT_FOUND: 'notFound',
  IMAGE_NOT_FOUND: 'notFound',
  MODEL_NOT_FOUND: 'notFound',
  COMPANY_NOT_FOUND: 'notFound',
  MANUFACTURER_NOT_FOUND: 'notFound',
  INVALID_TRANSITION: 'invalidTransition',
  NO_IDS: 'validation',
  VALIDATION_FAILED: 'validation',
};

type Search = Record<string, string | string[] | undefined>;
const one = (search: Search, key: string): string => {
  const value = search[key];
  return typeof value === 'string' ? value : '';
};

export default async function AdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Search>;
}) {
  const { locale } = await params;
  const search = await searchParams;
  const t = await getTranslations({ locale, namespace: 'admin' as never });
  const requested = one(search, 'tab');
  const active: Tab = (TABS as readonly string[]).includes(requested)
    ? (requested as Tab)
    : 'dashboard';

  const tabs: { id: Tab; href: string; label: string }[] = [
    { id: 'dashboard', href: `/${locale}/admin`, label: t('nav.dashboard' as never) },
    // WP23's data-quality view is a tab of this route too (order 044).
    { id: 'quality', href: `/${locale}/admin?tab=quality`, label: t('nav.quality' as never) },
    { id: 'review', href: `/${locale}/admin?tab=review`, label: t('nav.review' as never) },
    { id: 'bulk', href: `/${locale}/admin?tab=bulk`, label: t('nav.bulk' as never) },
    { id: 'audit', href: `/${locale}/admin?tab=audit`, label: t('nav.audit' as never) },
    {
      id: 'manufacturers',
      href: `/${locale}/admin?tab=manufacturers`,
      label: t('nav.manufacturers' as never),
    },
    { id: 'images', href: `/${locale}/admin?tab=images`, label: t('nav.images' as never) },
    { id: '3d', href: `/${locale}/admin?tab=3d`, label: t('nav.models3d' as never) },
  ];

  const ok = one(search, 'ok');
  const error = one(search, 'error');
  // Only notices the actions actually emit; an arbitrary ?ok= must not render
  // a success banner (or a missing translation key), and the bulk banner
  // needs the plausible counts sections.tsx already validates.
  const NOTICE_KEYS = new Set(['3d', 'approve', 'bulk', 'images', 'reject', 'manufacturers']);
  const bulkCountsPlausible = (() => {
    const approved = Number(one(search, 'approved'));
    const requestedCount = Number(one(search, 'requested'));
    return (
      Number.isInteger(approved) &&
      Number.isInteger(requestedCount) &&
      approved >= 0 &&
      requestedCount >= 1 &&
      requestedCount <= 500 &&
      approved <= requestedCount
    );
  })();
  const notice =
    NOTICE_KEYS.has(ok) && (ok !== 'bulk' || bulkCountsPlausible)
      ? t(`notices.${ok}` as never)
      : null;
  const failure = error ? t(`errors.${ERROR_KEYS[error] ?? 'save'}` as never) : null;

  return (
    <>
      <nav className="admin-tabs" aria-label={t('tabs.label' as never)}>
        {tabs.map((entry) => (
          <Link
            key={entry.id}
            href={entry.href}
            className="gap-tab"
            aria-current={active === entry.id ? 'page' : undefined}
          >
            {entry.label}
          </Link>
        ))}
      </nav>
      {notice ? (
        <p className="gap-alert" data-tone="info" role="status">
          {notice}
        </p>
      ) : null}
      {failure ? (
        <p className="gap-alert" data-tone="error" role="alert">
          {failure}
        </p>
      ) : null}
      {active === 'dashboard' ? <DashboardTab locale={locale} /> : null}
      {active === 'quality' ? <QualityTab locale={locale} /> : null}
      {active === 'review' ? <ReviewSection locale={locale} search={search} /> : null}
      {active === 'bulk' ? <BulkSection locale={locale} search={search} /> : null}
      {active === 'audit' ? <AuditSection locale={locale} search={search} /> : null}
      {active === 'manufacturers' ? <ManufacturersSection locale={locale} search={search} /> : null}
      {active === 'images' ? <ImagesSection locale={locale} search={search} /> : null}
      {active === '3d' ? <Models3dSection locale={locale} search={search} /> : null}
    </>
  );
}

interface Summary {
  users: number;
  moderation: { published: number; hidden: number; removed: number; total: number };
  review: { table: string; kind: string; pending: number; total: number }[];
  pending: number;
  auditEvents: number;
}

/** The four numbers a reviewer opens the console for, and the per-table queue. */
async function DashboardTab({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'admin' as never });
  const res = await apiWithAuth('/admin/summary');
  const summary = res.ok ? ((await res.json()) as Summary) : null;
  return (
    <>
      <header className="vv-hero">
        <div className="vv-hero-copy">
          <h1>{t('dashboard.title' as never)}</h1>
        </div>
      </header>
      <div className="admin-cards" aria-label={t('dashboard.title' as never)}>
        <div className="gap-card">
          <p className="admin-stat">{summary?.users ?? '—'}</p>
          <p>{t('dashboard.usersTotal' as never)}</p>
        </div>
        <div className="gap-card">
          <p className="admin-stat">{summary?.moderation.total ?? '—'}</p>
          <p>{t('dashboard.moderationTotal' as never)}</p>
        </div>
        <div className="gap-card">
          <p className="admin-stat">{summary?.pending ?? '—'}</p>
          <p>{t('dashboard.pendingTotal' as never)}</p>
        </div>
        <div className="gap-card">
          <p className="admin-stat">{summary?.auditEvents ?? '—'}</p>
          <p>{t('dashboard.auditTotal' as never)}</p>
        </div>
      </div>
      <h2>{t('dashboard.reviewTitle' as never)}</h2>
      {summary ? (
        <table className="admin-table" tabIndex={0}>
          <thead>
            <tr>
              <th scope="col">{t('audit.colTable' as never)}</th>
              <th scope="col">{t('dashboard.pendingLabel' as never)}</th>
              <th scope="col">{t('review.total' as never)}</th>
            </tr>
          </thead>
          <tbody>
            {summary.review.map((row) => (
              <tr key={row.table}>
                <td>{t(`review.tables.${row.table}` as never)}</td>
                <td>{row.pending}</td>
                <td>{row.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="gap-alert" data-tone="error" role="alert">
          {t('common.loadError' as never)}
        </p>
      )}
    </>
  );
}

/** WP23's data-quality view, kept as its own tab of this route. */
async function QualityTab({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'admin.quality' as never });
  return (
    <>
      <h1>{t('title' as never)}</h1>
      <p>{t('lede' as never)}</p>
      <QualityDashboard locale={locale} />
    </>
  );
}
