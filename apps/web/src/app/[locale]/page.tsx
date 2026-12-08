import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { Chev } from '@/components/werks/Icons';
import { CarArt } from '@/components/werks/CarArt';
import { Latin, Mixed } from '@/components/werks/Mixed';
import {
  HeightSteps,
  PaintSwatches,
  PartCategories,
  WheelSet,
} from '@/components/werks/OptionThumb';

/* First-launch scope (owner decision 2026-12-08): hero, catalog, studio and a
 * clearly marked "coming soon" modifications block. The garage, the build
 * comparison, the feature-claims strip and the category cards are not on the
 * page: none of them exists yet, and nothing here links to a feature that does
 * not work. The footer is rendered by the locale layout.
 *
 * Every string comes from messages/<locale>.json under the `werks` namespace.
 */

type Card = { k: string; h: string; p: string };

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('werks');

  const brands = t.raw('catalog.brands') as string[];
  const cards = t.raw('studio.cards') as Card[];

  /* Standard 5: every option card carries a preview of the thing it sells, in the
     same order as the four studio steps. The previews are the studio's own
     paints, the three wheel designs it ships, and diagrams for the two steps the
     3D viewer does not implement yet. */
  const thumbs = [
    <PaintSwatches key="paint" label={t('thumbs.paint')} />,
    <WheelSet key="wheels" label={t('thumbs.wheels')} />,
    <HeightSteps key="height" label={t('thumbs.height')} />,
    <PartCategories key="parts" label={t('thumbs.parts')} />,
  ];

  return (
    <>
      {/* 01 — hero */}
      <section className="hero" aria-labelledby="hero-title">
        <div className="wrap hero-inner">
          <div className="hero-copy">
            <p className="eyebrow">{t('hero.eyebrow')}</p>
            <h1 id="hero-title">
              {/* A line break renders no space, so the accessible name of the
                  headline read "exactlyas". The explicit space keeps the two
                  lines one sentence for screen readers and for copy and paste. */}
              {t('hero.title1')} <br />
              <span className="accent">{t('hero.title2')}</span>
            </h1>
            <p className="lede">{t('hero.lede')}</p>
            <div className="actions">
              {/* One call to action, and it goes to the catalogue: the cars are
                  what the site actually holds. The studio stays one click away in
                  the nav and in the garage section below. */}
              <Link className="btn primary" href={`/${locale}/cars`}>
                {t('hero.ctaCatalog')}
                <Chev className="chev" />
              </Link>
            </div>
          </div>
          {/* PLACEHOLDER: no hero photograph has a documented licence or a written
              permission for commercial use, so the hero shows a drawn car and says so.
              Replace it only when a written permission tied to the file name exists
              (docs/licenses/IMAGE-LOG.md). */}
          <div className="hero-media hero-placeholder">
            <CarArt label={t('hero.artAlt')} />
            <span className="ph-tag" aria-hidden="true">
              PLACEHOLDER
            </span>
          </div>
        </div>
      </section>

      {/* 02 — catalog */}
      <section className="sec" id="catalog" aria-labelledby="catalog-title">
        <div className="wrap">
          <div className="sec-head">
            <p>
              <span className="num">{t('catalog.num')}</span>
              <span className="label">{t('catalog.label')}</span>
            </p>
            <h2 id="catalog-title">{t('catalog.h2')}</h2>
            <p>
              <Mixed text={t('catalog.p')} />
            </p>
          </div>
          <ul className="brands">
            {brands.map((b) => (
              <li className="brand-item" key={b}>
                <span className="bn">
                  <Latin>{b}</Latin>
                </span>
                <em>{t('catalog.wave')}</em>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 03 — studio */}
      <section className="sec" id="studio" aria-labelledby="studio-title">
        <div className="wrap">
          <div className="sec-head">
            <p>
              <span className="num">{t('studio.num')}</span>
              <span className="label">{t('studio.label')}</span>
            </p>
            <h2 id="studio-title">{t('studio.h2')}</h2>
            <p>{t('studio.p')}</p>
          </div>
          <div className="grid4">
            {cards.map((c, i) => (
              <article key={c.k}>
                {thumbs[i]}
                <span className="k">{c.k}</span>
                <h3>{c.h}</h3>
                <p>{c.p}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 03 — modifications: shown only as "coming soon", with no button or link. */}
      <section className="sec" id="modifications" aria-labelledby="mods-title">
        <div className="wrap">
          <div className="sec-head">
            <p>
              <span className="num">{t('mods.num')}</span>
              <span className="label">{t('mods.label')}</span>
            </p>
            <h2 id="mods-title">{t('mods.h2')}</h2>
            <p>{t('mods.p')}</p>
          </div>
        </div>
      </section>
    </>
  );
}
