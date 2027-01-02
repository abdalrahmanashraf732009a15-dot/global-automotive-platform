import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { apiWithAuth } from '@/lib/server-auth';
import type { Tab } from './tabs';
import {
  bulkApproveAction,
  companyStatusAction,
  imageDisplayAction,
  modelStatusAction,
  reviewAction,
} from './actions';

/**
 * The console's six sections, rendered on the server.
 *
 * Each one is a function of the query string: the filters are a GET form, every
 * action is a form post to a server action, and the outcome comes back as `?ok=`
 * or `?error=` in the same tab's URL. That is the whole reason the console ships
 * no client JavaScript (order 045): a table of rows with a reason field is a form,
 * and a form does not need a bundle.
 */

const PAGE_SIZE = 25;

type Search = Record<string, string | string[] | undefined>;

const one = (search: Search, key: string): string => {
  const value = search[key];
  return typeof value === 'string' ? value : '';
};

const pageOf = (search: Search): number => {
  const n = Number(one(search, 'page'));
  return Number.isInteger(n) && n > 0 ? n : 1;
};

/** A row's licence, as the API reports it. */
interface Licence {
  id: string;
  type: string;
  family: string | null;
  approved: boolean;
}

interface ReviewRow {
  id: string;
  label: string | null;
  status: string;
  updated_at: string;
  licence: Licence | null;
}

async function LicenceCell({ licence, locale }: { licence: Licence | null; locale: string }) {
  const t = await getTranslations({ locale, namespace: 'admin' as never });
  if (!licence)
    return (
      <span className="admin-hint">
        <span aria-hidden="true">—</span>
        <span className="sr-only">{t('errors.noLicence' as never)}</span>
      </span>
    );
  return (
    <>
      <span dir="ltr">{licence.type}</span>{' '}
      <span
        className="gap-badge"
        data-tone={licence.approved ? 'verified' : 'warning'}
        aria-hidden="true"
      >
        {licence.approved ? '✓' : '!'}
      </span>
      <span className="sr-only">
        {licence.approved ? t('statuses.verified' as never) : t('statuses.unverified' as never)}
      </span>
    </>
  );
}

/** The current filters/page as one query string, for an action form to carry
 *  back (`return_search` in actions.ts); outcome keys are not filters. */
function returnSearch(search: Search): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (
      ['ok', 'error', 'approved', 'requested', 'failed', 'codes', 'skipped', 'duplicates'].includes(
        key,
      )
    )
      continue;
    if (typeof value === 'string') q.set(key, value);
    else if (Array.isArray(value)) for (const item of value) q.append(key, item);
  }
  return q.toString();
}

function Pager({
  page,
  total,
  tab,
  label,
  search,
  prevLabel,
  nextLabel,
}: {
  page: number;
  total: number;
  tab: Tab;
  label: string;
  search: Search;
  prevLabel: string;
  nextLabel: string;
}) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (pages <= 1) return null;
  /* The whole current search travels, only `page` replaced: paging must not
     silently drop the filters the reviewer is looking through. */
  const href = (target: number): string => {
    const q = new URLSearchParams();
    for (const [key, value] of Object.entries(search)) {
      if (typeof value === 'string') q.set(key, value);
      else if (Array.isArray(value)) for (const item of value) q.append(key, item);
    }
    q.set('tab', tab);
    q.set('page', String(target));
    return `?${q.toString()}`;
  };
  return (
    <nav className="admin-pager" aria-label={label}>
      {page > 1 ? (
        <a className="gap-link" href={href(page - 1)} rel="prev" aria-label={prevLabel}>
          ‹
        </a>
      ) : null}
      <span>
        {page} / {pages}
      </span>
      {page < pages ? (
        <a className="gap-link" href={href(page + 1)} rel="next" aria-label={nextLabel}>
          ›
        </a>
      ) : null}
    </nav>
  );
}

/**
 * Two-step confirmation for a sensitive write, without client JavaScript:
 * the first click only opens this disclosure (a native <details>), which
 * states the consequence and holds the real form. That form's submit stays
 * blocked until the reviewer ticks the required confirmation checkbox, and
 * actions.ts re-checks the tick server-side — so Enter in a reason field
 * or a stray click on the row can never approve, publish or bulk-approve
 * anything. Closing the disclosure cancels; nothing has been sent.
 */
function ConfirmGate({
  label,
  title,
  body,
  children,
}: {
  label: string;
  title?: string;
  body?: string;
  children: ReactNode;
}) {
  return (
    <details>
      <summary className="gap-btn" data-variant="secondary">
        {label}
      </summary>
      <div>
        {title ? (
          <p>
            <strong>{title}</strong>
          </p>
        ) : null}
        {body ? <p className="admin-hint">{body}</p> : null}
        {children}
      </div>
    </details>
  );
}

/** The deliberate tick the server requires (`confirmed=1`) before executing. */
function ConfirmTick({ label }: { label: string }) {
  return (
    <label className="admin-confirm-tick">
      <input type="checkbox" name="confirmed" value="1" required /> {label}
    </label>
  );
}

// ---------------------------------------------------------------- review

export async function ReviewSection({ locale, search }: { locale: string; search: Search }) {
  const t = await getTranslations({ locale, namespace: 'admin' as never });
  const summaryRes = await apiWithAuth('/admin/review/summary');
  const summary = summaryRes.ok
    ? ((await summaryRes.json()) as {
        tables: {
          table: string;
          statuses: string[];
          pending: number;
          total: number;
          kind: string;
        }[];
      })
    : null;
  const table = one(search, 'table') || summary?.tables[0]?.table || 'asset_licenses';
  const spec = summary?.tables.find((entry) => entry.table === table) ?? null;
  const status = one(search, 'status');
  const q = one(search, 'q');
  const page = pageOf(search);
  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (status) query.set('status', status);
  if (q) query.set('q', q);
  const res = await apiWithAuth(`/admin/review/${table}?${query}`);
  const queue = res.ok ? ((await res.json()) as { total: number; items: ReviewRow[] }) : null;

  if (!summary)
    return (
      <p className="gap-alert" data-tone="error">
        {t('common.loadError' as never)}
      </p>
    );

  return (
    <>
      <h1>{t('review.title' as never)}</h1>
      <p className="admin-lede">{t('review.lede' as never)}</p>
      <form method="get" className="admin-toolbar">
        <input type="hidden" name="tab" value="review" />
        <label>
          {t('review.filterTable' as never)}{' '}
          <select name="table" defaultValue={table}>
            {summary.tables.map((entry) => (
              <option key={entry.table} value={entry.table}>
                {t(`review.tables.${entry.table}` as never)} ({entry.pending})
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('review.filterStatus' as never)}{' '}
          <select name="status" defaultValue={status}>
            <option value="">{t('common.allStatuses' as never)}</option>
            {(spec?.statuses ?? []).map((value) => (
              <option key={value} value={value}>
                {t(`statuses.${value}` as never)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('review.search' as never)}{' '}
          <input className="gap-input" name="q" type="search" defaultValue={q} />
        </label>
        <button className="gap-btn" type="submit">
          {t('common.apply' as never)}
        </button>
      </form>
      {spec ? (
        <p className="admin-lede">
          {t(`review.kinds.${spec.kind}` as never)} · {t('review.pending' as never)} {spec.pending}{' '}
          · {t('review.total' as never)} {spec.total}
        </p>
      ) : null}
      {!queue ? (
        <p className="gap-alert" data-tone="error">
          {t('common.loadError' as never)}
        </p>
      ) : queue.items.length === 0 ? (
        <p>{t('common.empty' as never)}</p>
      ) : (
        <table className="admin-table" tabIndex={0}>
          <thead>
            <tr>
              <th scope="col">{t('review.colLabel' as never)}</th>
              <th scope="col">{t('review.colStatus' as never)}</th>
              <th scope="col">{t('review.colLicence' as never)}</th>
              <th scope="col">{t('review.colUpdated' as never)}</th>
              <th scope="col">{t('review.colActions' as never)}</th>
            </tr>
          </thead>
          <tbody>
            {queue.items.map((row) => (
              <tr key={row.id}>
                <td className="admin-cell-wrap">{row.label ?? row.id}</td>
                <td>
                  <span
                    className="gap-badge"
                    data-tone={row.status === 'verified' ? 'verified' : 'neutral'}
                  >
                    {t(`statuses.${row.status}` as never)}
                  </span>
                </td>
                <td>
                  <LicenceCell licence={row.licence} locale={locale} />
                </td>
                <td>{row.updated_at.slice(0, 10)}</td>
                <td>
                  {/* Approve and reject are separate gated forms: neither
                      fires from the row click, and Enter in a reason field
                      cannot submit past the unticked confirmation. */}
                  {(['approve', 'reject'] as const).map((action) => (
                    <ConfirmGate
                      key={action}
                      label={t(`review.${action}` as never)}
                      title={t(
                        `review.${action}ConfirmTitle` as never,
                        { target: row.label ?? row.id } as never,
                      )}
                      body={t(
                        `review.${action}ConfirmBody` as never,
                        {
                          target: row.label ?? row.id,
                          table: t(`review.tables.${table}` as never),
                          status: t(`statuses.${row.status}` as never),
                        } as never,
                      )}
                    >
                      <form action={reviewAction} className="admin-row-form">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="return_search" value={returnSearch(search)} />
                        <input type="hidden" name="table" value={table} />
                        <input type="hidden" name="id" value={row.id} />
                        <input type="hidden" name="action" value={action} />
                        <label className="sr-only" htmlFor={`reason-${action}-${row.id}`}>
                          {t('review.reason' as never)}
                        </label>
                        <input
                          className="gap-input"
                          id={`reason-${action}-${row.id}`}
                          name="reason"
                          required
                          minLength={3}
                          maxLength={500}
                          placeholder={t('review.reasonHint' as never)}
                        />
                        {action === 'approve' && spec?.kind === 'verification' ? (
                          <>
                            <label className="sr-only" htmlFor={`confidence-${row.id}`}>
                              {t('review.confidence' as never)}
                            </label>
                            <input
                              className="gap-input admin-input-narrow"
                              id={`confidence-${row.id}`}
                              name="confidence"
                              type="number"
                              min={90}
                              max={100}
                              defaultValue={100}
                            />
                          </>
                        ) : null}
                        <ConfirmTick
                          label={t(
                            `review.${action}ConfirmTick` as never,
                            { target: row.label ?? row.id } as never,
                          )}
                        />
                        <button className="gap-btn" type="submit">
                          {t(`review.${action}` as never)}
                        </button>
                      </form>
                    </ConfirmGate>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager
        label={t('common.pager' as never)}
        prevLabel={t('common.prev' as never)}
        nextLabel={t('common.next' as never)}
        search={search}
        page={page}
        total={queue?.total ?? 0}
        tab="review"
      />
    </>
  );
}

// ------------------------------------------------------------------ bulk

export async function BulkSection({ locale, search }: { locale: string; search: Search }) {
  const t = await getTranslations({ locale, namespace: 'admin' as never });
  const summaryRes = await apiWithAuth('/admin/review/summary');
  const summary = summaryRes.ok
    ? ((await summaryRes.json()) as { tables: { table: string; pending: number }[] })
    : null;
  const table = one(search, 'table') || summary?.tables[0]?.table || 'asset_licenses';
  /* The result travels in the query, so it is only shown when it could be a
     real batch answer: `ok=bulk`, whole counts inside the 500-row limit, and
     approved + refused no more than requested. A hand-written URL cannot
     print invented approval figures above the form. */
  const count = (value: string, max: number): number | null => {
    const n = Number(value);
    return value !== '' && Number.isInteger(n) && n >= 0 && n <= max ? n : null;
  };
  const approved = count(one(search, 'approved'), 500);
  const requested = count(one(search, 'requested'), 500);
  const refused = count(one(search, 'failed'), 500);
  const skipped = count(one(search, 'skipped'), 100_000);
  const duplicates = count(one(search, 'duplicates'), 100_000);
  const codes = one(search, 'codes')
    .split(',')
    .filter((code) => /^[A-Z0-9_]{1,64}$/.test(code))
    .slice(0, 5)
    .join(',');
  const bulkResult =
    one(search, 'ok') === 'bulk' &&
    approved !== null &&
    requested !== null &&
    requested > 0 &&
    approved <= requested &&
    (refused === null || approved + refused <= requested) &&
    (skipped === null || duplicates === null || duplicates <= skipped)
      ? { approved, requested, refused, skipped, duplicates }
      : null;

  return (
    <>
      <h1>{t('bulk.title' as never)}</h1>
      <p className="admin-lede">{t('bulk.lede' as never)}</p>
      <p className="admin-lede">{t('bulk.limit' as never)}</p>
      <form action={bulkApproveAction} className="admin-form">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="return_search" value={returnSearch(search)} />
        <label>
          {t('bulk.table' as never)}{' '}
          <select name="table" defaultValue={table}>
            {/* compatibility_records can never bulk-approve (the 9,521 transferred
              claims must not pass unseen); the API refuses it, so do not offer it. */}
            {(summary?.tables ?? [{ table: 'asset_licenses', pending: 0 }])
              .filter((entry) => entry.table !== 'compatibility_records')
              .map((entry) => (
                <option key={entry.table} value={entry.table}>
                  {t(`review.tables.${entry.table}` as never)} ({entry.pending})
                </option>
              ))}
          </select>
        </label>
        <label className="admin-block">
          <span>{t('bulk.ids' as never)}</span>
          <textarea
            className="gap-input admin-textarea"
            name="ids"
            rows={8}
            dir="ltr"
            required
            aria-describedby="bulk-ids-hint"
          />
        </label>
        <p id="bulk-ids-hint" className="admin-hint">
          {t('bulk.idsHint' as never)}
        </p>
        <label className="admin-block">
          <span>{t('bulk.reason' as never)}</span>
          <input className="gap-input" name="reason" required minLength={3} maxLength={500} />
        </label>
        <p className="admin-hint">{t('bulk.reasonHint' as never)}</p>
        {/* Bulk approve is the widest write in the console: the submit
            itself sits behind the confirmation disclosure + tick, so a
            pasted list and Enter in the reason field approve nothing. */}
        <ConfirmGate
          label={t('bulk.submit' as never)}
          title={t('bulk.confirmTitle' as never)}
          body={t('bulk.confirmBody' as never)}
        >
          <div className="admin-actions">
            <ConfirmTick label={t('bulk.confirmTick' as never)} />
            <button className="gap-btn" type="submit">
              {t('bulk.submit' as never)}
            </button>
          </div>
        </ConfirmGate>
      </form>
      {bulkResult ? (
        <p className="gap-alert" data-tone="info" role="status">
          {t('bulk.approved' as never)}: {bulkResult.approved} / {bulkResult.requested}
          {bulkResult.refused ? ` · ${t('bulk.failed' as never)}: ${bulkResult.refused}` : ''}
          {bulkResult.skipped
            ? ` · ${t('bulk.skipped' as never)}: ${bulkResult.skipped}${
                bulkResult.duplicates
                  ? ` (${t('bulk.duplicates' as never)}: ${bulkResult.duplicates})`
                  : ''
              }`
            : ''}
          {codes ? ` · ${codes}` : ''}
        </p>
      ) : skipped && ['NO_IDS', 'SAVE_FAILED', 'INVALID_TARGET'].includes(one(search, 'error')) ? (
        /* A refused batch still accounts for the tokens that never left
           the form, so the paste is never silently shorter than it looked. */
        <p className="gap-alert" data-tone="info" role="status">
          {t('bulk.skipped' as never)}: {skipped}
          {duplicates ? ` (${t('bulk.duplicates' as never)}: ${duplicates})` : ''}
        </p>
      ) : null}
    </>
  );
}

// ----------------------------------------------------------------- audit

interface TrailRow {
  id: string;
  table_name: string;
  record_id: string;
  old_status: string | null;
  new_status: string;
  confidence_level: number | null;
  reviewer: string | null;
  reason: string | null;
  at: string;
}
interface ActionRow {
  id: string;
  actor_user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  created_at: string;
}

const TRAIL_TABLES = [
  'asset_licenses',
  'engine_configurations',
  'vehicle_configurations',
  'dimensions',
  'vehicle_specifications',
  'vehicle_slot_options',
  'compatibility_records',
];

export async function AuditSection({ locale, search }: { locale: string; search: Search }) {
  const t = await getTranslations({ locale, namespace: 'admin' as never });
  const view = one(search, 'view') === 'actions' ? 'actions' : 'trail';
  const table = one(search, 'table');
  const reviewer = one(search, 'reviewer');
  const page = pageOf(search);
  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (view === 'trail') {
    if (table) query.set('table', table);
    if (reviewer) query.set('reviewer', reviewer);
  }
  const res = await apiWithAuth(`/admin/audit${view === 'actions' ? '/actions' : ''}?${query}`);
  const trail =
    view === 'trail' && res.ok
      ? ((await res.json()) as { total: number; items: TrailRow[] })
      : null;
  const actions =
    view === 'actions' && res.ok
      ? ((await res.json()) as { total: number; items: ActionRow[] })
      : null;

  return (
    <>
      <h1>{t('audit.title' as never)}</h1>
      <p className="admin-lede">{t('audit.lede' as never)}</p>
      <nav className="admin-toolbar" aria-label={t('audit.title' as never)}>
        <a
          className="gap-tab"
          href={`/${locale}/admin?tab=audit`}
          aria-current={view === 'trail' ? 'page' : undefined}
        >
          {t('audit.tabTrail' as never)}
        </a>
        <a
          className="gap-tab"
          href={`/${locale}/admin?tab=audit&view=actions`}
          aria-current={view === 'actions' ? 'page' : undefined}
        >
          {t('audit.tabActions' as never)}
        </a>
      </nav>
      {view === 'trail' ? (
        <form method="get" className="admin-toolbar">
          <input type="hidden" name="tab" value="audit" />
          <label>
            {t('audit.filterTable' as never)}{' '}
            <select name="table" defaultValue={table}>
              <option value="">{t('audit.allTables' as never)}</option>
              {TRAIL_TABLES.map((value) => (
                <option key={value} value={value}>
                  {t(`review.tables.${value}` as never)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('audit.filterReviewer' as never)}{' '}
            <input className="gap-input" name="reviewer" defaultValue={reviewer} />
          </label>
          <button className="gap-btn" type="submit">
            {t('common.apply' as never)}
          </button>
        </form>
      ) : null}
      {view === 'trail' ? (
        !trail ? (
          <p className="gap-alert" data-tone="error">
            {t('common.loadError' as never)}
          </p>
        ) : trail.items.length === 0 ? (
          <p>{t('audit.empty' as never)}</p>
        ) : (
          <table className="admin-table" tabIndex={0}>
            <thead>
              <tr>
                <th scope="col">{t('audit.colTable' as never)}</th>
                <th scope="col">{t('audit.colRecord' as never)}</th>
                <th scope="col">{t('audit.colOld' as never)}</th>
                <th scope="col">{t('audit.colNew' as never)}</th>
                <th scope="col">{t('audit.colConfidence' as never)}</th>
                <th scope="col">{t('audit.colReviewer' as never)}</th>
                <th scope="col">{t('audit.colReason' as never)}</th>
                <th scope="col">{t('audit.colAt' as never)}</th>
              </tr>
            </thead>
            <tbody>
              {trail.items.map((row) => (
                <tr key={row.id}>
                  <td>{t(`review.tables.${row.table_name}` as never)}</td>
                  <td dir="ltr" className="admin-cell-id">
                    {row.record_id}
                  </td>
                  <td>{row.old_status ? t(`statuses.${row.old_status}` as never) : '—'}</td>
                  <td>{t(`statuses.${row.new_status}` as never)}</td>
                  <td>{row.confidence_level ?? '—'}</td>
                  <td dir="ltr" className="admin-cell-id">
                    {row.reviewer ?? '—'}
                  </td>
                  <td className="admin-cell-wrap">{row.reason ?? '—'}</td>
                  <td>{row.at.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      ) : !actions ? (
        <p className="gap-alert" data-tone="error">
          {t('common.loadError' as never)}
        </p>
      ) : actions.items.length === 0 ? (
        <p>{t('audit.empty' as never)}</p>
      ) : (
        <table className="admin-table" tabIndex={0}>
          <thead>
            <tr>
              <th scope="col">{t('audit.colAction' as never)}</th>
              <th scope="col">{t('audit.colEntity' as never)}</th>
              <th scope="col">{t('audit.colActor' as never)}</th>
              <th scope="col">{t('audit.colAt' as never)}</th>
            </tr>
          </thead>
          <tbody>
            {actions.items.map((row) => (
              <tr key={row.id}>
                <td dir="ltr">{row.action}</td>
                <td>
                  <span dir="ltr">{row.entity_type}</span> ·{' '}
                  <span dir="ltr">{row.entity_id ?? '—'}</span>
                </td>
                <td dir="ltr" className="admin-cell-id">
                  {row.actor_user_id ?? '—'}
                </td>
                <td>{row.created_at.slice(0, 10)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager
        label={t('common.pager' as never)}
        prevLabel={t('common.prev' as never)}
        nextLabel={t('common.next' as never)}
        search={search}
        page={page}
        total={trail?.total ?? actions?.total ?? 0}
        tab="audit"
      />
    </>
  );
}

// ---------------------------------------------------------- manufacturers

interface Manufacturer {
  id: string;
  name: string;
  country_code: string | null;
  website: string | null;
  is_active: boolean;
  brands: number;
  models: number;
}

export async function ManufacturersSection({ locale, search }: { locale: string; search: Search }) {
  const t = await getTranslations({ locale, namespace: 'admin' as never });
  const q = one(search, 'q');
  const status = one(search, 'status');
  const page = pageOf(search);
  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (q) query.set('search', q);
  if (status) query.set('status', status);
  const res = await apiWithAuth(`/admin/manufacturers?${query}`);
  const data = res.ok ? ((await res.json()) as { total: number; items: Manufacturer[] }) : null;

  return (
    <>
      <h1>{t('manufacturers.title' as never)}</h1>
      <p className="admin-lede">{t('manufacturers.lede' as never)}</p>
      <form method="get" className="admin-toolbar">
        <input type="hidden" name="tab" value="manufacturers" />
        <label>
          {t('manufacturers.search' as never)}{' '}
          <input className="gap-input" name="q" type="search" defaultValue={q} />
        </label>
        <label>
          {t('common.filterStatus' as never)}{' '}
          <select name="status" defaultValue={status}>
            <option value="">{t('common.allStatuses' as never)}</option>
            <option value="active">{t('manufacturers.active' as never)}</option>
            <option value="inactive">{t('manufacturers.inactive' as never)}</option>
          </select>
        </label>
        <button className="gap-btn" type="submit">
          {t('common.apply' as never)}
        </button>
      </form>
      {!data ? (
        <p className="gap-alert" data-tone="error">
          {t('common.loadError' as never)}
        </p>
      ) : data.items.length === 0 ? (
        <p>{t('common.empty' as never)}</p>
      ) : (
        <table className="admin-table" tabIndex={0}>
          <thead>
            <tr>
              <th scope="col">{t('manufacturers.colName' as never)}</th>
              <th scope="col">{t('manufacturers.colCountry' as never)}</th>
              <th scope="col">{t('manufacturers.colWebsite' as never)}</th>
              <th scope="col">{t('manufacturers.colBrands' as never)}</th>
              <th scope="col">{t('manufacturers.colModels' as never)}</th>
              <th scope="col">{t('manufacturers.colStatus' as never)}</th>
              <th scope="col">{t('common.actions' as never)}</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((row) => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td dir="ltr">{row.country_code ?? '—'}</td>
                <td dir="ltr" className="admin-cell-wrap">
                  {row.website ?? '—'}
                </td>
                <td>{row.brands}</td>
                <td>{row.models}</td>
                <td>
                  <span className="gap-badge" data-tone={row.is_active ? 'verified' : 'warning'}>
                    {row.is_active
                      ? t('manufacturers.active' as never)
                      : t('manufacturers.inactive' as never)}
                  </span>
                </td>
                <td>
                  <ConfirmGate
                    label={
                      row.is_active
                        ? t('manufacturers.deactivate' as never)
                        : t('manufacturers.activate' as never)
                    }
                    title={t(
                      `manufacturers.${row.is_active ? 'deactivate' : 'activate'}ConfirmTitle` as never,
                      { name: row.name } as never,
                    )}
                    body={t(
                      `manufacturers.${row.is_active ? 'deactivate' : 'activate'}ConfirmBody` as never,
                      { name: row.name, brands: row.brands, models: row.models } as never,
                    )}
                  >
                    <form action={companyStatusAction} className="admin-row-form">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="return_search" value={returnSearch(search)} />
                      <input type="hidden" name="id" value={row.id} />
                      <input
                        type="hidden"
                        name="is_active"
                        value={row.is_active ? 'false' : 'true'}
                      />
                      <ConfirmTick
                        label={t(
                          `manufacturers.${row.is_active ? 'deactivate' : 'activate'}ConfirmTick` as never,
                          { name: row.name } as never,
                        )}
                      />
                      <button className="gap-btn" type="submit">
                        {row.is_active
                          ? t('manufacturers.deactivate' as never)
                          : t('manufacturers.activate' as never)}
                      </button>
                    </form>
                  </ConfirmGate>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager
        label={t('common.pager' as never)}
        prevLabel={t('common.prev' as never)}
        nextLabel={t('common.next' as never)}
        search={search}
        page={page}
        total={data?.total ?? 0}
        tab="manufacturers"
      />
    </>
  );
}

// ---------------------------------------------------------------- images

interface ImageRow {
  id: string;
  storage_key: string;
  mime_type: string;
  byte_size: string;
  width: number | null;
  height: number | null;
  alt_text: string | null;
  display_status: string;
  licence: Licence | null;
}

export async function ImagesSection({ locale, search }: { locale: string; search: Search }) {
  const t = await getTranslations({ locale, namespace: 'admin' as never });
  const display = one(search, 'display');
  const q = one(search, 'q');
  const page = pageOf(search);
  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (display) query.set('display', display);
  if (q) query.set('search', q);
  const res = await apiWithAuth(`/admin/images?${query}`);
  const data = res.ok ? ((await res.json()) as { total: number; items: ImageRow[] }) : null;

  return (
    <>
      <h1>{t('images.title' as never)}</h1>
      <p className="admin-lede">{t('images.lede' as never)}</p>
      <form method="get" className="admin-toolbar">
        <input type="hidden" name="tab" value="images" />
        <label>
          {t('images.search' as never)}{' '}
          <input className="gap-input" name="q" type="search" defaultValue={q} />
        </label>
        <label>
          {t('images.filterDisplay' as never)}{' '}
          <select name="display" defaultValue={display}>
            <option value="">{t('images.allDisplay' as never)}</option>
            <option value="displayed">{t('images.displayed' as never)}</option>
            <option value="not_displayed">{t('images.notDisplayed' as never)}</option>
          </select>
        </label>
        <button className="gap-btn" type="submit">
          {t('common.apply' as never)}
        </button>
      </form>
      {!data ? (
        <p className="gap-alert" data-tone="error">
          {t('common.loadError' as never)}
        </p>
      ) : data.items.length === 0 ? (
        <p>{t('common.empty' as never)}</p>
      ) : (
        <table className="admin-table" tabIndex={0}>
          <thead>
            <tr>
              <th scope="col">{t('images.colFile' as never)}</th>
              <th scope="col">{t('images.colDimensions' as never)}</th>
              <th scope="col">{t('images.colLicence' as never)}</th>
              <th scope="col">{t('images.colDisplay' as never)}</th>
              <th scope="col">{t('common.actions' as never)}</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((row) => {
              const shown = row.display_status === 'displayed';
              return (
                <tr key={row.id}>
                  <td dir="ltr" className="admin-cell-wrap">
                    {row.alt_text ?? row.storage_key}
                  </td>
                  <td dir="ltr">{row.width && row.height ? `${row.width}×${row.height}` : '—'}</td>
                  <td>
                    <LicenceCell licence={row.licence} locale={locale} />
                  </td>
                  <td>
                    <span className="gap-badge" data-tone={shown ? 'verified' : 'neutral'}>
                      {shown ? t('images.displayed' as never) : t('images.notDisplayed' as never)}
                    </span>
                  </td>
                  <td>
                    <ConfirmGate
                      label={shown ? t('images.hide' as never) : t('images.show' as never)}
                      title={t(
                        `images.${shown ? 'hide' : 'show'}ConfirmTitle` as never,
                        { target: row.alt_text ?? row.storage_key } as never,
                      )}
                      body={t(
                        `images.${shown ? 'hide' : 'show'}ConfirmBody` as never,
                        { target: row.alt_text ?? row.storage_key } as never,
                      )}
                    >
                      <form action={imageDisplayAction} className="admin-row-form">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="return_search" value={returnSearch(search)} />
                        <input type="hidden" name="id" value={row.id} />
                        <input
                          type="hidden"
                          name="display_status"
                          value={shown ? 'not_displayed' : 'displayed'}
                        />
                        {shown ? null : (
                          <>
                            <label className="sr-only" htmlFor={`display-reason-${row.id}`}>
                              {t('images.reason' as never)}
                            </label>
                            <input
                              className="gap-input"
                              id={`display-reason-${row.id}`}
                              name="reason"
                              required
                              minLength={3}
                              maxLength={500}
                              placeholder={t('images.reasonHint' as never)}
                            />
                          </>
                        )}
                        <ConfirmTick
                          label={t(
                            `images.${shown ? 'hide' : 'show'}ConfirmTick` as never,
                            { target: row.alt_text ?? row.storage_key } as never,
                          )}
                        />
                        <button className="gap-btn" type="submit">
                          {shown ? t('images.hide' as never) : t('images.show' as never)}
                        </button>
                      </form>
                    </ConfirmGate>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <Pager
        label={t('common.pager' as never)}
        prevLabel={t('common.prev' as never)}
        nextLabel={t('common.next' as never)}
        search={search}
        page={page}
        total={data?.total ?? 0}
        tab="images"
      />
    </>
  );
}

// -------------------------------------------------------------------- 3D

interface Model3dRow {
  id: string;
  name: string;
  version: number;
  status: string;
  poly_count: number | null;
  vehicle: string | null;
  licence: Licence | null;
  assets: number;
}

export async function Models3dSection({ locale, search }: { locale: string; search: Search }) {
  const t = await getTranslations({ locale, namespace: 'admin' as never });
  const status = one(search, 'status');
  const q = one(search, 'q');
  const page = pageOf(search);
  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (status) query.set('status', status);
  if (q) query.set('search', q);
  const res = await apiWithAuth(`/admin/3d?${query}`);
  const data = res.ok ? ((await res.json()) as { total: number; items: Model3dRow[] }) : null;

  return (
    <>
      <h1>{t('models3d.title' as never)}</h1>
      <p className="admin-lede">{t('models3d.lede' as never)}</p>
      <form method="get" className="admin-toolbar">
        <input type="hidden" name="tab" value="3d" />
        <label>
          {t('models3d.search' as never)}{' '}
          <input className="gap-input" name="q" type="search" defaultValue={q} />
        </label>
        <label>
          {t('common.filterStatus' as never)}{' '}
          <select name="status" defaultValue={status}>
            <option value="">{t('common.allStatuses' as never)}</option>
            {['draft', 'in_review', 'published', 'archived'].map((value) => (
              <option key={value} value={value}>
                {t(`statuses.${value}` as never)}
              </option>
            ))}
          </select>
        </label>
        <button className="gap-btn" type="submit">
          {t('common.apply' as never)}
        </button>
      </form>
      {!data ? (
        <p className="gap-alert" data-tone="error">
          {t('common.loadError' as never)}
        </p>
      ) : data.items.length === 0 ? (
        <p>{t('common.empty' as never)}</p>
      ) : (
        <table className="admin-table" tabIndex={0}>
          <thead>
            <tr>
              <th scope="col">{t('models3d.colName' as never)}</th>
              <th scope="col">{t('models3d.colVehicle' as never)}</th>
              <th scope="col">{t('models3d.colVersion' as never)}</th>
              <th scope="col">{t('models3d.colStatus' as never)}</th>
              <th scope="col">{t('models3d.colPolygons' as never)}</th>
              <th scope="col">{t('models3d.colLicence' as never)}</th>
              <th scope="col">{t('models3d.colAssets' as never)}</th>
              <th scope="col">{t('common.actions' as never)}</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((row) => {
              const published = row.status === 'published';
              return (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td className="admin-cell-wrap">{row.vehicle ?? '—'}</td>
                  <td dir="ltr">{row.version}</td>
                  <td>
                    <span className="gap-badge" data-tone={published ? 'verified' : 'neutral'}>
                      {t(`statuses.${row.status}` as never)}
                    </span>
                  </td>
                  <td dir="ltr">{row.poly_count ?? '—'}</td>
                  <td>
                    <LicenceCell licence={row.licence} locale={locale} />
                  </td>
                  <td>{row.assets}</td>
                  <td>
                    <ConfirmGate
                      label={
                        published ? t('models3d.archive' as never) : t('models3d.publish' as never)
                      }
                      title={t(
                        `models3d.${published ? 'archive' : 'publish'}ConfirmTitle` as never,
                        { name: row.name, version: row.version } as never,
                      )}
                      body={t(
                        `models3d.${published ? 'archive' : 'publish'}ConfirmBody` as never,
                        {
                          name: row.name,
                          version: row.version,
                          vehicle: row.vehicle ?? '—',
                        } as never,
                      )}
                    >
                      <form action={modelStatusAction} className="admin-row-form">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="return_search" value={returnSearch(search)} />
                        <input type="hidden" name="id" value={row.id} />
                        <input
                          type="hidden"
                          name="status"
                          value={published ? 'archived' : 'published'}
                        />
                        <ConfirmTick
                          label={t(
                            `models3d.${published ? 'archive' : 'publish'}ConfirmTick` as never,
                            { name: row.name } as never,
                          )}
                        />
                        <button className="gap-btn" type="submit">
                          {published
                            ? t('models3d.archive' as never)
                            : t('models3d.publish' as never)}
                        </button>
                      </form>
                    </ConfirmGate>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <Pager
        label={t('common.pager' as never)}
        prevLabel={t('common.prev' as never)}
        nextLabel={t('common.next' as never)}
        search={search}
        page={page}
        total={data?.total ?? 0}
        tab="3d"
      />
    </>
  );
}
