'use client';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Alert, Badge, Button, Modal, Skeleton, TextField } from '@gap/ui';
import { photoDisplayUrl, uploadedPhotoRef } from '@/lib/photo-url';
import { onSessionLost } from '@/components/session-state';
import { useConfirmDialog } from '@/components/ConfirmDialog';

/**
 * واجهة إدارة قطع — the parts admin queue.
 *
 * Reads GET /admin/part-offers/review-queue (through the /api/admin proxy)
 * filtered by offer state and explicit compatibility trust, shows one
 * offer's detail + decision log (audit_logs via /:id/detail and /:id/audit),
 * and records approve / reject / suspend through POST /:id/review — reject
 * and suspend need a written reason, approving may confirm the OEM number
 * was checked on the part. Dealers awaiting approval are approved/suspended
 * in the same place, since an unapproved dealer's offer cannot publish.
 * An admin can also delete an uploaded offer photo file (حذف ملفات); the
 * API checks the role and detaches the photo row.
 *
 * Part names are the market names dealers write (بوجيهات، تيل فرامل…) and a
 * sold offer reads «اتباعت», exactly as the dealer's own button says.
 */

interface OfferPhoto {
  kind: string;
  url: string;
}

interface QueueOffer {
  id: string;
  status: string;
  condition: string;
  quantity: number;
  price_amount: string;
  currency_code: string;
  city: string;
  completeness: number;
  stricter_review: boolean;
  review_note: string | null;
  expires_at: string | null;
  created_at: string;
  part_type_code: string;
  market_name: string;
  manufacturer: string;
  part_model: string | null;
  manufacturer_number: string | null;
  oem_number: string | null;
  no_visible_number: boolean;
  dealer_name: string;
  dealer_status: string;
  trustLevel: 'oem' | 'reviewed' | 'dealer_claim' | 'none';
  unreviewed_fitment_count?: string;
  documented_unreviewed_fitment_count?: string;
  photo_count: string;
  photos: OfferPhoto[];
}

interface Fitment {
  id: string;
  car_brand: string;
  car_model: string;
  year_from: number | null;
  year_to: number | null;
  generation: string | null;
  engine: string | null;
  trim: string | null;
  mounting_position: string | null;
  is_exclusion: boolean;
  trust_level: string;
  source_note?: string | null;
  created_by_user_id?: string | null;
  source_note_by_user_id?: string | null;
}

interface AuditRow {
  id: string;
  actor_user_id: string | null;
  action: string;
  changes: { before?: string; after?: string; note?: string | null } | null;
  created_at: string;
}

interface OfferDetail {
  offer: Record<string, unknown> & {
    alternate_numbers?: string[] | null;
    description?: string | null;
    notes?: string | null;
    other_fitments?: string | null;
    guided_fields?: Record<string, string> | null;
    country_of_origin?: string | null;
    warranty?: string | null;
    delivery_note?: string | null;
  };
  fitments: Fitment[];
  photos: OfferPhoto[];
}

interface Dealer {
  id: string;
  slug: string | null;
  display_name: string;
  city: string | null;
  phone: string | null;
  description?: string | null;
  address?: string | null;
  status: string;
  created_at: string;
  active_penalty_level?: 'suspend' | 'ban' | null;
}

type ReviewAction = 'approve' | 'reject' | 'suspend';

const STATUSES = ['draft', 'in_review', 'published', 'sold', 'suspended', 'expired'] as const;
const TRUSTS = ['oem', 'reviewed', 'dealer_claim'] as const;

/** Which review decisions each state allows (mirrors OFFER_TRANSITIONS). */
function actionsFor(status: string): ReviewAction[] {
  if (status === 'in_review') return ['approve', 'reject', 'suspend'];
  if (status === 'published') return ['suspend'];
  return [];
}

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`/api/admin/${path}`, {
    ...init,
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  });
}

export function PartsAdmin({
  types,
}: {
  types: { code: string; nameAr: string; nameEn: string }[];
}) {
  const t = useTranslations('admin.parts' as never);
  const tc = useTranslations('admin.common' as never);
  const locale = useLocale();
  const { requestConfirm, dialog: confirmDialog } = useConfirmDialog();
  const [status, setStatus] = useState('in_review');
  const [trust, setTrust] = useState('');
  const [search, setSearch] = useState('');
  const [stricterOnly, setStricterOnly] = useState(false);
  const [offers, setOffers] = useState<QueueOffer[] | null>(null);
  const [dealers, setDealers] = useState<Dealer[] | null>(null);
  /* The dealers queue fails on its own: its error stands where the dealers
     would, instead of an empty list claiming no dealer is waiting. */
  const [dealersError, setDealersError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<'load' | 'forbidden' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  /* `audit: null` is a failed audit read, kept apart from an empty log. */
  const [details, setDetails] = useState<
    Record<string, { detail: OfferDetail; audit: AuditRow[] | null }>
  >({});
  const [detailError, setDetailError] = useState<string | null>(null);
  const [action, setAction] = useState<{ offer: QueueOffer; kind: ReviewAction } | null>(null);
  const [reason, setReason] = useState('');
  const [oemChecked, setOemChecked] = useState(false);
  const [externalPhotosChecked, setExternalPhotosChecked] = useState(false);
  const [fitmentSelection, setFitmentSelection] = useState<
    Record<string, { reviewed: boolean; oem: boolean }>
  >({});
  const [selectionOfferId, setSelectionOfferId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyPhoto, setBusyPhoto] = useState<string | null>(null);
  const [busyDealer, setBusyDealer] = useState<string | null>(null);
  /* Filter changes fire a load each; only the newest answer may land. */
  const loadSeq = useRef(0);
  const detailSeq = useRef(0);

  /* Queue/dealer rows name people: sign-out or a lost session (here or
     in another tab) clears both queues, any open detail/action, and
     lands on the forbidden state. Bumping both sequence guards keeps an
     in-flight load/detail from resurrecting them; status/trust stay
     untouched so the load effect does not refire and flash the queue. */
  useEffect(
    () =>
      onSessionLost(() => {
        loadSeq.current++;
        detailSeq.current++;
        setOffers(null);
        setDealers(null);
        setDealersError(false);
        setLoading(false);
        setNotice(null);
        setOpenId(null);
        setDetails({});
        setDetailError(null);
        setAction(null);
        setReason('');
        setOemChecked(false);
        setExternalPhotosChecked(false);
        setFitmentSelection({});
        setSelectionOfferId(null);
        setActionError(null);
        setBusy(false);
        setBusyPhoto(null);
        setBusyDealer(null);
        setSearch('');
        setError('forbidden');
      }),
    [],
  );

  const typeName = useCallback(
    (code: string) => {
      const found = types.find((x) => x.code === code);
      if (!found) return code;
      return locale === 'ar' ? found.nameAr : found.nameEn;
    },
    [types, locale],
  );

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    setError(null);
    setLoading(true);
    const q = new URLSearchParams({ status });
    if (trust) q.set('trust', trust);
    try {
      /* Settled apart: a dealers failure must not blank the offers queue,
         and an offers failure must not be read as an empty dealers list. */
      const [queue, dealersAnswer] = await Promise.allSettled([
        api(`part-offers/review-queue?${q}`),
        api('part-offers/dealers/queue'),
      ]);
      if (seq !== loadSeq.current) return;
      const denied = (answer: PromiseSettledResult<Response>) =>
        answer.status === 'fulfilled' &&
        (answer.value.status === 401 || answer.value.status === 403);
      if (denied(queue) || denied(dealersAnswer)) return setError('forbidden');
      if (queue.status === 'rejected' || !queue.value.ok) return setError('load');
      const offersBody = (await queue.value.json()) as QueueOffer[];
      if (seq !== loadSeq.current) return;
      setOffers(offersBody);
      if (dealersAnswer.status === 'fulfilled' && dealersAnswer.value.ok) {
        const dealersBody = (await dealersAnswer.value.json()) as Dealer[];
        if (seq !== loadSeq.current) return;
        setDealers(dealersBody);
        setDealersError(false);
      } else {
        setDealersError(true);
      }
    } catch {
      if (seq === loadSeq.current) setError('load');
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [status, trust]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (offers ?? []).filter((o) => {
      if (stricterOnly && !o.stricter_review) return false;
      if (!needle) return true;
      return [o.market_name, o.manufacturer, o.dealer_name, o.manufacturer_number, o.oem_number]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(needle));
    });
  }, [offers, search, stricterOnly]);

  async function toggleDetail(offer: QueueOffer, force = false) {
    if (openId === offer.id && !force) return setOpenId(null);
    const seq = ++detailSeq.current;
    setOpenId(offer.id);
    setDetailError(null);
    if (details[offer.id] && !force) return;
    try {
      /* Settled apart: a failed audit read is its own error with a retry,
         never an empty log claiming no decision was recorded. */
      const [detailAnswer, auditAnswer] = await Promise.allSettled([
        api(`part-offers/${offer.id}/detail`),
        api(`part-offers/${offer.id}/audit`),
      ]);
      if (seq !== detailSeq.current) return;
      const denied = (answer: PromiseSettledResult<Response>) =>
        answer.status === 'fulfilled' &&
        (answer.value.status === 401 || answer.value.status === 403);
      if (denied(detailAnswer) || denied(auditAnswer)) return setError('forbidden');
      if (detailAnswer.status === 'rejected' || !detailAnswer.value.ok) throw new Error('detail');
      const detail = (await detailAnswer.value.json()) as OfferDetail;
      let audit: AuditRow[] | null = null;
      if (auditAnswer.status === 'fulfilled' && auditAnswer.value.ok) {
        audit = (await auditAnswer.value.json().catch(() => null)) as AuditRow[] | null;
      }
      if (seq !== detailSeq.current) return;
      setDetails((prev) => ({ ...prev, [offer.id]: { detail, audit } }));
    } catch {
      if (seq === detailSeq.current) setDetailError(t('errors.detail' as never));
    }
  }

  async function applyReview() {
    if (!action || busy) return;
    if (action.kind !== 'approve' && reason.trim().length < 3) {
      setActionError(t('errors.reason' as never));
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const res = await api(`part-offers/${action.offer.id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          action: action.kind,
          note: reason.trim() || undefined,
          oemChecked: action.kind === 'approve' ? oemChecked : undefined,
          externalPhotosChecked: action.kind === 'approve' ? externalPhotosChecked : undefined,
          reviewedFitmentIds:
            action.kind === 'approve' && selectionOfferId === action.offer.id
              ? Object.entries(fitmentSelection)
                  .filter(([, v]) => v.reviewed)
                  .map(([id]) => id)
              : undefined,
          oemFitmentIds:
            action.kind === 'approve' && selectionOfferId === action.offer.id
              ? Object.entries(fitmentSelection)
                  .filter(([, v]) => v.reviewed && v.oem)
                  .map(([id]) => id)
              : undefined,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        setActionError(
          body.message?.includes('dealer is not approved')
            ? t('errors.dealerNotApproved' as never)
            : body.message?.includes('reason is required')
              ? t('errors.reason' as never)
              : t('errors.save' as never),
        );
        return;
      }
      setAction(null);
      setReason('');
      setOemChecked(false);
      setExternalPhotosChecked(false);
      setFitmentSelection({});
      setSelectionOfferId(null);
      setDetails((prev) => {
        const next = { ...prev };
        delete next[action.offer.id];
        return next;
      });
      setNotice(t('actionDone' as never));
      await load();
    } catch {
      setActionError(t('errors.save' as never));
    } finally {
      setBusy(false);
    }
  }

  async function reviewDealer(dealer: Dealer, kind: 'approve' | 'suspend' | 'reinstate') {
    const confirmText = t(
      (kind === 'approve'
        ? 'dealerApproveConfirmNamed'
        : kind === 'reinstate'
          ? 'dealerReinstateConfirmNamed'
          : 'dealerSuspendConfirmNamed') as never,
      { dealer: dealer.display_name } as never,
    );
    if (!(await requestConfirm(confirmText))) return;
    setBusyDealer(dealer.id);
    setNotice(null);
    try {
      const res = await api(`part-offers/dealers/${dealer.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ action: kind }),
      });
      if (!res.ok) throw new Error('dealer');
      setNotice(t('actionDone' as never));
      await load();
    } catch {
      setNotice(t('errors.save' as never));
    } finally {
      setBusyDealer(null);
    }
  }

  async function deletePhoto(offer: QueueOffer, photo: OfferPhoto) {
    const offerId = offer.id;
    const ref = uploadedPhotoRef(photo.url);
    if (!ref || busyPhoto) return;
    if (
      !(await requestConfirm(
        t(
          'deletePhotoConfirmNamed' as never,
          { offer: offer.market_name, dealer: offer.dealer_name, kind: photo.kind } as never,
        ),
      ))
    )
      return;
    setBusyPhoto(photo.url);
    setNotice(null);
    try {
      const res = await fetch(ref.proxyUrl, {
        method: 'DELETE',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (!res.ok) throw new Error('photo');
      setDetails((prev) => {
        const entry = prev[offerId];
        if (!entry) return prev;
        return {
          ...prev,
          [offerId]: {
            ...entry,
            detail: {
              ...entry.detail,
              photos: entry.detail.photos.filter((p) => p.url !== photo.url),
            },
          },
        };
      });
      setNotice(t('photoDeleted' as never));
      await load();
    } catch {
      setNotice(t('errors.photoDelete' as never));
    } finally {
      setBusyPhoto(null);
    }
  }

  if (error === 'forbidden') return <Alert tone="error">{t('errors.forbidden' as never)}</Alert>;
  if (error === 'load')
    return (
      <Alert tone="error">
        {t('errors.load' as never)}{' '}
        <Button variant="secondary" onClick={() => void load()}>
          {t('retry' as never)}
        </Button>
      </Alert>
    );
  if (!offers) return <Skeleton lines={5} label={t('loading' as never)} />;

  const statusBadge = (s: string) => (
    <Badge tone={s === 'published' ? 'verified' : s === 'in_review' ? 'warning' : 'neutral'}>
      {t(`status.${s}` as never)}
    </Badge>
  );
  const trustBadge = (level: string) => (
    <Badge tone={level === 'oem' ? 'verified' : level === 'reviewed' ? 'neutral' : 'warning'}>
      {t(`trust.${level}` as never)}
    </Badge>
  );

  return (
    <>
      <p>{t('lead' as never)}</p>
      {notice ? (
        <p role="status" aria-live="polite">
          {notice}
        </p>
      ) : null}
      <div className="admin-toolbar">
        <label>
          {t('filterStatus' as never)}{' '}
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">{t('allStatuses' as never)}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`status.${s}` as never)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('filterTrust' as never)}{' '}
          <select value={trust} onChange={(e) => setTrust(e.target.value)}>
            <option value="">{t('allTrust' as never)}</option>
            {TRUSTS.map((level) => (
              <option key={level} value={level}>
                {t(`trust.${level}` as never)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('filterSearch' as never)}{' '}
          <input
            type="search"
            value={search}
            placeholder={t('searchPlaceholder' as never)}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={stricterOnly}
            onChange={(e) => setStricterOnly(e.target.checked)}
          />{' '}
          {t('stricterOnly' as never)}
        </label>
      </div>
      {loading ? (
        <p role="status" aria-live="polite">
          {t('loading' as never)}
        </p>
      ) : null}
      <p>{t('count' as never, { count: visible.length } as never)}</p>
      {visible.length === 0 ? (
        <p>{t('empty' as never)}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t('colPart' as never)}</th>
              <th>{t('colDealer' as never)}</th>
              <th>{t('colAmount' as never)}</th>
              <th>{t('colStatus' as never)}</th>
              <th>{t('colTrust' as never)}</th>
              <th>{t('colCreated' as never)}</th>
              <th>{t('colActions' as never)}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((o) => {
              const entry = details[o.id];
              return (
                <Fragment key={o.id}>
                  <tr>
                    <td>
                      {o.photos[0] ? (
                        <img
                          src={photoDisplayUrl(o.photos[0].url)}
                          alt=""
                          width={48}
                          height={48}
                          loading="lazy"
                        />
                      ) : null}{' '}
                      <strong>{o.market_name}</strong> · {typeName(o.part_type_code)} ·{' '}
                      {o.manufacturer}
                      {o.part_model ? ` ${o.part_model}` : ''}
                      {o.manufacturer_number ? (
                        <>
                          {' · '}
                          <span dir="ltr">{o.manufacturer_number}</span>
                        </>
                      ) : null}
                      {o.no_visible_number ? (
                        <>
                          {' '}
                          <Badge tone="warning">{t('noVisibleNumber' as never)}</Badge>
                        </>
                      ) : null}
                      {o.stricter_review ? (
                        <>
                          {' '}
                          <Badge tone="warning">{t('stricter' as never)}</Badge>
                        </>
                      ) : null}
                      <br />
                      {t('completeness' as never, { score: o.completeness } as never)} ·{' '}
                      {t('photoCount' as never, { count: Number(o.photo_count) } as never)} ·{' '}
                      {o.condition === 'used'
                        ? t('conditionUsed' as never)
                        : t('conditionNew' as never)}{' '}
                      · {o.city}
                    </td>
                    <td>
                      {o.dealer_name}
                      <br />
                      <Badge tone={o.dealer_status === 'approved' ? 'verified' : 'warning'}>
                        {t(`dealerStatus.${o.dealer_status}` as never)}
                      </Badge>
                    </td>
                    <td>
                      {o.price_amount} {o.currency_code}
                    </td>
                    <td>{statusBadge(o.status)}</td>
                    <td>{trustBadge(o.trustLevel)}</td>
                    <td>{new Date(o.created_at).toLocaleDateString(locale)}</td>
                    <td>
                      <Button variant="secondary" onClick={() => void toggleDetail(o)}>
                        {openId === o.id ? t('hideDetails' as never) : t('details' as never)}
                      </Button>
                      {actionsFor(o.status).map((kind) => (
                        <Button
                          key={kind}
                          variant={kind === 'approve' ? 'primary' : 'secondary'}
                          onClick={() => {
                            setAction({ offer: o, kind });
                            setReason('');
                            setOemChecked(false);
                            setExternalPhotosChecked(false);
                            if (selectionOfferId !== o.id) {
                              setFitmentSelection({});
                              setSelectionOfferId(o.id);
                            }
                            setActionError(null);
                          }}
                        >
                          {t(`action.${kind}` as never)}
                        </Button>
                      ))}
                    </td>
                  </tr>
                  {openId === o.id ? (
                    <tr>
                      <td colSpan={7}>
                        {detailError ? <Alert tone="error">{detailError}</Alert> : null}
                        {!entry && !detailError ? (
                          <p role="status">{t('detailLoading' as never)}</p>
                        ) : null}
                        {entry ? (
                          <div>
                            <p>
                              {t('manufacturer' as never)}: {o.manufacturer}
                              {o.oem_number ? (
                                <>
                                  {' · '}
                                  {t('oemNumber' as never)}: <span dir="ltr">{o.oem_number}</span>
                                </>
                              ) : null}
                              {' · '}
                              {t('quantity' as never)}: {o.quantity}
                              {o.expires_at ? (
                                <>
                                  {' · '}
                                  {t(
                                    'expires' as never,
                                    {
                                      date: new Date(o.expires_at).toLocaleDateString(locale),
                                    } as never,
                                  )}
                                </>
                              ) : null}
                              {o.review_note ? (
                                <>
                                  {' · '}
                                  {t('reviewNote' as never)}: {o.review_note}
                                </>
                              ) : null}
                            </p>
                            <dl>
                              {entry.detail.offer.alternate_numbers?.length ? (
                                <>
                                  <dt>{t('alternateNumbers' as never)}</dt>
                                  <dd dir="ltr">
                                    {entry.detail.offer.alternate_numbers.join(', ')}
                                  </dd>
                                </>
                              ) : null}
                              {entry.detail.offer.description ? (
                                <>
                                  <dt>{t('description' as never)}</dt>
                                  <dd dir="auto">{entry.detail.offer.description}</dd>
                                </>
                              ) : null}
                              {entry.detail.offer.notes ? (
                                <>
                                  <dt>{t('notes' as never)}</dt>
                                  <dd dir="auto">{entry.detail.offer.notes}</dd>
                                </>
                              ) : null}
                              {entry.detail.offer.other_fitments ? (
                                <>
                                  <dt>{t('otherFitments' as never)}</dt>
                                  <dd dir="auto">
                                    {entry.detail.offer.other_fitments} (
                                    {t('unreviewedFitment' as never)})
                                  </dd>
                                </>
                              ) : null}
                              {entry.detail.offer.country_of_origin ? (
                                <>
                                  <dt>
                                    {t('countryOfOrigin' as never)} (
                                    {t('unreviewedFitment' as never)})
                                  </dt>
                                  <dd dir="auto">{entry.detail.offer.country_of_origin}</dd>
                                </>
                              ) : null}
                              {entry.detail.offer.warranty ? (
                                <>
                                  <dt>
                                    {t('warranty' as never)} ({t('unreviewedFitment' as never)})
                                  </dt>
                                  <dd dir="auto">{entry.detail.offer.warranty}</dd>
                                </>
                              ) : null}
                              {entry.detail.offer.delivery_note ? (
                                <>
                                  <dt>
                                    {t('deliveryNote' as never)} ({t('unreviewedFitment' as never)})
                                  </dt>
                                  <dd dir="auto">{entry.detail.offer.delivery_note}</dd>
                                </>
                              ) : null}
                              {entry.detail.offer.guided_fields &&
                              Object.keys(entry.detail.offer.guided_fields).length ? (
                                <>
                                  <dt>{t('guidedFields' as never)}</dt>
                                  <dd dir="auto">
                                    {Object.entries(entry.detail.offer.guided_fields)
                                      .map(([k, v]) => `${k}: ${v}`)
                                      .join(' · ')}
                                  </dd>
                                </>
                              ) : null}
                            </dl>
                            <h3>{t('fitments' as never)}</h3>
                            <ul>
                              {entry.detail.fitments.map((f, i) => (
                                <li key={i}>
                                  {f.car_brand} {f.car_model}
                                  {f.year_from || f.year_to
                                    ? ` ${f.year_from ?? ''}–${f.year_to ?? ''}`
                                    : ''}
                                  {f.generation ? ` · ${f.generation}` : ''}
                                  {f.engine ? ` · ${f.engine}` : ''}
                                  {f.trim ? ` · ${f.trim}` : ''}
                                  {f.mounting_position ? ` · ${f.mounting_position}` : ''}{' '}
                                  {trustBadge(f.trust_level)}
                                  {f.is_exclusion ? (
                                    <>
                                      {' '}
                                      <Badge tone="warning">{t('exclusion' as never)}</Badge>
                                    </>
                                  ) : null}
                                  {f.source_note ? (
                                    <>
                                      {' · '}
                                      {t('fitmentSource' as never)}:{' '}
                                      <span dir="auto">{f.source_note}</span>
                                    </>
                                  ) : null}
                                  {o.status === 'in_review' &&
                                  f.trust_level === 'dealer_claim' &&
                                  f.source_note &&
                                  f.created_by_user_id &&
                                  f.source_note_by_user_id ? (
                                    <>
                                      {' '}
                                      <label>
                                        <input
                                          type="checkbox"
                                          checked={Boolean(fitmentSelection[f.id]?.reviewed)}
                                          onChange={(e) => {
                                            setSelectionOfferId(o.id);
                                            setFitmentSelection((prev) => ({
                                              /* A selection belongs to one offer:
                                                 ticking in another offer must not
                                                 carry the previous offer's ids
                                                 into this approval. */
                                              ...(selectionOfferId === o.id ? prev : {}),
                                              [f.id]: {
                                                reviewed: e.target.checked,
                                                oem:
                                                  e.target.checked && selectionOfferId === o.id
                                                    ? Boolean(prev[f.id]?.oem)
                                                    : false,
                                              },
                                            }));
                                          }}
                                        />{' '}
                                        {t('fitmentReviewed' as never)}
                                      </label>{' '}
                                      {!f.is_exclusion ? (
                                        <label>
                                          <input
                                            type="checkbox"
                                            disabled={
                                              !fitmentSelection[f.id]?.reviewed || !o.oem_number
                                            }
                                            checked={Boolean(fitmentSelection[f.id]?.oem)}
                                            onChange={(e) => {
                                              setSelectionOfferId(o.id);
                                              setFitmentSelection((prev) => ({
                                                ...(selectionOfferId === o.id ? prev : {}),
                                                [f.id]: {
                                                  reviewed: true,
                                                  oem: e.target.checked,
                                                },
                                              }));
                                            }}
                                          />{' '}
                                          {t('fitmentOem' as never)}
                                        </label>
                                      ) : null}
                                    </>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                            <h3>{t('photos' as never)}</h3>
                            <ul>
                              {entry.detail.photos.map((photo) => (
                                <li key={photo.url}>
                                  <img
                                    src={photoDisplayUrl(photo.url)}
                                    alt={photo.kind}
                                    width={96}
                                    height={96}
                                    loading="lazy"
                                  />{' '}
                                  {photo.kind}{' '}
                                  {uploadedPhotoRef(photo.url) ? (
                                    <Button
                                      variant="secondary"
                                      disabled={busyPhoto === photo.url}
                                      onClick={() => void deletePhoto(o, photo)}
                                    >
                                      {t('deletePhoto' as never)}
                                    </Button>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                            <h3>{t('audit' as never)}</h3>
                            {entry.audit === null ? (
                              <Alert tone="error">
                                {t('errors.detail' as never)}{' '}
                                <Button
                                  variant="secondary"
                                  onClick={() => void toggleDetail(o, true)}
                                >
                                  {t('retry' as never)}
                                </Button>
                              </Alert>
                            ) : entry.audit.length === 0 ? (
                              <p>{t('auditEmpty' as never)}</p>
                            ) : (
                              <ul>
                                {entry.audit.map((row) => (
                                  <li key={row.id}>
                                    {t(`auditAction.${row.action}` as never) || row.action} ·{' '}
                                    {new Date(row.created_at).toLocaleString(locale)}
                                    {row.changes?.before && row.changes?.after
                                      ? ` · ${row.changes.before} → ${row.changes.after}`
                                      : ''}
                                    {row.changes?.note ? ` · ${row.changes.note}` : ''}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}

      <h2>{t('dealersTitle' as never)}</h2>
      {dealersError ? (
        <Alert tone="error">
          {tc('loadError' as never)}{' '}
          <Button variant="secondary" onClick={() => void load()}>
            {t('retry' as never)}
          </Button>
        </Alert>
      ) : null}
      {!dealers || dealers.length === 0 ? (
        dealersError ? null : (
          <p>{t('dealersEmpty' as never)}</p>
        )
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t('colDealer' as never)}</th>
              <th>{t('city' as never)}</th>
              <th>{t('colCreated' as never)}</th>
              <th>{t('colActions' as never)}</th>
            </tr>
          </thead>
          <tbody>
            {dealers.map((d) => (
              <tr key={d.id}>
                <td>
                  {d.display_name}
                  {d.phone ? (
                    <>
                      {' · '}
                      <span dir="ltr">{d.phone}</span>
                    </>
                  ) : null}
                  {d.description ? (
                    <p dir="auto">
                      {t('dealerDescription' as never)} ({t('unreviewedFitment' as never)}):{' '}
                      {d.description}
                    </p>
                  ) : null}
                  {d.address ? (
                    <p dir="auto">
                      {t('dealerAddress' as never)}: {d.address}
                    </p>
                  ) : null}
                  {d.active_penalty_level ? (
                    <>
                      {' '}
                      <Badge tone="warning">
                        {t(`dealerPenalty.${d.active_penalty_level}` as never)}
                      </Badge>
                    </>
                  ) : null}
                </td>
                <td>{d.city ?? ''}</td>
                <td>{new Date(d.created_at).toLocaleDateString(locale)}</td>
                <td>
                  {d.status === 'suspended' ? (
                    <>
                      <Badge tone="warning">{t('dealerSuspended' as never)}</Badge>{' '}
                      <Button
                        disabled={busyDealer === d.id}
                        onClick={() => void reviewDealer(d, 'reinstate')}
                      >
                        {t('dealerReinstate' as never)}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        disabled={busyDealer === d.id || Boolean(d.active_penalty_level)}
                        title={
                          d.active_penalty_level
                            ? t('dealerPenaltyApproveBlocked' as never)
                            : undefined
                        }
                        onClick={() => void reviewDealer(d, 'approve')}
                      >
                        {t('dealerApprove' as never)}
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={busyDealer === d.id}
                        onClick={() => void reviewDealer(d, 'suspend')}
                      >
                        {t('dealerSuspend' as never)}
                      </Button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Modal
        closeLabel={tc('close' as never)}
        open={!!action}
        title={action ? t(`action.${action.kind}` as never) : ''}
        onClose={() => {
          if (!busy) setAction(null);
        }}
      >
        {action ? (
          <div>
            {actionError ? <Alert tone="error">{actionError}</Alert> : null}
            <p>
              <strong>{action.offer.market_name}</strong> · {typeName(action.offer.part_type_code)}{' '}
              · {action.offer.dealer_name}
            </p>
            <p>
              {t(
                (action.kind === 'approve'
                  ? 'confirmApproveBody'
                  : action.kind === 'reject'
                    ? 'confirmRejectBody'
                    : 'confirmSuspendBody') as never,
                { offer: action.offer.market_name, dealer: action.offer.dealer_name } as never,
              )}
            </p>
            <p>
              {action.kind === 'approve'
                ? t('noteOptional' as never)
                : t('reasonRequired' as never)}
            </p>
            <TextField
              label={t('reason' as never)}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required={action.kind !== 'approve'}
            />
            {action.kind === 'approve' && action.offer.oem_number ? (
              <label>
                <input
                  type="checkbox"
                  checked={oemChecked}
                  onChange={(e) => setOemChecked(e.target.checked)}
                />{' '}
                {t('oemChecked' as never)} (<span dir="ltr">{action.offer.oem_number}</span>)
              </label>
            ) : null}
            {action.kind === 'approve' &&
            action.offer.photos.some((photo) => !uploadedPhotoRef(photo.url)) ? (
              <label>
                <input
                  type="checkbox"
                  checked={externalPhotosChecked}
                  onChange={(e) => setExternalPhotosChecked(e.target.checked)}
                />{' '}
                {t('externalPhotosChecked' as never)}
              </label>
            ) : null}
            {action.kind === 'approve' && Number(action.offer.unreviewed_fitment_count ?? 0) > 0 ? (
              <p>{t('fitmentsChecked' as never)}</p>
            ) : null}
            <div>
              <Button
                onClick={() => void applyReview()}
                disabled={
                  busy ||
                  (action.kind !== 'approve' && reason.trim().length < 3) ||
                  (action.kind === 'approve' &&
                    action.offer.photos.some((photo) => !uploadedPhotoRef(photo.url)) &&
                    !externalPhotosChecked) ||
                  (action.kind === 'approve' &&
                    Object.values(fitmentSelection).some((v) => v.reviewed && v.oem) &&
                    !oemChecked)
                }
              >
                {t(
                  (action.kind === 'approve'
                    ? 'confirmApproveButton'
                    : action.kind === 'reject'
                      ? 'confirmRejectButton'
                      : 'confirmSuspendButton') as never,
                )}
              </Button>{' '}
              <Button variant="secondary" disabled={busy} onClick={() => setAction(null)}>
                {t('cancel' as never)}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
      {confirmDialog}
    </>
  );
}
