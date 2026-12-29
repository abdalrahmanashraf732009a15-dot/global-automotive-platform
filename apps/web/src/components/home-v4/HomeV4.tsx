import type { ReactNode } from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { BrandLogo } from '@/components/BrandLogo';
import type { FeaturedItem } from '@/components/FeaturedVehicles';
import { FeaturedGrid } from './FeaturedGrid';
import s from './home-v4.module.css';

/**
 * The Arabic home page, drawn from the owner's v4 design (META-015 v4, page 3)
 * and from the standalone Arabic home render that outranks it on this page.
 *
 * The page is Arabic only: the locale layout keeps the one shared header, so this
 * component starts below it and never draws a navigation of its own. Every tile
 * and button points at a route that already exists and does its own job; nothing
 * here invents a destination, and a band whose route does not exist yet is left
 * out and recorded as a question instead of being drawn as a dead control.
 *
 * Figures are the catalogue's own: the band's counts come from the facets the API
 * computes over every vehicle and from the workshops record, never from the
 * design's sample numbers.
 */

export type HomeV4Counts = {
  /** Distinct models in the catalogue (the API's facets). */
  models: number;
  /** Distinct marques in the catalogue (the API's facets). */
  brands: number;
  /** Workshop rows the site publishes. */
  workshops: number;
};

/** One quick-access tile: the design's card, and the route that already answers it. */
type QuickTile = { key: 'compare' | 'specs' | 'featured' | 'studio' | 'byBrand'; href: string };

export async function HomeV4({
  locale,
  hero,
  heroShown,
  heroAlt,
  brands,
  featured,
  displayed,
  counts,
}: {
  locale: string;
  /** The hero frame's four sources, chosen by the page for this locale. */
  hero: { desktop: string; mobile: string };
  /** Whether the record allows the hero frame (order 027). */
  heroShown: boolean;
  /** The hero frame's description, from the message file. */
  heroAlt: string;
  /** The marques the brand row offers, most cars first. */
  brands: string[];
  /** The four cards the band draws. */
  featured: FeaturedItem[];
  /** Whether the record allows the catalogue's pictures (order 027). */
  displayed: boolean;
  counts: HomeV4Counts;
}) {
  const t = await getTranslations('homeV4');
  const ui = await getTranslations('ui');

  /* The design's six tiles, less the one with no route behind it: the news tile
     is not drawn, because the site has no news route and no news record to read,
     and a tile that leads nowhere is a broken product (see the report). */
  const tiles: QuickTile[] = [
    { key: 'compare', href: `/${locale}/cars/compare` },
    { key: 'specs', href: `/${locale}/search` },
    { key: 'featured', href: '#featured' },
    { key: 'studio', href: `/${locale}/studio` },
    { key: 'byBrand', href: '#brands' },
  ];

  const icon = (path: ReactNode) => (
    <svg
      className={s.ico}
      viewBox="0 0 24 24"
      width={22}
      height={22}
      aria-hidden="true"
      focusable="false"
    >
      {path}
    </svg>
  );

  const QUICK_ICONS: Record<QuickTile['key'], ReactNode> = {
    compare: icon(
      <path
        d="M3 16.5h6M15 16.5h6M5.5 16.5V13l1.6-3h3.8l1.6 3v3.5M6 19.5h1.5M12 19.5h1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />,
    ),
    specs: icon(
      <>
        <path
          d="M6 4.5h9.5L19 8v11.5H6z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M8.5 11h8M8.5 14h8M8.5 17h5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </>,
    ),
    featured: icon(
      <path
        d="m12 4.5 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4L4.2 10.2l5.4-.8z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />,
    ),
    studio: icon(
      <>
        <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="M9.2 9.4a3.6 3.6 0 1 1 5.6 3.9"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="m14.4 12.2.4 2.2-2.2.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>,
    ),
    byBrand: icon(
      <>
        <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="m15.8 15.8 4 4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </>,
    ),
  };

  return (
    <>
      {/* 01 — hero: the design's dark stage, the frame's own copy, one search field */}
      <section className={s.hero} aria-labelledby="v4-hero-title">
        <div className={s.heroMedia}>
          {heroShown ? (
            <picture>
              <source
                media="(max-width: 900px)"
                sizes="100vw"
                srcSet={`${hero.mobile}-780.webp 780w, ${hero.mobile}-1000.webp 1000w`}
                type="image/webp"
              />
              <source srcSet={`${hero.desktop}.webp`} type="image/webp" />
              <img
                className={s.heroPhoto}
                src={`${hero.desktop}.jpg`}
                alt={heroAlt}
                width={1916}
                height={766}
                decoding="async"
                fetchPriority="high"
              />
            </picture>
          ) : null}
        </div>
        <div className={`wrap ${s.heroInner}`}>
          <h1 id="v4-hero-title" className={s.heroTitle}>
            {t('hero.title')}
          </h1>
          <p className={s.heroLede}>{t('hero.lede')}</p>

          {/* One field and one button, a plain GET to the catalogue: the search
              works with JavaScript off and offers only what the catalogue can
              answer. No price and no region control (order 060 WP55/WP56). */}
          <form
            className={s.search}
            action={`/${locale}/cars`}
            method="get"
            role="search"
            aria-label={t('hero.searchLabel')}
          >
            <label className={s.searchField}>
              <span className="sr-only">{t('hero.searchPlaceholder')}</span>
              <input
                type="search"
                name="q"
                placeholder={t('hero.searchPlaceholder')}
                autoComplete="off"
              />
            </label>
            <button
              className={s.searchBtn}
              type="submit"
              aria-label={t('hero.searchSubmit')}
              data-label={t('hero.searchSubmit')}
            >
              {icon(
                <>
                  <circle
                    cx="11"
                    cy="11"
                    r="6.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                  />
                  <path
                    d="m15.8 15.8 4 4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                </>,
              )}
            </button>
          </form>

          {/* The three notes under the field: the design's own words about the
              catalogue, each a promise the footer's disclosure line explains. */}
          <ul className={s.heroNotes}>
            <li>
              {icon(
                <path
                  d="M4 17.5h16M6 17.5 8 10h8l2 7.5M7 20.5h2M15 20.5h2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />,
              )}
              <span>{t('hero.noteSpecs')}</span>
            </li>
            <li>
              {icon(
                <path
                  d="M12 3.5 19 6v5.4c0 4-3 7.3-7 9.1-4-1.8-7-5.1-7-9.1V6z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />,
              )}
              <span>{t('hero.noteTrusted')}</span>
            </li>
            <li>
              {icon(
                <>
                  <circle
                    cx="12"
                    cy="12"
                    r="7.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  />
                  <path
                    d="M4.7 12h14.6M12 4.5c3.4 3.6 3.4 11.4 0 15-3.4-3.6-3.4-11.4 0-15z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  />
                </>,
              )}
              <span>{t('hero.noteCoverage')}</span>
            </li>
          </ul>
        </div>
      </section>

      {/* 02 — quick access: the design's row of tiles, each a real route */}
      <section className={s.quick} aria-labelledby="v4-quick-title">
        <div className="wrap">
          <h2 id="v4-quick-title" className={s.secTitle}>
            {t('quick.title')}
          </h2>
          <ul className={s.quickGrid}>
            {tiles.map((tile) => (
              <li key={tile.key}>
                <Link className={s.quickCard} prefetch={false} href={tile.href}>
                  <span className={s.quickIcon}>{QUICK_ICONS[tile.key]}</span>
                  <span className={s.quickLabel}>{t(`quick.${tile.key}`)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 03 — the brand row: the marques the catalogue holds most of, each a filter */}
      <section className={s.brands} id="brands" aria-labelledby="v4-brands-title">
        <div className="wrap">
          <h2 id="v4-brands-title" className={s.secTitle}>
            {t('brands.title')}
          </h2>
          <ul className={s.brandRow}>
            {brands.map((brand) => (
              <li key={brand}>
                <Link
                  className={s.brandCard}
                  prefetch={false}
                  href={`/${locale}/cars?make=${encodeURIComponent(brand.toLowerCase())}`}
                >
                  <BrandLogo make={brand} />
                  <span className={s.brandName}>{brand}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 04 — the four cards: chosen for variety from the catalogue's own records */}
      <FeaturedGrid
        locale={locale}
        items={featured}
        displayed={displayed}
        labels={{
          title: t('featured.title'),
          viewAll: ui('featuredAll'),
          details: ui('viewDetails'),
          noImage: ui('noImage'),
          unitHp: ui('unitHp'),
          unitSeconds: ui('unitSeconds'),
          zeroToHundred: ui('specZeroToHundred'),
          dash: ui('notAvailable'),
        }}
      />

      {/* 05 — the platform's figures, and the community card beside them */}
      <section className={s.band} aria-labelledby="v4-stats-title">
        <div className={`wrap ${s.bandGrid}`}>
          <div className={s.statsCard}>
            <h2 id="v4-stats-title" className={s.statsTitle}>
              {t('stats.title')}
            </h2>
            <ul className={s.stats}>
              <li>
                {icon(
                  <>
                    <circle
                      cx="12"
                      cy="12"
                      r="7.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                    <path
                      d="M4.7 12h14.6M12 4.5c3.4 3.6 3.4 11.4 0 15-3.4-3.6-3.4-11.4 0-15z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                  </>,
                )}
                <b>{counts.brands}</b>
                <span>{t('stats.brands')}</span>
              </li>
              <li>
                {icon(
                  <path
                    d="M4 16.5h16M6 16.5 8 9h8l2 7.5M7 19.5h2M15 19.5h2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />,
                )}
                <b>{counts.models}</b>
                <span>{t('stats.models')}</span>
              </li>
              <li>
                {icon(
                  <path
                    d="M14.6 6.4a3.6 3.6 0 0 1 4.5 4.5l-7.6 7.6-3.4.6.6-3.4 7.6-7.6z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />,
                )}
                <b>{counts.workshops}</b>
                <span>{t('stats.workshops')}</span>
              </li>
            </ul>
          </div>

          <div className={s.communityCard}>
            <h2 className={s.communityTitle}>{t('community.title')}</h2>
            <p className={s.communityLede}>{t('community.lede')}</p>
            <Link className={s.communityCta} prefetch={false} href={`/${locale}/community`}>
              {t('community.cta')}
            </Link>
          </div>
        </div>
      </section>

      {/* 06 — the closing band: the design's last call, pointed at the catalogue */}
      <section className={s.closing} aria-labelledby="v4-closing-title">
        <div className={`wrap ${s.closingInner}`}>
          <h2 id="v4-closing-title" className={s.closingTitle}>
            {t('closing.title')}
          </h2>
          <p className={s.closingLede}>{t('closing.lede')}</p>
          <Link className={s.closingCta} prefetch={false} href={`/${locale}/cars`}>
            {t('closing.cta')}
          </Link>
        </div>
      </section>
    </>
  );
}
