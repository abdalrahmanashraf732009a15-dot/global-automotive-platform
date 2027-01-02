'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { PartTypeOption } from '@/lib/api';
import { photoDisplayUrl, uploadedPhotoRef } from '@/lib/photo-url';
import { offerErrorKey, offerRefusalDetails } from '@/lib/offer-errors';
import { useConfirmDialog } from './ConfirmDialog';

/**
 * The dealer sell form, in the order the system thinks: dealer profile, a few
 * basic filters (type + cars, with exclusions), the exact identity in separate
 * fields, the type's 3-6 guided fields (choose-or-write), directed photos
 * (full / label / mounting, defect for used; minimum 3), then sale data kept
 * apart from the definition. Submitting sends the offer to review; nothing
 * publishes from this form directly.
 */

interface Fitment {
  carBrand: string;
  carModel: string;
  yearFrom: string;
  yearTo: string;
  generation: string;
  engine: string;
  trim: string;
  mountingPosition: string;
  isExclusion: boolean;
  sourceNote: string;
}
interface Photo {
  kind: string;
  url: string;
}

const emptyFitment = (): Fitment => ({
  carBrand: '',
  carModel: '',
  yearFrom: '',
  yearTo: '',
  generation: '',
  engine: '',
  trim: '',
  mountingPosition: '',
  isExclusion: false,
  sourceNote: '',
});

export function SellPartForm({
  types,
  locale,
  photoUploadEnabled,
}: {
  types: PartTypeOption[];
  locale: string;
  /* Branch-review only: part-photo upload is hard-closed in production
     until free durable storage is proven; external photo URLs stay. */
  photoUploadEnabled: boolean;
}) {
  const t = useTranslations('partsMarket');
  const { requestConfirm, dialog: confirmDialog } = useConfirmDialog();
  const [typeCode, setTypeCode] = useState(types[0]?.code ?? '');
  const type = useMemo(() => types.find((x) => x.code === typeCode), [types, typeCode]);
  const [guided, setGuided] = useState<Record<string, string>>({});
  const [fitments, setFitments] = useState<Fitment[]>([emptyFitment()]);
  const [photos, setPhotos] = useState<Photo[]>([
    { kind: 'full', url: '' },
    { kind: 'label', url: '' },
    { kind: 'mounting', url: '' },
  ]);
  const [state, setState] = useState<'idle' | 'sending' | 'review' | 'draft' | 'error'>('idle');
  // Per-photo upload/delete state: a photo action must never fail silently.
  const [photoBusy, setPhotoBusy] = useState<number | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [condition, setCondition] = useState<'new' | 'used'>('new');
  const [step, setStep] = useState(0);
  /* Review-step snapshot of the uncontrolled fields, read from the form
     itself when the dealer reaches step 2 (design 04): the summary shows
     exactly what will be submitted, nothing re-typed or invented. */
  const [reviewFields, setReviewFields] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const done = state === 'review' || state === 'draft';
  /* Synchronous submit lock: the disabled buttons only take effect after a
     render, so a double click, an Enter keypress racing the click, or
     draft-vs-review in the same tick could otherwise start two dealer+offer
     submissions. The ref closes that window; it is released only when the
     attempt ends without a created offer, so a created offer can never be
     submitted twice from this form. */
  const submittingRef = useRef(false);
  const submittedRef = useRef(false);
  /* The offer endpoints require a session, but the form used to render for
     anyone: a visitor filled three steps and only then met a generic
     failure that retrying could never fix (public registration is closed).
     Probe the same endpoint MyPartOffers reads before showing the form;
     a session that ends mid-fill keeps the typed data on screen and says
     so, with the sign-in link, instead of unmounting the form. */
  const [session, setSession] = useState<'checking' | 'signed-out' | 'ready' | 'error'>('checking');
  const [sessionExpired, setSessionExpired] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/part-offers/my-offers');
        if (cancelled) return;
        setSession(res.status === 401 ? 'signed-out' : res.ok ? 'ready' : 'error');
      } catch {
        if (!cancelled) setSession('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** حذف صورة: an uploaded file is deleted from the server (owner-checked by
   *  the API) and its row cleared; an external URL is only cleared here. */
  async function removePhoto(index: number) {
    const photo = photos[index];
    if (!photo?.url.trim() || photoBusy !== null) return;
    const ref = uploadedPhotoRef(photo.url);
    if (ref && !(await requestConfirm(t('deletePhotoConfirm')))) return;
    setPhotoBusy(index);
    setPhotoError(null);
    setPhotoNotice(null);
    try {
      if (ref) {
        const res = await fetch(ref.proxyUrl, {
          method: 'DELETE',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (!res.ok) throw new Error('delete');
        setPhotoNotice(t('photoDeleted'));
      }
      setPhotos((prev) => prev.map((p, j) => (j === index ? { ...p, url: '' } : p)));
    } catch {
      setPhotoError(t('photoDeleteError'));
    } finally {
      setPhotoBusy(null);
    }
  }

  const field = (
    label: string,
    name: string,
    required = false,
    typeAttr = 'text',
    attrs: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label>
      {label}
      <input name={name} required={required} type={typeAttr} {...attrs} />
    </label>
  );

  function validateStep(target: number): boolean {
    /* A reversed fitment year range is refused by the API from the review
       step, where the years are no longer on screen: catch it on step 0. */
    if (
      target === 0 &&
      fitments.some((f) => f.yearFrom && f.yearTo && Number(f.yearFrom) > Number(f.yearTo))
    ) {
      setApiError(t('offerErrors.yearRange'));
      setState('error');
      setStep(0);
      return false;
    }
    const form = formRef.current;
    if (!form) return true;
    const controls = form.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >(
      `[data-sell-step="${target}"] input, [data-sell-step="${target}"] select, [data-sell-step="${target}"] textarea`,
    );
    for (const control of controls) {
      if (!control.checkValidity()) {
        /* The invalid field may sit on a hidden step (draft saved from the
           photos step, review submit): a browser bubble on a hidden
           control never shows, so return to its step first and only then
           focus and report. */
        if (step !== target) {
          setStep(target);
          requestAnimationFrame(() => {
            control.focus();
            control.reportValidity();
          });
        } else {
          control.focus();
          control.reportValidity();
        }
        return false;
      }
    }
    return true;
  }

  function goNext() {
    /* Advancing mid-upload would carry the photo's old URL into the
       review summary and the submission. */
    if (photoBusy !== null) return;
    if (!validateStep(step)) return;
    if (
      step === 1 &&
      !['full', 'label', 'mounting', ...(condition === 'used' ? ['defect'] : [])].every((kind) =>
        photos.some((p) => p.kind === kind && p.url.trim()),
      )
    ) {
      setPhotoError(t('requiredPhotosMissing'));
      return;
    }
    setPhotoError(null);
    setApiError(null);
    if (state === 'error') setState('idle');
    if (step === 1 && formRef.current) {
      const data = new FormData(formRef.current);
      const snapshot: Record<string, string> = {};
      for (const key of [
        'dealerName',
        'dealerCity',
        'dealerPhone',
        'dealerWhatsapp',
        'dealerAddress',
        'dealerDescription',
        'marketName',
        'manufacturer',
        'partModel',
        'manufacturerNumber',
        'oemNumber',
        'alternateNumbers',
        'countryOfOrigin',
        'manufactureYear',
        'otherFitments',
        'notes',
        'description',
        'quantity',
        'priceAmount',
        'saleCity',
        'deliveryNote',
        'warranty',
        'contactPhone',
        'contactWhatsapp',
      ]) {
        const value = String(data.get(key) ?? '').trim();
        if (value) snapshot[key] = value;
      }
      /* Checkboxes are submitted too: the review summary must show them,
         not only the text fields (design 04). */
      snapshot.noVisibleNumber = data.get('noVisibleNumber') === 'on' ? t('yes') : t('no');
      snapshot.pickup = data.get('pickupAvailable') === 'on' ? t('yes') : t('no');
      snapshot.delivery = data.get('deliveryAvailable') === 'on' ? t('yes') : t('no');
      setReviewFields(snapshot);
    }
    setStep(Math.min(2, step + 1));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>, saveAsDraft: boolean) {
    event.preventDefault();
    if (submittingRef.current || done || photoBusy !== null) return;
    submittingRef.current = true;
    try {
      await submitOnce(event, saveAsDraft);
    } finally {
      /* A created offer (review/draft) keeps the lock for good; every other
         outcome — validation refusal, API refusal, network failure — frees
         the form to be corrected and sent again. The state check reads the
         ref-side outcome submitOnce recorded, not the rendered state. */
      if (!submittedRef.current) submittingRef.current = false;
    }
  }

  async function submitOnce(event: React.FormEvent<HTMLFormElement>, saveAsDraft: boolean) {
    const form = new FormData(event.currentTarget);
    const get = (k: string) => String(form.get(k) ?? '').trim();
    if (
      !get('dealerName') ||
      !get('marketName') ||
      !get('manufacturer') ||
      !(Number(get('priceAmount')) >= 0.01) ||
      !get('saleCity') ||
      !get('contactPhone') ||
      fitments.some((f) => !f.carBrand.trim() || !f.carModel.trim())
    ) {
      setPhotoError(t('draftIncomplete'));
      setState('error');
      /* Fitment brand/model live on step 0: sending the dealer to the
         photos/sale step for a missing fitment hides the field to fix. */
      setStep(
        !get('dealerName') ||
          !get('marketName') ||
          !get('manufacturer') ||
          fitments.some((f) => !f.carBrand.trim() || !f.carModel.trim())
          ? 0
          : 1,
      );
      return;
    }
    if (!validateStep(0) || (!saveAsDraft && !validateStep(1))) {
      setState('error');
      return;
    }
    if (!saveAsDraft) {
      const requiredKinds = [
        'full',
        'label',
        'mounting',
        ...(condition === 'used' ? ['defect'] : []),
      ];
      const missing = requiredKinds.filter(
        (kind) => !photos.some((photo) => photo.kind === kind && photo.url.trim()),
      );
      if (missing.length > 0) {
        setPhotoError(t('requiredPhotosMissing'));
        setState('error');
        return;
      }
    }
    setPhotoError(null);
    setState('sending');
    const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
    try {
      const dealer = await fetch('/api/part-offers/dealer', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          displayName: get('dealerName'),
          city: get('dealerCity') || undefined,
          phone: get('dealerPhone') || undefined,
          whatsapp: get('dealerWhatsapp') || undefined,
          address: get('dealerAddress') || undefined,
          description: get('dealerDescription') || undefined,
        }),
      });
      if (dealer.status === 401) throw new Error('session-expired');
      if (!dealer.ok) throw new Error('dealer');
      const offer = await fetch('/api/part-offers/offer', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          partTypeCode: typeCode,
          marketName: get('marketName'),
          manufacturer: get('manufacturer'),
          partModel: get('partModel') || undefined,
          manufacturerNumber: get('manufacturerNumber') || undefined,
          oemNumber: get('oemNumber') || undefined,
          alternateNumbers: get('alternateNumbers')
            .split(/[,،]/)
            .map((s) => s.trim())
            .filter(Boolean),
          noVisibleNumber: form.get('noVisibleNumber') === 'on',
          countryOfOrigin: get('countryOfOrigin') || undefined,
          manufactureYear: get('manufactureYear') ? Number(get('manufactureYear')) : undefined,
          otherFitments: get('otherFitments') || undefined,
          notes: get('notes') || undefined,
          description: get('description') || undefined,
          guidedFields: Object.fromEntries(Object.entries(guided).filter(([, v]) => v.trim())),
          fitments: fitments.map((f) => ({
            carBrand: f.carBrand,
            carModel: f.carModel,
            yearFrom: f.yearFrom ? Number(f.yearFrom) : undefined,
            yearTo: f.yearTo ? Number(f.yearTo) : undefined,
            generation: f.generation || undefined,
            engine: f.engine || undefined,
            trim: f.trim || undefined,
            mountingPosition:
              f.mountingPosition ||
              [guided.mountingPosition, guided.mountingAxle, guided.mountingSide]
                .filter(Boolean)
                .join(' ') ||
              undefined,
            isExclusion: f.isExclusion,
            sourceNote: f.sourceNote.trim() || undefined,
          })),
          photos: photos.filter((p) => p.url.trim()),
          condition,
          quantity: get('quantity') ? Number(get('quantity')) : undefined,
          priceAmount: Number(get('priceAmount')),
          city: get('saleCity'),
          pickupAvailable: form.get('pickupAvailable') === 'on',
          deliveryAvailable: form.get('deliveryAvailable') === 'on',
          deliveryNote: get('deliveryNote') || undefined,
          warranty: get('warranty') || undefined,
          contactPhone: get('contactPhone'),
          contactWhatsapp: get('contactWhatsapp') || undefined,
          saveAsDraft,
        }),
      });
      if (offer.status === 401) throw new Error('session-expired');
      if (!offer.ok) {
        /* The API names the refusal (validation, duplicate, incomplete
           details); swallowing it into a sign-in message misleads. */
        const { reasons: details } = offerRefusalDetails(await offer.json().catch(() => null));
        /* API refusal details are English strings; translate each known
           one instead of leaking raw text into the Arabic form. */
        throw new Error(
          details.length
            ? new Intl.ListFormat(locale, { style: 'narrow', type: 'conjunction' }).format([
                ...new Set(details.map((d) => t(`offerErrors.${offerErrorKey(d)}` as never))),
              ])
            : 'offer',
        );
      }
      submittedRef.current = true;
      setState(saveAsDraft ? 'draft' : 'review');
    } catch (error) {
      if (error instanceof Error && error.message === 'session-expired') {
        setSessionExpired(true);
        setApiError(t('sellSessionExpired'));
      } else {
        setApiError(
          error instanceof Error && error.message !== 'dealer' && error.message !== 'offer'
            ? error.message
            : null,
        );
      }
      setState('error');
    }
  }

  if (!types.length) {
    /* No part types, no offer: filling the whole form against an empty
       type select could only fail at submission. Say so up front. */
    return (
      <p role="alert" aria-live="assertive">
        {t('typesUnavailable')}
      </p>
    );
  }

  if (session !== 'ready') {
    return session === 'checking' ? (
      <p role="status" aria-busy="true">
        {t('myOffersLoading')}
      </p>
    ) : session === 'signed-out' ? (
      <p>
        {t('sellSignIn')}{' '}
        <a className="btn primary" href={`/${locale}/sign-in?next=/${locale}/parts/sell`}>
          {t('signIn')}
        </a>
      </p>
    ) : (
      <p role="alert">
        {t('myOffersLoadError')}{' '}
        <a className="btn ghost" href={`/${locale}/parts/sell`}>
          {t('retry')}
        </a>
      </p>
    );
  }

  return (
    <form
      ref={formRef}
      noValidate
      className="market-sell-form"
      onSubmit={(e) => {
        /* Enter in a field must advance the steps, not submit for review
           from step one and skip the photos/review the design requires. */
        if (step < 2) {
          e.preventDefault();
          goNext();
          return;
        }
        void submit(e, false);
      }}
    >
      <ol aria-label={t('sellTitle')}>
        {[t('stepInfo'), t('stepPhotosPrice'), t('stepReview')].map((label, i) => (
          <li key={label} aria-current={step === i ? 'step' : undefined}>
            {i + 1}. {label}
          </li>
        ))}
      </ol>
      <fieldset data-sell-step="0" hidden={step !== 0}>
        <legend>{t('dealerProfile')}</legend>
        {field(t('dealerName'), 'dealerName', true)}
        {field(t('dealerCity'), 'dealerCity')}
        {field(t('dealerPhone'), 'dealerPhone', false, 'tel', {
          inputMode: 'tel',
          autoComplete: 'tel',
        })}
        {field(t('dealerWhatsapp'), 'dealerWhatsapp', false, 'tel', {
          inputMode: 'tel',
          autoComplete: 'tel',
        })}
        {field(t('dealerAddress'), 'dealerAddress')}
        {field(t('dealerDescription'), 'dealerDescription')}
      </fieldset>

      <fieldset data-sell-step="0" hidden={step !== 0}>
        <legend>{t('basicFilters')}</legend>
        <label>
          {t('type')}
          <select
            value={typeCode}
            onChange={(e) => {
              setTypeCode(e.target.value);
              setGuided({});
            }}
            required
          >
            {types.map((x) => (
              <option key={x.code} value={x.code}>
                {locale === 'ar' ? x.nameAr : x.nameEn}
              </option>
            ))}
          </select>
        </label>
        {fitments.map((fit, i) => (
          <div key={i}>
            {(
              ['carBrand', 'carModel', 'generation', 'engine', 'trim', 'mountingPosition'] as const
            ).map((key) => (
              <label key={key}>
                {t(key)}
                <input
                  value={fit[key]}
                  required={key === 'carBrand' || key === 'carModel'}
                  onChange={(e) =>
                    setFitments(
                      fitments.map((f, j) => (j === i ? { ...f, [key]: e.target.value } : f)),
                    )
                  }
                />
              </label>
            ))}
            <label>
              {t('yearFrom')}
              <input
                type="number"
                min={1950}
                max={2100}
                step={1}
                value={fit.yearFrom}
                onChange={(e) =>
                  setFitments(
                    fitments.map((f, j) => (j === i ? { ...f, yearFrom: e.target.value } : f)),
                  )
                }
              />
            </label>
            <label>
              {t('yearTo')}
              <input
                type="number"
                min={1950}
                max={2100}
                step={1}
                value={fit.yearTo}
                onChange={(e) =>
                  setFitments(
                    fitments.map((f, j) => (j === i ? { ...f, yearTo: e.target.value } : f)),
                  )
                }
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={fit.isExclusion}
                onChange={(e) =>
                  setFitments(
                    fitments.map((f, j) => (j === i ? { ...f, isExclusion: e.target.checked } : f)),
                  )
                }
              />
              {t('exclusionToggle')}
            </label>
            <label>
              {t('fitmentSource')}
              <input
                value={fit.sourceNote}
                maxLength={1000}
                placeholder={t('fitmentSourceHint')}
                onChange={(e) =>
                  setFitments(
                    fitments.map((f, j) => (j === i ? { ...f, sourceNote: e.target.value } : f)),
                  )
                }
              />
            </label>
            {fitments.length > 1 ? (
              <button type="button" onClick={() => setFitments(fitments.filter((_, j) => j !== i))}>
                {t('removeCar')}
              </button>
            ) : null}
          </div>
        ))}
        <button
          type="button"
          disabled={fitments.length >= 30}
          onClick={() => setFitments([...fitments, emptyFitment()])}
        >
          {t('addCar')}
        </button>
      </fieldset>

      <fieldset data-sell-step="0" hidden={step !== 0}>
        <legend>{t('exactFields')}</legend>
        {field(t('marketName'), 'marketName', true)}
        {field(t('manufacturer'), 'manufacturer', true)}
        {field(t('partModel'), 'partModel')}
        {field(t('manufacturerNumber'), 'manufacturerNumber')}
        {field(t('oemNumber'), 'oemNumber')}
        {field(t('alternateNumbers'), 'alternateNumbers')}
        <label>
          <input type="checkbox" name="noVisibleNumber" /> {t('noVisibleNumber')}
        </label>
        {field(t('countryOfOrigin'), 'countryOfOrigin')}
        {field(t('manufactureYear'), 'manufactureYear', false, 'number', {
          min: 1950,
          max: 2100,
          step: 1,
        })}
        {field(t('otherFitments'), 'otherFitments', false, 'text', { maxLength: 4000 })}
        {field(t('notes'), 'notes', false, 'text', { maxLength: 4000 })}
        <label>
          {t('description')}
          <textarea name="description" rows={4} maxLength={8000} />
        </label>
      </fieldset>

      {type ? (
        <fieldset data-sell-step="0" hidden={step !== 0}>
          <legend>
            {t('guidedFields')} — {t('chooseOrWrite')}
          </legend>
          {type.guidedFields.map((g) => (
            <label key={g.key}>
              {locale === 'ar' ? g.labelAr : g.labelEn}
              <input
                list={`guided-${g.key}`}
                value={guided[g.key] ?? ''}
                onChange={(e) => setGuided({ ...guided, [g.key]: e.target.value })}
              />
              <datalist id={`guided-${g.key}`}>
                {g.suggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </label>
          ))}
        </fieldset>
      ) : null}

      <fieldset data-sell-step="1" hidden={step !== 1}>
        <legend>{t('photosTitle')}</legend>
        {photos.map((photo, i) => (
          <div key={i}>
            <label>
              {t('photoKind')}
              <select
                value={photo.kind}
                onChange={(e) =>
                  setPhotos(photos.map((p, j) => (j === i ? { ...p, kind: e.target.value } : p)))
                }
              >
                <option value="full">{t('photoFull')}</option>
                <option value="label">{t('photoLabel')}</option>
                <option value="mounting">{t('photoMounting')}</option>
                <option value="defect">{t('photoDefect')}</option>
                <option value="other">{t('photoOther')}</option>
              </select>
            </label>
            {photoUploadEnabled ? (
              <label>
                {t('photoUpload')}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={photoBusy !== null}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setPhotoBusy(i);
                    setPhotoError(null);
                    setPhotoNotice(null);
                    try {
                      const fd = new FormData();
                      fd.append('file', file);
                      const res = await fetch('/api/part-offers/photos/upload', {
                        method: 'POST',
                        headers: { 'X-Requested-With': 'XMLHttpRequest' },
                        body: fd,
                      });
                      if (!res.ok) throw new Error('upload');
                      const data = (await res.json()) as { url: string };
                      setPhotos((prev) =>
                        prev.map((p, j) => (j === i ? { ...p, url: data.url } : p)),
                      );
                    } catch {
                      setPhotoError(t('photoUploadError'));
                    } finally {
                      setPhotoBusy(null);
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            ) : null}
            <label>
              {t('photoUrl')}
              <input
                type="text"
                inputMode="url"
                pattern="(https?://.+|/.*)"
                maxLength={1000}
                value={photo.url}
                required={
                  ['full', 'label', 'mounting'].includes(photo.kind) ||
                  (condition === 'used' && photo.kind === 'defect')
                }
                onChange={(e) =>
                  setPhotos(photos.map((p, j) => (j === i ? { ...p, url: e.target.value } : p)))
                }
              />
            </label>
            {photoBusy === i ? (
              <span role="status" aria-live="polite">
                {t('photoUploading')}
              </span>
            ) : null}
            {photo.url.trim() ? (
              <>
                {/* The uploaded photo itself, so deleting the wrong one is visible first. */}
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
                  width={72}
                  height={72}
                />
                <button
                  type="button"
                  disabled={photoBusy !== null}
                  onClick={() => void removePhoto(i)}
                >
                  {uploadedPhotoRef(photo.url) ? t('deletePhoto') : t('removePhoto')}
                </button>
              </>
            ) : null}
          </div>
        ))}
        {photoNotice ? (
          <p role="status" aria-live="polite">
            {photoNotice}
          </p>
        ) : null}
        <button
          type="button"
          disabled={photos.length >= 12}
          onClick={() => setPhotos([...photos, { kind: 'other', url: '' }])}
        >
          {t('addPhoto')}
        </button>
      </fieldset>

      <fieldset data-sell-step="1" hidden={step !== 1}>
        <legend>{t('saleData')}</legend>
        <label>
          {t('condition')}
          <select
            name="condition"
            value={condition}
            onChange={(e) => {
              const next = e.target.value === 'used' ? 'used' : 'new';
              setCondition(next);
              if (next === 'used')
                setPhotos((prev) =>
                  prev.some((photo) => photo.kind === 'defect')
                    ? prev
                    : [...prev, { kind: 'defect', url: '' }],
                );
            }}
          >
            <option value="new">{t('new')}</option>
            <option value="used">{t('used')}</option>
          </select>
        </label>
        {field(t('quantity'), 'quantity', true, 'number', { min: 1, max: 100000, step: 1 })}
        {field(t('priceAmount'), 'priceAmount', true, 'number', { min: 0.01, step: 0.01 })}
        {field(t('saleCity'), 'saleCity', true)}
        <label>
          <input type="checkbox" name="pickupAvailable" defaultChecked /> {t('pickup')}
        </label>
        <label>
          <input type="checkbox" name="deliveryAvailable" /> {t('delivery')}
        </label>
        {field(t('deliveryNote'), 'deliveryNote', false, 'text', { maxLength: 500 })}
        {field(t('warranty'), 'warranty', false, 'text', { maxLength: 200 })}
        {field(t('contactPhone'), 'contactPhone', true, 'tel', {
          inputMode: 'tel',
          autoComplete: 'tel',
        })}
        {field(t('contactWhatsapp'), 'contactWhatsapp', false, 'tel', {
          inputMode: 'tel',
          autoComplete: 'tel',
        })}
      </fieldset>

      <section data-sell-step="2" hidden={step !== 2}>
        <h2>{t('stepReview')}</h2>
        <p>{t('reviewSummary')}</p>
        <dl>
          <dt>{t('type')}</dt>
          <dd>{type ? (locale === 'ar' ? type.nameAr : type.nameEn) : typeCode}</dd>
          <dt>{t('fitments')}</dt>
          <dd>
            <ul>
              {fitments.map((f, i) => (
                <li key={i}>
                  {[
                    `${f.carBrand} ${f.carModel}`.trim(),
                    f.yearFrom || f.yearTo ? `${f.yearFrom || '…'}–${f.yearTo || '…'}` : '',
                    f.generation,
                    f.engine,
                    f.trim,
                    f.mountingPosition,
                    f.isExclusion ? t('exclusion') : '',
                    f.sourceNote,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </li>
              ))}
            </ul>
          </dd>
          {type && Object.entries(guided).some(([, v]) => v.trim()) ? (
            <>
              <dt>{t('guidedFields')}</dt>
              <dd>
                {type.guidedFields
                  .filter((g) => guided[g.key]?.trim())
                  .map((g) => `${locale === 'ar' ? g.labelAr : g.labelEn}: ${guided[g.key]}`)
                  .join(' · ')}
              </dd>
            </>
          ) : null}
          <dt>{t('photosTitle')}</dt>
          <dd>
            {photos.filter((p) => p.url.trim()).length}
            {photos.some((p) => p.url.trim())
              ? ` (${new Intl.ListFormat(locale, { style: 'narrow', type: 'conjunction' }).format(
                  photos
                    .filter((p) => p.url.trim())
                    .map((p) =>
                      t(
                        (
                          {
                            full: 'photoFull',
                            label: 'photoLabel',
                            mounting: 'photoMounting',
                            defect: 'photoDefect',
                            other: 'photoOther',
                          } as const
                        )[p.kind as 'full'] ?? 'photoOther',
                      ),
                    ),
                )})`
              : ''}
          </dd>
          <dt>{t('condition')}</dt>
          <dd>{t(condition)}</dd>
          {(
            [
              'dealerName',
              'dealerPhone',
              'dealerWhatsapp',
              'dealerCity',
              'dealerAddress',
              'dealerDescription',
              'marketName',
              'manufacturer',
              'partModel',
              'manufacturerNumber',
              'oemNumber',
              'alternateNumbers',
              'countryOfOrigin',
              'manufactureYear',
              'otherFitments',
              'notes',
              'description',
              'quantity',
              'priceAmount',
              'saleCity',
              'deliveryNote',
              'warranty',
              'contactPhone',
              'contactWhatsapp',
              'noVisibleNumber',
              'pickup',
              'delivery',
            ] as const
          )
            .filter((key) => reviewFields[key])
            .map((key) => (
              <div key={key}>
                <dt>{t(key)}</dt>
                <dd
                  dir={
                    key === 'contactPhone' ||
                    key === 'contactWhatsapp' ||
                    key === 'dealerPhone' ||
                    key === 'dealerWhatsapp' ||
                    key === 'oemNumber'
                      ? 'ltr'
                      : undefined
                  }
                >
                  {reviewFields[key]}
                </dd>
              </div>
            ))}
        </dl>
      </section>
      {step > 0 ? (
        <button
          type="button"
          disabled={state === 'sending' || done}
          onClick={() => setStep(step - 1)}
        >
          {t('backStep')}
        </button>
      ) : null}
      {step < 2 ? (
        <button
          type="button"
          onClick={goNext}
          disabled={photoBusy !== null || state === 'sending' || done}
        >
          {t('nextStep')}
        </button>
      ) : null}
      {condition === 'used' &&
      !photos.some((photo) => photo.kind === 'defect' && photo.url.trim()) ? (
        <p role="status">{t('defectPhotoRequired')}</p>
      ) : null}
      <button
        type="submit"
        hidden={step !== 2}
        disabled={state === 'sending' || done || photoBusy !== null}
      >
        {t('submitReview')}
      </button>
      <button
        type="button"
        disabled={state === 'sending' || done || photoBusy !== null}
        onClick={(e) => {
          const form = (e.currentTarget as HTMLButtonElement).form;
          if (form) void submit({ preventDefault: () => {}, currentTarget: form } as never, true);
        }}
      >
        {t('saveDraft')}
      </button>
      {state === 'review' ? <p role="status">{t('submitted')}</p> : null}
      {state === 'draft' ? <p role="status">{t('savedDraft')}</p> : null}
      {done ? (
        <p className="garage-actions">
          <a className="btn primary" href={`/${locale}/parts/my-offers`}>
            {t('myOffers')}
          </a>
          <a className="btn" href={`/${locale}/parts/sell`}>
            {t('sellAnother')}
          </a>
        </p>
      ) : null}
      {photoError ? (
        <p role="alert" aria-live="assertive">
          {photoError}
        </p>
      ) : null}
      {state === 'error' ? (
        <p role="alert">
          {apiError ?? t('submitError')}{' '}
          {sessionExpired ? (
            <a href={`/${locale}/sign-in?next=/${locale}/parts/sell`}>{t('signIn')}</a>
          ) : null}
        </p>
      ) : null}
      {confirmDialog}
    </form>
  );
}
