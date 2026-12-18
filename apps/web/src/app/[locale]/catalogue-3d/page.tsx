import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import manifest from '@/data/catalogue-3d.json';
import { creditFor, creditLine } from '@/lib/model-credit';

/**
 * The 3D catalogue as a grid: one card per model that actually shipped, with the
 * render the pipeline produced and a link straight into the studio on that car.
 *
 * The list is the asset manifest itself, not a second hand-written list, so a model
 * can only appear here if its GLB and its renders exist and are described by the
 * manifest the viewer loads. Renders and LOD files live in the public dataset repo;
 * the manifest carries their absolute URLs.
 */

type Asset = {
  id: string;
  car?: string;
  model?: string;
  years?: string;
  generation?: string;
  render?: string;
  interiorRender?: string;
  license_type?: string;
  source_url?: string;
  lods?: { level: number; file: string; url?: string; bytes?: number }[];
};

const assets = (manifest as { assets: Asset[] }).assets;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  await params;
  return {
    title: `3D catalogue — ${assets.length} models`,
    description: `${assets.length} stock car models with three LOD tiers each.`,
    robots: { index: false, follow: false },
  };
}

export default async function Catalogue3DPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'catalogue3d' });
  const byCar = new Map<string, number>();
  for (const a of assets) byCar.set(a.car ?? a.id, (byCar.get(a.car ?? a.id) ?? 0) + 1);

  return (
    <main className="wrap" style={{ padding: '32px 0 64px' }}>
      <h1 style={{ margin: '0 0 6px', fontSize: 28 }}>{t('title')}</h1>
      <p style={{ margin: '0 0 24px', opacity: 0.75 }}>
        {t('summary', { models: assets.length, cars: byCar.size })}
      </p>
      <ul
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
          gap: 16,
        }}
      >
        {assets.map((a) => {
          const credit = creditFor(a.id);
          return (
            <li
              key={a.id}
              data-asset={a.id}
              style={{ border: '1px solid #e5e5e5', borderRadius: 12, overflow: 'hidden' }}
            >
              <Link
                href={`/studio?model=${encodeURIComponent(a.id)}`}
                style={{ display: 'block', color: 'inherit', textDecoration: 'none' }}
              >
                {a.render ? (
                  <img
                    src={a.render}
                    alt={`${a.car ?? a.id} ${a.years ?? ''}`}
                    width={520}
                    height={325}
                    style={{
                      display: 'block',
                      width: '100%',
                      height: 'auto',
                      background: '#f4f4f4',
                    }}
                  />
                ) : null}
                <div style={{ padding: '10px 12px' }}>
                  <strong style={{ display: 'block', fontSize: 15 }}>{a.car ?? a.id}</strong>
                  <span style={{ fontSize: 13, opacity: 0.7 }}>
                    {[a.years, a.generation].filter(Boolean).join(' · ')}
                  </span>
                  {/* The licence obligation, beside the model it belongs to (order 073):
                    the work, its author and a link to the licence text. */}
                  {credit ? (
                    <span
                      className="catalogue-credit"
                      data-model-credit={credit.id}
                      dir="ltr"
                      style={{ display: 'block', fontSize: 12, opacity: 0.8, marginTop: 4 }}
                    >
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
                    </span>
                  ) : (
                    <span style={{ display: 'block', fontSize: 12, opacity: 0.8, marginTop: 4 }}>
                      {a.license_type?.toUpperCase()}
                    </span>
                  )}
                  <span style={{ display: 'block', fontSize: 12, opacity: 0.8, marginTop: 4 }}>
                    {t('openInStudio')}
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
