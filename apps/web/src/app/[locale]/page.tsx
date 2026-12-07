import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { Chev, FeatureIcon } from '@/components/werks/Icons';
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
 * The identity adds two bands the reference design carries: the four-item
 * features strip under the hero, and the main-sections strip above the catalog.
 * Neither invents a claim: the features are the four the reference names, and
 * the five section cards carry their labels only. They are not links, because
 * the site has no page per category yet, and a card that looks clickable but
 * leads nowhere is worse than a card that does not pretend.
 *
 * Every string comes from messages/<locale>.json under the `werks` namespace.
 * Nothing on this page is invented here: the six services and their order are
 * the ones the owner approved on 2026-12-04 (see docs/stage-04/IA).
 */

type Card = { k: string; h: string; p: string };
type Feature = { k: string; t: string; s: string };
type SectionCard = { t: string };

/* The hero photographs, in one place. The owner supplied two frames on
   2026-12-06: a wide desktop frame (1916x821) and a tall mobile frame
   (1429x1100) composed with empty space below the car for the copy. Each is
   encoded into six files per direction and nothing else has to change:
   hero-<dir>-desktop.{avif,webp,jpg} at the frame's own size, and
   hero-<dir>-mobile-{780,1000}.{avif,webp,jpg} downscaled from the mobile
   frame. Arabic uses the mirrored frame in both cases. */
const HERO = {
  rtl: { desktop: '/images/hero/hero-rtl-desktop', mobile: '/images/hero/hero-rtl-mobile' },
  ltr: { desktop: '/images/hero/hero-ltr-desktop', mobile: '/images/hero/hero-ltr-mobile' },
} as const;

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('werks');

  /* The hero photograph is picked by the page's writing direction, not flipped
     in CSS. The car stands on the side away from the copy: Arabic is RTL with
     the copy on the right, so the car is on the left; English is LTR with the
     copy on the left, so the car is on the right. The Arabic frame is a
     horizontal mirror of the owner's image, saved as its own file. */
  const hero = HERO[locale === 'ar' ? 'rtl' : 'ltr'];

  const brands = t.raw('catalog.brands') as string[];
  const cards = t.raw('studio.cards') as Card[];
  const parts = t.raw('mods.parts') as string[];
  const features = t.raw('features') as Feature[];
  const sections = t.raw('sections.items') as SectionCard[];

  /* The five card pictures are cut from the owner's own reference mockup
     (/downloads/image-e52f028a.jpg), in the order the sections are listed:
     exterior, performance, exhaust, tyres, wash. They are his asset, not a
     stock licence, and they live beside the page under public/images/sections. */
  const sectionImages = ['exterior', 'performance', 'exhaust', 'tyres', 'wash'];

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
          {/* The hero photographs are the owner's own pair, supplied in chat
              on 2026-12-06: desktop 1916x821, mobile 1429x1100. The Arabic
              locale uses a horizontal mirror of each, saved as its own file,
              so the car sits on the left away from the RTL copy. Rights status
              is OWNER STATEMENT, NEEDS VERIFICATION; see
              docs/licenses/images.json and docs/licenses/IMAGE-LOG.md. */}
          <div className="hero-media">
            <picture>
              {/* The owner's own tall mobile frame per direction, so the band
                  at 390 holds the whole car and the copy sits below it on the
                  near-black space he left for it. Never the wide file
                  squashed. */}
              <source
                media="(max-width: 1100px)"
                sizes="100vw"
                srcSet={`${hero.mobile}-780.avif 780w, ${hero.mobile}-1000.avif 1000w`}
                type="image/avif"
              />
              <source
                media="(max-width: 1100px)"
                sizes="100vw"
                srcSet={`${hero.mobile}-780.webp 780w, ${hero.mobile}-1000.webp 1000w`}
                type="image/webp"
              />
              {/* A browser with neither AVIF nor WebP gets the mobile JPEG at
                  the mobile width, not the wide file squeezed into the band. */}
              <source
                media="(max-width: 1100px)"
                sizes="100vw"
                srcSet={`${hero.mobile}-780.jpg 780w, ${hero.mobile}-1000.jpg 1000w`}
                type="image/jpeg"
              />
              <source srcSet={`${hero.desktop}.avif`} type="image/avif" />
              <source srcSet={`${hero.desktop}.webp`} type="image/webp" />
              <img
                className="hero-photo"
                src={`${hero.desktop}.jpg`}
                alt={t('hero.artAlt')}
                width={1916}
                height={821}
                decoding="async"
                fetchPriority="high"
              />
            </picture>
          </div>
        </div>
      </section>

      {/* The four-service strip */}
      <ul className="features">
        {features.map((f) => (
          <li key={f.k}>
            <FeatureIcon name={f.k} />
            <span>
              <b className="f-t">{f.t}</b>
              <span className="f-s">{f.s}</span>
            </span>
          </li>
        ))}
      </ul>

      {/* The main sections */}
      <section className="sec" id="sections" aria-labelledby="sections-title">
        <div className="wrap">
          <div className="sec-head sec-head-row">
            <h2 id="sections-title">{t('sections.title')}</h2>
            {/* The pill goes to the catalogue: the categories themselves have no
                page yet, and the catalogue is where every one of them is listed. */}
            <Link className="pill" href={`/${locale}/cars`}>
              {t('sections.all')}
              <Chev className="chev" />
            </Link>
          </div>
          <ul className="cards5">
            {sections.map((s, i) => (
              <li className="sec-card" key={s.t}>
                <Link className="sec-card-link" href={`/${locale}/cars`}>
                  <img
                    src={`/images/sections/${sectionImages[i]}.jpg`}
                    alt=""
                    width={506}
                    height={196}
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="sec-label">{s.t}</span>
                  <span className="sec-go" aria-hidden="true">
                    <Chev className="chev" />
                  </span>
                </Link>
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
