import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { Chev, FeatureIcon } from '@/components/werks/Icons';
import { Latin, Mixed } from '@/components/werks/Mixed';
import { SectionsRow } from '@/components/werks/SectionsRow';
import {
  HeightSteps,
  PaintSwatches,
  PartCategories,
  WheelSet,
} from '@/components/werks/OptionThumb';

/* The owner's own reference design for the home page, applied 2026-12-07:
 * 01 hero · service strip · main sections · 02 catalog · 03 studio ·
 * 04 modifications · 05 garage · footer.
 * The footer is rendered by the locale layout so every route shares it.
 *
 * The catalog and studio bands are the approved design's own bands. An earlier
 * version of this page dropped them because the owner's laptop reference drawing
 * covered only the hero, the sections strip and the two later bands, and that
 * omission was taken as the new shape without asking. The owner has ruled the
 * removal unapproved: both bands are back, each with a link to the page it
 * introduces. Nothing on this page is invented here: every string comes from
 * messages/<locale>.json under the `werks` namespace.
 */

type Feature = { k: string; t: string; s: string };
type SectionCard = { t: string };
type StudioCard = { k: string; h: string; p: string };

/* The hero photographs, in one place. The owner supplied two frames on
   2026-12-06: a wide desktop frame (1916x821) and a tall mobile frame
   (1429x1100) composed with empty space below the car for the copy. Each is
   encoded into six files per direction and nothing else has to change:
   hero-<dir>-desktop.{avif,webp,jpg} at the frame's own size, and
   hero-<dir>-mobile-{780,1000}.{avif,webp,jpg} downscaled from the mobile
   frame. Arabic uses the mirrored frame in both cases. The owner asked on
   2026-12-07 that the mobile frames stay exactly as they are. */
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

  const features = t.raw('features') as Feature[];
  const sections = t.raw('sections.items') as SectionCard[];
  const parts = t.raw('mods.parts') as string[];

  /* The six card pictures are cut from the owner's own reference mockups, in the
     order the sections are listed: exterior, performance, exhaust, tyres, wash,
     film. Five came from his earlier mockup; the film card is cut from the home
     reference he sent on 2026-12-07. They are his asset, not a stock licence,
     and they live beside the page under public/images/sections and
     public/images/home. */
  const sectionImages = ['exterior', 'performance', 'exhaust', 'tyres', 'wash', 'film'];

  /* The two approved bands. The catalog band lists the marques wave 1 carries;
     the studio band previews the four steps, each with a picture of the thing it
     sells (the studio's own paints, its three wheel designs, and diagrams for
     the two steps the viewer does not implement yet). */
  const brands = t.raw('catalog.brands') as string[];
  const cards = t.raw('studio.cards') as StudioCard[];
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
            <p className="eyebrow">
              <span>{t('hero.eyebrow')}</span>
            </p>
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
                  the nav. */}
              <Link className="btn primary" href={`/${locale}/cars`}>
                {t('hero.ctaCatalog')}
                <Chev className="chev" />
              </Link>
            </div>
            {/* The reference carries three carousel dots under the call to
                action. There is one hero frame today, so they are drawn as the
                reference's indicator and nothing else: no second slide to move
                to, and no control that would do nothing when clicked. */}
            <ul className="hero-dots" aria-hidden="true">
              <li className="is-on" />
              <li />
              <li />
            </ul>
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
      <div className="wrap">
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
      </div>

      {/* The main sections */}
      <section className="sec sec-sections" id="sections" aria-labelledby="sections-title">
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
          <SectionsRow
            label={t('sections.title')}
            prevLabel={t('sections.prev')}
            nextLabel={t('sections.next')}
            locale={locale}
            items={sections.map((s, i) => ({
              label: s.t,
              image:
                sectionImages[i] === 'film'
                  ? '/images/home/film.jpg'
                  : `/images/sections/${sectionImages[i]}.jpg`,
            }))}
          />
        </div>
      </section>

      {/* 02 — catalog */}
      <section className="sec sec-band" id="catalog" aria-labelledby="catalog-title">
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
            {/* The band's own way in: the catalogue is where every marque it
                names is actually listed. */}
            <p>
              <Link className="pill" href={`/${locale}/cars`}>
                {t('sections.all')}
                <Chev className="chev" />
              </Link>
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
      <section className="sec sec-band" id="studio" aria-labelledby="studio-title">
        <div className="wrap">
          <div className="sec-head">
            <p>
              <span className="num">{t('studio.num')}</span>
              <span className="label">{t('studio.label')}</span>
            </p>
            <h2 id="studio-title">{t('studio.h2')}</h2>
            <p>{t('studio.p')}</p>
            <p>
              <Link className="pill" href={`/${locale}/studio`}>
                {t('sections.all')}
                <Chev className="chev" />
              </Link>
            </p>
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
      <section className="sec sec-band" id="modifications" aria-labelledby="mods-title">
        <div className="wrap">
          <article className="band">
            <div className="band-body">
              <p className="band-kicker">
                <span className="dash" aria-hidden="true" />
                <span className="band-label">{t('mods.label')}</span>
                <span className="band-num">{t('mods.num')}</span>
              </p>
              <h2 id="mods-title">
                {t('mods.h2a')} <br />
                <span className="accent">{t('mods.h2b')}</span>
              </h2>
              <p className="band-p">
                <Mixed text={t('mods.p')} />
              </p>
              <ul className="brandrow">
                {parts.map((p) => (
                  <li key={p}>
                    <Latin>{p}</Latin>
                  </li>
                ))}
              </ul>
            </div>
            <div className="band-media">
              <img
                src="/images/home/mods.jpg"
                alt={t('mods.artAlt')}
                width={770}
                height={358}
                loading="lazy"
                decoding="async"
              />
            </div>
          </article>
        </div>
      </section>

      {/* 05 — garage */}
      <section className="sec sec-band" id="garage" aria-labelledby="garage-title">
        <div className="wrap">
          <article className="band">
            <div className="band-body">
              <p className="band-kicker">
                <span className="dash" aria-hidden="true" />
                <span className="band-label">{t('garage.label')}</span>
                <span className="band-num">{t('garage.num')}</span>
              </p>
              <h2 id="garage-title">
                {t('garage.h2a')} <br />
                <span className="accent">{t('garage.h2b')}</span>
              </h2>
              <p className="band-p">{t('garage.p')}</p>
            </div>
            <div className="band-media">
              <img
                src="/images/home/garage.jpg"
                alt={t('garage.artAlt')}
                width={770}
                height={278}
                loading="lazy"
                decoding="async"
              />
              <Link className="btn primary band-cta" href={`/${locale}/studio`}>
                {t('garage.cta')}
                <Chev className="chev" />
              </Link>
            </div>
          </article>
        </div>
      </section>
    </>
  );
}
