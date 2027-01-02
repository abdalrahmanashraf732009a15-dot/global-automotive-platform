'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { VehiclePhoto } from '@/components/VehiclePhoto';
import { ASSET_CARS } from '@/lib/image-display';
import type { CatalogueItem } from '@/lib/catalogue-item';
import { resolveSpecLabel, specLabel } from '@/lib/spec-labels';
import { studioModelForBody } from '@/lib/car-actions';

/**
 * One car in a grid, as the catalogue draws it.
 *
 * The markup moved here unchanged from the catalogue's own list so the advanced
 * search prints the same card from the same components: a search result and a
 * catalogue row cannot drift into two different-looking cars. It renders the
 * list item itself, so the caller owns the <ul> and this owns the <li>.
 */
export function VehicleCard({
  locale,
  item: v,
  displayed,
  compare,
  priority = false,
}: {
  locale: string;
  item: CatalogueItem;
  /** The first card a visitor sees: its picture is the page's LCP element,
   *  so it loads eagerly at high priority instead of lazily like the rest. */
  priority?: boolean;
  /** Whether the record allows the catalogue's pictures (order 027): the page
   *  hands the card its decision instead of the record it was decided from. */
  displayed: boolean;
  /** Compare-tray toggle (design 10): present only where a tray exists, so
   *  surfaces without one never draw a button with nothing behind it. */
  compare?: { selected: boolean; disabled: boolean; onToggle: () => void };
}) {
  const t = useTranslations('cars');
  const car = useTranslations('car');
  const ui = useTranslations('ui');
  const vision = useTranslations('vision');
  /* The card prints the site's word for the body style, not the record's own value
     (import fix §4); a Latin acronym is isolated so an Arabic paragraph keeps it
     left-to-right. */
  /* The label is a message key (or fixed text for SUV or for a value nobody approved); the
     card resolves it with the `ui` translator it already holds, so the label module imports
     no catalogue. */
  const body = resolveSpecLabel(specLabel('body', v.bodyStyle, locale === 'ar' ? 'ar' : 'en'), ui);
  const fuel = resolveSpecLabel(specLabel('fuel', v.fuelType, locale === 'ar' ? 'ar' : 'en'), ui);
  const transmission = resolveSpecLabel(
    specLabel('transmission', v.transmission, locale === 'ar' ? 'ar' : 'en'),
    ui,
  );
  const bodyText = body?.text ?? null;
  const carName = [v.year, v.make, v.model, v.trim].filter(Boolean).join(' ');
  const bodyLtr = body?.ltr === true;
  return (
    <li className="vehcard">
      {/* The heart is a real destination — the garage's saved/favorites tab —
          never a decorative toggle with nothing behind it. */}
      <Link
        className="vc-heart"
        href={`/${locale}/garage?tab=saved`}
        aria-label={`${t('favorites')}: ${carName}`}
      >
        <svg
          className="ico"
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M12 20s-7-4.3-9.3-9A5.2 5.2 0 0 1 12 6.4 5.2 5.2 0 0 1 21.3 11C19 15.7 12 20 12 20z" />
        </svg>
      </Link>
      <Link className="card vehcard-media" href={`/${locale}/cars/${v.id}`}>
        <VehiclePhoto
          assetId={ASSET_CARS}
          displayed={displayed}
          priority={priority}
          photo={v.photo ?? null}
          alt={[v.year, v.make, v.model].filter(Boolean).join(' ')}
          make={v.make}
          model={v.model}
          missingLabel={ui('noImage')}
        />
      </Link>
      {v.illustrative ? <p className="vc-illustrative">{ui('illustrative')}</p> : null}
      {bodyText ? (
        <p className="vc-strip">
          <svg
            className="ico"
            className="vc-strip-icon"
            viewBox="0 0 16 16"
            width="16"
            height="16"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M2 10.5 4.4 5.6A2 2 0 0 1 6.2 4.4h3.6a2 2 0 0 1 1.8 1.2L14 10.5M2.6 10.4h10.8v2.2a.6.6 0 0 1-.6.6H3.2a.6.6 0 0 1-.6-.6zM4.4 13.2v1.2M11.6 13.2v1.2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>{bodyLtr ? `\u2066${bodyText}\u2069` : bodyText}</span>
        </p>
      ) : null}
      <div className="vehcard-body">
        <h2>
          <Link href={`/${locale}/cars/${v.id}`}>
            <bdi>
              {v.make} {v.model}
            </bdi>
          </Link>
        </h2>
        <p className="vc-by">
          <bdi>{t('byMaker', { make: v.make })}</bdi>
          <span dir="ltr">{v.year ?? '—'}</span>
          {v.trim ? (
            <>
              {' · '}
              <bdi>{v.trim}</bdi>
            </>
          ) : null}
        </p>
        {/* Numbers carrying Latin units are isolated runs: inside the Arabic page
            the surrounding direction used to reorder them, so "150 HP" read "HP
            150" and "8.4 s 0-100" came out as "s 0-100 8.4". A <bdi dir="ltr">
            keeps each chip in one left-to-right run and leaves the chip order to
            the page's own direction. */}
        {/* Only figures the record carries: a row of dashes made every
            undocumented card taller without saying anything. */}
        <ul className="vc-chips">
          {v.powerHp != null ? (
            <li>
              <bdi dir="ltr">{`${v.powerHp} ${ui('unitHp')}`}</bdi>
            </li>
          ) : null}
          {v.zeroToHundred != null ? (
            <li>
              <bdi dir="ltr">
                {`${v.zeroToHundred} ${ui('unitSeconds')} ${ui('zeroToHundred')}`}
              </bdi>
            </li>
          ) : null}
          {v.displacementCc != null ? (
            <li>
              <bdi dir="ltr">{`${v.displacementCc} ${ui('unitCc')}`}</bdi>
            </li>
          ) : null}
          {fuel?.text ? (
            <li>
              <bdi>{fuel.ltr ? `\u2066${fuel.text}\u2069` : fuel.text}</bdi>
            </li>
          ) : null}
          {transmission?.text ? (
            <li>
              <bdi>{transmission.ltr ? `\u2066${transmission.text}\u2069` : transmission.text}</bdi>
            </li>
          ) : v.transmission ? (
            /* A missing-value sentinel (e.g. "unknown") resolves to no label;
               state the localised missing state instead of printing it raw. */
            <li>
              <bdi>{car('unknown')}</bdi>
            </li>
          ) : null}
        </ul>
        <div className="vc-buy">
          <Link
            className="btn primary vc-cta"
            href={`/${locale}/cars/${v.id}`}
            aria-label={`${ui('viewDetails')}: ${carName}`}
          >
            {ui('viewDetails')}
          </Link>
          <Link
            className="btn ghost vc-studio"
            href={`/${locale}/studio?car=${studioModelForBody(v.bodyStyle)}`}
          >
            {vision('navStudio3d')}
          </Link>
          {compare ? (
            <button
              type="button"
              className="btn ghost vc-compare"
              aria-pressed={compare.selected}
              aria-label={`${compare.selected ? t('compareRemove') : t('compareAdd')}: ${carName}`}
              disabled={compare.disabled}
              onClick={compare.onToggle}
            >
              {compare.selected ? t('compareRemove') : t('compareAdd')}
            </button>
          ) : null}
        </div>
      </div>
    </li>
  );
}
