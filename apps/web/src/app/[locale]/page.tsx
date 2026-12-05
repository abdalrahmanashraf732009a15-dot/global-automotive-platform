import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { Latin, Mixed } from '@/components/werks/Mixed';
import {
  HeightSteps,
  PaintSwatches,
  PartCategories,
  WheelSet,
} from '@/components/werks/OptionThumb';

/* The approved information architecture, in the approved order:
 * 01 hero · 02 catalog · 03 studio · 04 modifications · 05 garage · 06 footer.
 * The footer is rendered by the locale layout so every route shares it.
 *
 * Every string comes from messages/<locale>.json under the `werks` namespace.
 * Nothing on this page is invented here: the six services and their order are
 * the ones the owner approved on 2026-12-04 (see docs/stage-04/IA).
 */

type Step = { n: string; t: string };
type Card = { k: string; h: string; p: string };

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('werks');

  const steps = t.raw('hero.steps') as Step[];
  const brands = t.raw('catalog.brands') as string[];
  const cards = t.raw('studio.cards') as Card[];
  const parts = t.raw('mods.parts') as string[];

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
        <div className="wrap">
          <div className="hero-copy">
            <p className="eyebrow">{t('hero.eyebrow')}</p>
            <h1 id="hero-title">
              {/* A line break renders no space, so the accessible name of the
                  headline read "exactlyas". The explicit space keeps the two
                  lines one sentence for screen readers and for copy and paste. */}
              <span className="l1">{t('hero.title1')}</span> <br />
              <span className="l2">{t('hero.title2')}</span>
            </h1>
            <p className="lede">{t('hero.lede')}</p>
            <div className="actions">
              <Link className="btn primary" href={`/${locale}/studio`}>
                {t('hero.ctaPrimary')}
              </Link>
              <Link className="btn ghost" href={`/${locale}/cars`}>
                {t('hero.ctaGhost')}
              </Link>
            </div>
          </div>
        </div>
        {/* The car is our own CC-BY coupe (docs/licenses/3d-models.json),
            rendered in the in-repo studio HDRI with a white rim light from
            behind. It is decoration: the headline and the lede carry the
            meaning, so it is a background image on an aria-hidden element
            rather than an <img> with an empty alt. */}
        <div className="hero-stage" aria-hidden="true" />
        <div className="wrap">
          <ul className="meta">
            {steps.map((s) => (
              <li key={s.n}>
                <span className="n">{s.n}</span>
                <span className="t">{s.t}</span>
              </li>
            ))}
          </ul>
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

      {/* 04 — modifications */}
      <section className="sec" id="modifications" aria-labelledby="mods-title">
        <div className="wrap">
          <div className="sec-head">
            <p>
              <span className="num">{t('mods.num')}</span>
              <span className="label">{t('mods.label')}</span>
            </p>
            <h2 id="mods-title">{t('mods.h2')}</h2>
            <p>
              <Mixed text={t('mods.p')} />
            </p>
          </div>
          <ul className="partrow">
            {parts.map((p) => (
              <li key={p}>
                <span>
                  <Latin>{p}</Latin>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 05 — garage */}
      <section className="sec" id="garage" aria-labelledby="garage-title">
        <div className="wrap garage-row">
          <div className="sec-head">
            <p>
              <span className="num">{t('garage.num')}</span>
              <span className="label">{t('garage.label')}</span>
            </p>
            <h2 id="garage-title">{t('garage.h2')}</h2>
            <p>{t('garage.p')}</p>
          </div>
          <p style={{ margin: 0 }}>
            <Link className="btn primary" href={`/${locale}/studio`}>
              {t('garage.cta')}
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}
