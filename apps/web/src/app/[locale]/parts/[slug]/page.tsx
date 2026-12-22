import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { PartStatusBadge } from '@/components/PartStatusBadge';
import { getPart } from '@/lib/api';

export const revalidate = 60;

/**
 * One part. A part the API does not return is a 404 here, and the 404 is the
 * same one an unknown address gets: a draft leaves no trace, because the API
 * answers a draft exactly like a slug that does not exist.
 *
 * No price: parts carry none in this schema and order 060 keeps prices out of
 * the catalogue. No image: a placeholder stands where a picture would be, and
 * nothing generates one.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const part = await getPart(slug);
  if (!part) return {};
  const t = await getTranslations({ locale, namespace: 'parts' });
  return {
    title: part.name,
    description: `${part.brandName} · ${part.categoryName} · ${part.sku}`,
    alternates: {
      canonical: `/${locale}/parts/${slug}`,
      languages: { ar: `/ar/parts/${slug}`, en: `/en/parts/${slug}` },
    },
    other: {
      'parts-not-verified': part.verificationStatus === 'unverified' ? t('notVerified') : '',
    },
  };
}

export default async function PartPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const part = await getPart(slug);
  if (!part) notFound();
  const t = await getTranslations({ locale, namespace: 'parts' });

  return (
    <PageShell>
      <article>
        <h1>{part.name}</h1>
        {part.verificationStatus === 'unverified' ? (
          <PartStatusBadge label={t('notVerified')} />
        ) : null}

        <div aria-label={t('image')}>{part.hasImage ? null : <p>{t('noImage')}</p>}</div>

        <dl>
          <dt>{t('sku')}</dt>
          <dd>{part.sku}</dd>
          <dt>{t('brand')}</dt>
          <dd>{part.brandName}</dd>
          <dt>{t('category')}</dt>
          <dd>{part.categoryName}</dd>
          {/* The source is always answered, never left blank: a row whose source is
              not on the allowlist says so, because an empty space where a source
              belongs reads as a defect in the page rather than as a decision. */}
          <dt>{t('source')}</dt>
          <dd className="parts-source" dir="auto">
            {part.sourceName ?? t('sourceWithheld')}
          </dd>
        </dl>

        {/* The description is the source's own English text, so it is shown as a
            quotation with the source named above it rather than as this page's own
            words. Nothing is translated here and nothing is stored twice. */}
        {part.description ? (
          <figure className="parts-quote">
            <figcaption>{t('descriptionFromSource')}</figcaption>
            <blockquote dir="auto">
              <p className="parts-description">{part.description}</p>
            </blockquote>
          </figure>
        ) : null}
      </article>
    </PageShell>
  );
}
