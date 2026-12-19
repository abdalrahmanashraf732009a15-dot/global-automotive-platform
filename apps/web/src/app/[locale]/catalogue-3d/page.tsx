import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { catalogueCards, catalogueSummary } from '@/lib/catalogue';
import { creditFor, creditLine } from '@/lib/model-credit';

/**
 * The 3D catalogue as a grid: one card per model the gate publishes, with the render
 * the pipeline produced and a link straight into the studio on that car.
 *
 * The list is not written here. `lib/catalogue` reads the two manifests that already
 * exist — the published catalogue and the asset manifest the studio viewer loads — so
 * a card can only appear if the model was published and the viewer can open it, and
 * the counts under the title are the manifest's own numbers rather than a literal
 * that goes stale the moment the owner's gate decision changes the set (order 097,
 * section 10).
 */

const cards = catalogueCards();
const summary = catalogueSummary(cards);

function megabytes(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  await params;
  const tiers =
    summary.lodTiers.min === summary.lodTiers.max
      ? `${summary.lodTiers.min}`
      : `${summary.lodTiers.min}-${summary.lodTiers.max}`;
  return {
    title: `3D catalogue — ${summary.cards} models`,
    description: `${summary.cards} published stock car models, ${tiers} LOD tiers each.`,
    robots: { index: false, follow: false },
  };
}

export default async function Catalogue3DPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'catalogue3d' });
  const byCar = new Map<string, number>();
  for (const c of cards) byCar.set(c.name, (byCar.get(c.name) ?? 0) + 1);
  const lodLine =
    summary.lodTiers.min === summary.lodTiers.max
      ? t('lodTiers', { count: summary.lodTiers.min })
      : t('lodTiersRange', { min: summary.lodTiers.min, max: summary.lodTiers.max });

  return (
    <main className="wrap cat3d" data-card-count={cards.length} data-published={summary.published}>
      <header className="cat3d-head">
        <h1>{t('title')}</h1>
        <p className="cat3d-summary">
          {t('summary', { models: cards.length, cars: byCar.size, lods: lodLine })}
        </p>
        {/* What the page is not showing, in the manifest's own numbers: a model the
            gate rejects is counted here, never drawn as a card that looks ready. */}
        <p className="cat3d-gate" data-gate-note="1">
          {t('gateNote', {
            published: summary.published,
            excluded: summary.excluded,
            flat: summary.flat,
            pending: summary.pendingGate,
            measured: summary.measured,
          })}
        </p>
      </header>
      <ul className="cat3d-grid">
        {cards.map((card, index) => {
          const credit = creditFor(card.id);
          /* The first row is what a phone sees without scrolling: it loads eagerly, and
             everything below it waits until the visitor reaches it. */
          const eager = index < 3;
          return (
            <li key={card.id} data-asset={card.id} data-state={card.state} className="cat3d-card">
              {card.render ? (
                <img
                  className="cat3d-img"
                  src={card.render}
                  alt={`${card.name}${card.years ? ` ${card.years}` : ''}`}
                  width={520}
                  height={325}
                  loading={eager ? 'eager' : 'lazy'}
                  decoding="async"
                />
              ) : (
                <span className="cat3d-noimg">{t('noRender')}</span>
              )}
              <div className="cat3d-body">
                <strong className="cat3d-name">
                  {/* One link per card, stretched over it by the stylesheet. The card
                      used to be an <a> around everything, which put the licence link
                      inside it: nested anchors are invalid, and React answered the
                      catalogue with a hydration error on every load. */}
                  {card.state === 'ready' ? (
                    <Link
                      className="cat3d-stretch"
                      href={`/${locale}/studio?model=${encodeURIComponent(card.id)}`}
                    >
                      {card.name}
                    </Link>
                  ) : (
                    card.name
                  )}
                </strong>
                <span className="cat3d-meta">
                  {[card.years, card.generation].filter(Boolean).join(' · ')}
                </span>
                {/* LOD information comes from the files the manifest lists, not from a
                    sentence in the header that says "three tiers" whatever the data says. */}
                <span className="cat3d-lod" data-lod-tiers={card.lodTiers}>
                  {t('cardLods', { count: card.lodTiers, size: megabytes(card.lodBytes) })}
                </span>
                {/* The licence obligation, beside the model it belongs to (order 073):
                    the work, its author and a link to the licence text. */}
                <span
                  className="catalogue-credit"
                  data-model-credit={credit?.id ?? card.id}
                  dir="ltr"
                >
                  {credit ? (
                    <>
                      {creditLine(credit)} ·{' '}
                      {credit.licenceUrl ? (
                        <a
                          href={credit.licenceUrl}
                          rel="license noopener noreferrer"
                          target="_blank"
                        >
                          {credit.licence}
                        </a>
                      ) : (
                        credit.licence
                      )}
                    </>
                  ) : (
                    (card.licence?.label ?? '')
                  )}
                </span>
                {card.state === 'ready' ? (
                  <span className="cat3d-open">{t('openInStudio')}</span>
                ) : (
                  <span className="cat3d-state" data-state="unloadable">
                    {t('unloadable')}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
