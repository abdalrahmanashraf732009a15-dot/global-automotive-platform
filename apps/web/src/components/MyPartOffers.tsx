'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { photoDisplayUrl, uploadedPhotoRef } from '@/lib/photo-url';
import { formatPriceAmount } from '@/lib/money';
import { foldSearchText } from '@/lib/search-fold';
import { offerErrorKey, offerRefusalDetails } from '@/lib/offer-errors';
import { announceSessionLost, onSessionLost } from './session-state';
import { useConfirmDialog } from './ConfirmDialog';

interface MyOffer {
  id: string;
  status: string;
  market_name: string;
  manufacturer: string;
  part_model?: string | null;
  part_type_code?: string;
  part_type_name_ar?: string | null;
  part_type_name_en?: string | null;
  manufacturer_number?: string | null;
  oem_number?: string | null;
  alternate_numbers?: string[] | null;
  condition?: string | null;
  city?: string | null;
  last_confirmed_at?: string | null;
  price_amount: string;
  currency_code: string;
  completeness: number;
  review_note: string | null;
  expires_at: string | null;
  photos?: { kind: string; url: string }[];
}

type Action = 'submit' | 'confirm-availability' | 'sold';

/** A published offer past its 30 days is out of search already, sweep or not. */
export function isPastWindow(offer: Pick<MyOffer, 'status' | 'expires_at'>, now = Date.now()) {
  return (
    offer.status === 'published' &&
    offer.expires_at !== null &&
    new Date(offer.expires_at).getTime() <= now
  );
}

/** The dealer's own offers with the lifecycle actions: submit a draft (or an
 *  expired offer) for review, «لسه متوفرة» confirm availability (restarts
 *  the 30-day clock), and «اتباعت» mark sold (terminal, confirmed first).
 *  Every action reports back: a silent button is a broken button. */
export function MyPartOffers() {
  const t = useTranslations('partsMarket');
  const locale = useLocale();
  const { requestConfirm, dialog: confirmDialog } = useConfirmDialog();
  const [offers, setOffers] = useState<MyOffer[] | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'signed-out' | 'error' | 'ready'>(
    'loading',
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyPhoto, setBusyPhoto] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('expiry');
  const [page, setPage] = useState(1);
  /* Bumped on session loss so a load/action already in flight cannot
     resurrect this dealer's offers after they were cleared. */
  const sessionGen = useRef(0);

  /* The dealer's own offers are personal: sign-out or a lost session
     (here or in another tab) drops the list and lands on the sign-in
     state instead of leaving the offers on screen. */
  useEffect(
    () =>
      onSessionLost(() => {
        sessionGen.current++;
        setOffers(null);
        setNotice(null);
        setError(null);
        setBusyId(null);
        setBusyPhoto(null);
        setLoadState('signed-out');
      }),
    [],
  );

  const load = useCallback(async () => {
    const gen = sessionGen.current;
    try {
      const res = await fetch('/api/part-offers/my-offers');
      if (gen !== sessionGen.current) return;
      if (res.status === 401) {
        setOffers(null);
        setLoadState('signed-out');
        return;
      }
      if (!res.ok) {
        setLoadState('error');
        return;
      }
      const rows = (await res.json()) as MyOffer[];
      if (gen !== sessionGen.current) return;
      setOffers(rows);
      setLoadState('ready');
    } catch {
      if (gen === sessionGen.current) setLoadState('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(offer: MyOffer, action: Action) {
    if (action === 'sold' && !(await requestConfirm(t('soldConfirm')))) return;
    const gen = sessionGen.current;
    setBusyId(offer.id);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/part-offers/offer/${offer.id}/${action}`, {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (res.status === 401) {
        announceSessionLost();
        return;
      }
      if (!res.ok) {
        /* The API names what is missing (INCOMPLETE_OFFER details); a
           generic sign-in message sends the dealer hunting blind. */
        const { reasons: details, incomplete } = offerRefusalDetails(
          await res.json().catch(() => null),
        );
        setError(
          details.length
            ? `${incomplete ? `${t('incompleteOffer')}: ` : ''}${new Intl.ListFormat(locale).format(
                [...new Set(details.map((d) => t(`offerErrors.${offerErrorKey(d)}` as never)))],
              )}`
            : t('actionError'),
        );
        return;
      }
      if (gen !== sessionGen.current) return;
      if (action === 'submit') setNotice(t('submitted'));
      if (action === 'confirm-availability') setNotice(t('confirmDone'));
      if (action === 'sold') setNotice(t('soldDone'));
      await load();
    } catch {
      if (gen === sessionGen.current) setError(t('actionError'));
    } finally {
      setBusyId(null);
    }
  }

  /** حذف صورة من عرضي: deletes the uploaded file on the server (the API
   *  checks it is this dealer's photo and detaches it from the offer). */
  async function deletePhoto(url: string) {
    const ref = uploadedPhotoRef(url);
    if (!ref || busyPhoto) return;
    if (!(await requestConfirm(t('deletePhotoConfirm')))) return;
    const gen = sessionGen.current;
    setBusyPhoto(url);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(ref.proxyUrl, {
        method: 'DELETE',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (res.status === 401) {
        announceSessionLost();
        return;
      }
      if (!res.ok) throw new Error('delete');
      if (gen !== sessionGen.current) return;
      setNotice(t('photoDeleted'));
      await load();
    } catch {
      if (gen === sessionGen.current) setError(t('photoDeleteError'));
    } finally {
      setBusyPhoto(null);
    }
  }

  /* Loading, signed-out, failure and a genuinely empty list are four
     different answers; collapsing them into a missing section told a
     dealer with offers that they had none whenever the API hiccuped. */
  if (loadState !== 'ready' || !offers || offers.length === 0) {
    return (
      <section>
        {notice ? (
          <p role="status" aria-live="polite">
            {notice}
          </p>
        ) : null}
        {error ? (
          <p role="alert" aria-live="assertive">
            {error}
          </p>
        ) : null}
        {loadState === 'loading' ? (
          <p role="status" aria-busy="true">
            {t('myOffersLoading')}
          </p>
        ) : loadState === 'signed-out' ? (
          <p>
            {t('myOffersSignIn')}{' '}
            <Link className="btn ghost" href={`/${locale}/sign-in?next=/${locale}/parts/my-offers`}>
              {t('signIn')}
            </Link>
          </p>
        ) : loadState === 'error' ? (
          <p role="alert">
            {t('myOffersLoadError')}{' '}
            <button type="button" onClick={() => void load()}>
              {t('retry')}
            </button>
          </p>
        ) : (
          <p>{t('myOffersEmpty')}</p>
        )}
      </section>
    );
  }
  const statusLabel = (offer: MyOffer, expired: boolean) =>
    expired
      ? t('expiredLabel')
      : offer.status === 'draft'
        ? t('offerStatusDraft')
        : offer.status === 'in_review'
          ? t('offerStatusInReview')
          : offer.status === 'published'
            ? t('offerStatusPublished')
            : offer.status === 'sold'
              ? t('offerStatusSold')
              : offer.status === 'suspended'
                ? t('offerStatusSuspended')
                : offer.status;
  const now = Date.now();
  const expiringSoon = offers.filter(
    (o) =>
      o.status === 'published' &&
      o.expires_at !== null &&
      new Date(o.expires_at).getTime() > now &&
      new Date(o.expires_at).getTime() - now <= 7 * 24 * 60 * 60 * 1000,
  ).length;
  const stats: [string, number, string][] = [
    [t('statTotal'), offers.length, 'all'],
    [
      t('statPublished'),
      offers.filter((o) => o.status === 'published' && !isPastWindow(o)).length,
      'published',
    ],
    [t('statInReview'), offers.filter((o) => o.status === 'in_review').length, 'in_review'],
    [t('statDraft'), offers.filter((o) => o.status === 'draft').length, 'draft'],
    [t('statSold'), offers.filter((o) => o.status === 'sold').length, 'sold'],
    [t('statExpiringSoon'), expiringSoon, 'expiring'],
    [
      t('expiredLabel'),
      offers.filter((o) => o.status === 'expired' || isPastWindow(o)).length,
      'expired',
    ],
    [t('offerStatusSuspended'), offers.filter((o) => o.status === 'suspended').length, 'suspended'],
  ];
  const needle = foldSearchText(search);
  const visibleOffers = offers
    .filter((offer) => {
      if (statusFilter === 'expiring') {
        if (!(
          offer.status === 'published' &&
          offer.expires_at !== null &&
          new Date(offer.expires_at).getTime() > now &&
          new Date(offer.expires_at).getTime() - now <= 7 * 24 * 60 * 60 * 1000
        ))
          return false;
      } else if (statusFilter === 'expired') {
        if (!(offer.status === 'expired' || isPastWindow(offer))) return false;
      } else if (statusFilter !== 'all' && !(offer.status === statusFilter && !isPastWindow(offer)))
        return false;
      if (!needle) return true;
      /* Every word may live in a different field («بوجيهات بوش»), and the
         condition is searched by its displayed label, not the raw enum. */
      const haystack = foldSearchText(
        [
          offer.market_name,
          offer.part_type_name_ar,
          offer.part_type_name_en,
          offer.manufacturer,
          offer.part_model,
          offer.manufacturer_number,
          offer.oem_number,
          ...(offer.alternate_numbers ?? []),
          offer.city,
          offer.condition,
          offer.condition === 'used' ? t('used') : offer.condition ? t('new') : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
      return needle.split(/\s+/).every((word) => haystack.includes(word));
    })
    .sort((a, b) => {
      if (sort === 'completeness') return b.completeness - a.completeness;
      if (sort === 'price-low' || sort === 'price-high') {
        /* Amounts in different currencies are not comparable numbers:
           group by currency first, then order inside each group. */
        const byCurrency = a.currency_code.localeCompare(b.currency_code);
        if (byCurrency) return byCurrency;
        return sort === 'price-low'
          ? Number(a.price_amount) - Number(b.price_amount)
          : Number(b.price_amount) - Number(a.price_amount);
      }
      const ax = a.expires_at ? new Date(a.expires_at).getTime() : Number.POSITIVE_INFINITY;
      const bx = b.expires_at ? new Date(b.expires_at).getTime() : Number.POSITIVE_INFINITY;
      return ax - bx;
    });
  const expiringOffers = offers.filter(
    (o) =>
      o.status === 'published' &&
      o.expires_at !== null &&
      new Date(o.expires_at).getTime() > now &&
      new Date(o.expires_at).getTime() - now <= 7 * 24 * 60 * 60 * 1000,
  );
  const PAGE_SIZE = 6;
  const pageCount = Math.max(1, Math.ceil(visibleOffers.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pagedOffers = visibleOffers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  function exportCsv() {
    const esc = (v: unknown) => {
      const text = String(v ?? '');
      /* Dealer-written names reach a spreadsheet: a leading =, +, - or @
         (after blanks) would execute as a formula on open. */
      const safe = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const rows = [
      [
        'id',
        'market_name',
        'manufacturer',
        'part_model',
        'status',
        'price_amount',
        'currency_code',
        'completeness',
        'expires_at',
      ],
      ...visibleOffers.map((o) => [
        o.id,
        o.market_name,
        o.manufacturer,
        o.part_model ?? '',
        o.status,
        o.price_amount,
        o.currency_code,
        o.completeness,
        o.expires_at ?? '',
      ]),
    ];
    const blob = new Blob(['\ufeff' + rows.map((r) => r.map(esc).join(',')).join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my-offers.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <section className="market-card market-my-offers">
      <h2>{t('myOffers')}</h2>
      <div className="market-stat-grid">
        {stats.map(([label, value, filter]) => (
          <button
            type="button"
            className="market-stat-card"
            key={label}
            aria-pressed={statusFilter === filter}
            onClick={() => {
              setStatusFilter(filter);
              setPage(1);
            }}
          >
            <strong>{value}</strong>
            <span>{label}</span>
          </button>
        ))}
      </div>
      {expiringOffers.length ? (
        <div className="market-expiry-alerts" role="region" aria-label={t('expiryAlerts')}>
          <h3>{t('expiryAlerts')}</h3>
          <ul>
            {expiringOffers.map((offer) => (
              <li key={offer.id}>
                {offer.market_name} · {offer.manufacturer} ·{' '}
                {t('daysLeft', {
                  days: Math.max(
                    0,
                    Math.ceil((new Date(offer.expires_at!).getTime() - now) / 86400000),
                  ),
                })}{' '}
                <button
                  type="button"
                  disabled={busyId === offer.id}
                  onClick={() => act(offer, 'confirm-availability')}
                >
                  {busyId === offer.id ? t('actionBusy') : t('confirmAvailability')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {notice ? (
        <p role="status" aria-live="polite">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" aria-live="assertive">
          {error}
        </p>
      ) : null}
      <label className="market-filter">
        {t('myOffersFilter')}
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">{t('allOffers')}</option>
          <option value="draft">{t('offerStatusDraft')}</option>
          <option value="in_review">{t('offerStatusInReview')}</option>
          <option value="published">{t('offerStatusPublished')}</option>
          <option value="sold">{t('offerStatusSold')}</option>
          <option value="suspended">{t('offerStatusSuspended')}</option>
          <option value="expired">{t('offerStatusExpired')}</option>
          <option value="expiring">{t('statExpiringSoon')}</option>
        </select>
      </label>
      <label className="market-filter">
        {t('myOffersSearch')}
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </label>
      <label className="market-filter">
        {t('myOffersSort')}
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
        >
          <option value="expiry">{t('sortExpiry')}</option>
          <option value="completeness">{t('sortCompleteness')}</option>
          <option value="price-low">{t('sortPriceLow')}</option>
          <option value="price-high">{t('sortPriceHigh')}</option>
        </select>
      </label>
      <button
        type="button"
        className="btn"
        onClick={exportCsv}
        disabled={visibleOffers.length === 0}
      >
        {t('exportCsv')}
      </button>
      {visibleOffers.length === 0 ? <p>{t('myOffersNoMatch')}</p> : null}
      <ul className="market-offer-list">
        {pagedOffers.map((offer) => {
          const pastWindow = isPastWindow(offer);
          const expired = offer.status === 'expired' || pastWindow;
          const busy = busyId === offer.id;
          return (
            <li className="market-offer-card" key={offer.id}>
              <strong>{offer.market_name}</strong> · {offer.manufacturer}
              {offer.part_model ? ` · ${offer.part_model}` : ''}
              {offer.condition ? ` · ${offer.condition === 'used' ? t('used') : t('new')}` : ''}
              {offer.city ? ` · ${offer.city}` : ''} ·{' '}
              {formatPriceAmount(offer.price_amount, locale)}{' '}
              {offer.currency_code === 'EGP' ? t('currencyEgp') : offer.currency_code} ·{' '}
              {statusLabel(offer, expired)} · {t('completeness', { score: offer.completeness })}
              <span
                className="market-progress"
                role="progressbar"
                aria-valuenow={Math.max(0, Math.min(100, offer.completeness))}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t('completeness', { score: offer.completeness })}
              >
                <span style={{ width: `${Math.max(0, Math.min(100, offer.completeness))}%` }} />
              </span>
              {offer.status === 'published' && offer.expires_at && !expired ? (
                <>
                  <span className="market-days-left">
                    {t('daysLeft', {
                      days: Math.max(
                        0,
                        Math.ceil((new Date(offer.expires_at).getTime() - now) / 86400000),
                      ),
                    })}
                  </span>
                  <span
                    className="market-expiry-progress"
                    role="progressbar"
                    aria-valuenow={Math.max(
                      0,
                      Math.min(
                        30,
                        Math.ceil((new Date(offer.expires_at).getTime() - now) / 86400000),
                      ),
                    )}
                    aria-valuemin={0}
                    aria-valuemax={30}
                    aria-label={t('daysLeft', {
                      days: Math.max(
                        0,
                        Math.ceil((new Date(offer.expires_at).getTime() - now) / 86400000),
                      ),
                    })}
                  >
                    <span
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(
                            100,
                            ((new Date(offer.expires_at).getTime() - now) / (30 * 86400000)) * 100,
                          ),
                        )}%`,
                      }}
                    />
                  </span>
                </>
              ) : null}
              {offer.status === 'published' && offer.expires_at && !expired
                ? ` · ${t('expires', { date: new Date(offer.expires_at).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB') })}`
                : ''}
              {offer.last_confirmed_at
                ? ` · ${t('lastConfirmed', { date: new Date(offer.last_confirmed_at).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB') })}`
                : ''}
              {offer.review_note ? ` · ${offer.review_note}` : ''}
              {offer.photos?.length ? (
                <span>
                  {offer.photos.map((photo) => (
                    <span key={photo.url}>
                      <img
                        src={photoDisplayUrl(photo.url)}
                        alt={t(
                          (
                            {
                              full: 'photoFull',
                              label: 'photoLabel',
                              mounting: 'photoMounting',
                              defect: 'photoDefect',
                              other: 'photoOther',
                            } as const
                          )[photo.kind as 'full'] ?? 'photoOther',
                        )}
                        width={48}
                        height={48}
                        loading="lazy"
                      />
                      {uploadedPhotoRef(photo.url) && offer.status !== 'published' ? (
                        <button
                          type="button"
                          disabled={busyPhoto === photo.url}
                          onClick={() => void deletePhoto(photo.url)}
                        >
                          {busyPhoto === photo.url ? t('actionBusy') : t('deletePhoto')}
                        </button>
                      ) : null}
                    </span>
                  ))}
                </span>
              ) : null}
              {offer.status === 'published' && !pastWindow ? (
                <Link className="btn ghost" href={`/${locale}/parts/offers/${offer.id}`}>
                  {t('viewOffer')}
                </Link>
              ) : null}
              {offer.status === 'suspended' ? (
                <button type="button" disabled={busy} onClick={() => act(offer, 'submit')}>
                  {busy ? t('actionBusy') : t('reviewAgain')}
                </button>
              ) : null}
              {offer.status === 'draft' ? (
                <button type="button" disabled={busy} onClick={() => act(offer, 'submit')}>
                  {busy ? t('actionBusy') : t('submitReview')}
                </button>
              ) : null}
              {expired ? (
                <>
                  <button type="button" disabled={busy} onClick={() => act(offer, 'submit')}>
                    {busy ? t('actionBusy') : t('reviewAgain')}
                  </button>
                  <button type="button" disabled={busy} onClick={() => act(offer, 'sold')}>
                    {busy ? t('actionBusy') : t('markSold')}
                  </button>
                </>
              ) : null}
              {offer.status === 'published' && !pastWindow ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => act(offer, 'confirm-availability')}
                  >
                    {busy ? t('actionBusy') : t('confirmAvailability')}
                  </button>
                  <button type="button" disabled={busy} onClick={() => act(offer, 'sold')}>
                    {busy ? t('actionBusy') : t('markSold')}
                  </button>
                </>
              ) : null}
            </li>
          );
        })}
      </ul>
      {visibleOffers.length > PAGE_SIZE ? (
        <nav className="part-pager" aria-label={t('myOffers')}>
          <button
            type="button"
            className="btn ghost"
            disabled={safePage <= 1}
            onClick={() => setPage(safePage - 1)}
          >
            {t('myOffersPrevPage')}
          </button>
          <span className="part-pager-status">
            {t('myOffersShowing', {
              from: (safePage - 1) * PAGE_SIZE + 1,
              to: Math.min(safePage * PAGE_SIZE, visibleOffers.length),
              total: visibleOffers.length,
            })}
          </span>
          <button
            type="button"
            className="btn ghost"
            disabled={safePage >= pageCount}
            onClick={() => setPage(safePage + 1)}
          >
            {t('myOffersNextPage')}
          </button>
        </nav>
      ) : null}
      {confirmDialog}
    </section>
  );
}
