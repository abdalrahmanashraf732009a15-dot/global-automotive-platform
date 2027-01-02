import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import PageShell from '@/components/PageShell';
import { PartStatusBadge } from '@/components/PartStatusBadge';
import { StateBlock } from '@/components/StateBlock';
import { loadPart } from '@/lib/parts-catalogue';
import { categoryNameKey, genericNameKey } from '@/lib/part-labels';

/* A part can be unpublished after this page is rendered; a cached copy
   would keep a draft/unpublished row public. Read the API per request. */
export const dynamic = 'force-dynamic';

/**
 * One part. A part the API does not return is a 404 here, and the 404 is the
 * same one an unknown address gets: a draft leaves no trace, because the API
 * answers a draft exactly like a slug that does not exist.
 *
 * The read goes to the API from the server, with no web route in between. A read
 * that fails is not a 404 and not an empty part: the page renders the site's
 * unavailable block, because telling a visitor a part does not exist when the
 * catalogue could not be reached is a false statement about the catalogue.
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
  const loaded = await loadPart(slug);
  if (loaded.state !== 'ok') return {};
  const { part } = loaded;
  const t = await getTranslations({ locale, namespace: 'parts' });
  const nameKey = genericNameKey(part.name);
  const catKey = categoryNameKey(part.categoryCode);
  return {
    title: nameKey && t.has(nameKey as never) ? t(nameKey as never) : part.name,
    description: `${part.brandName} · ${
      catKey && t.has(catKey as never) ? t(catKey as never) : part.categoryName
    } · ${part.sku}`,
    alternates: {
      canonical: `/${locale}/parts/${slug}`,
      languages: { ar: `/ar/parts/${slug}`, en: `/en/parts/${slug}` },
    },
    other: {
      'parts-not-verified': part.verificationStatus !== 'verified' ? t('notVerified') : '',
    },
  };
}

export default async function PartPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'parts' });
  const states = await getTranslations({ locale, namespace: 'states' });
  const loaded = await loadPart(slug);
  if (loaded.state === 'notfound') notFound();

  if (loaded.state === 'unavailable') {
    return (
      <PageShell>
        <h1>{t('title')}</h1>
        <StateBlock
          kind="unavailable"
          title={loaded.timedOut ? states('timeoutTitle') : states('unavailableTitle')}
          body={loaded.timedOut ? states('timeoutBody') : states('unavailableBody')}
          hint={states('unavailableHint')}
          actions={
            <Link className="btn primary" href={`/${locale}/parts/${slug}`}>
              {states('retry')}
            </Link>
          }
        />
      </PageShell>
    );
  }

  const { part } = loaded;
  /* A generic description is translated; a trade designation is printed exactly as the
     maker wrote it. See lib/part-labels.ts. */
  const nameKey = genericNameKey(part.name);
  const name = nameKey && t.has(nameKey as never) ? t(nameKey as never) : part.name;
  /* The market category name («بوجيهات»), not the raw stored English
     category the API carries. */
  const catKey = categoryNameKey(part.categoryCode);
  const category = catKey && t.has(catKey as never) ? t(catKey as never) : part.categoryName;

  return (
    <PageShell>
      <article>
        <h1>{name}</h1>
        {part.verificationStatus !== 'verified' ? (
          <PartStatusBadge label={t('notVerified')} />
        ) : null}

        <div aria-label={t('image')}>
          <p>{part.hasImage ? t('imageUnavailable') : t('noImage')}</p>
        </div>

        <dl>
          <dt>{t('sku')}</dt>
          <dd>{part.sku}</dd>
          <dt>{t('brand')}</dt>
          <dd>{part.brandName}</dd>
          <dt>{t('category')}</dt>
          <dd>{category}</dd>
          {/* The source is always answered, never left blank: a row whose source is
              not on the allowlist says so, because an empty space where a source
              belongs reads as a defect in the page rather than as a decision. */}
          <dt>{t('source')}</dt>
          <dd className="parts-source" dir="auto">
            {part.sourceName ?? t('sourceWithheld')}
          </dd>
        </dl>

        {/* This text is the project's own copy, written from recorded values when the
            catalogue was built: the part type, the part number and the catalogue it was
            read from (docs/reports/m2-wp44-parts-report.md, licence reading
            `proprietary-source`: no page text, image or logo is reused). It is not a
            quotation and is not framed as one; attribution stays on the Source row
            above, where the allowlist governs it - and for the same reason the section
            is drawn only when that row may name its source: the sentence names the
            catalogue, so hiding the row and printing the sentence would disclose the
            same thing with one gate in front of it. */}
        {part.description && part.sourceName ? (
          <section className="parts-about" aria-labelledby="parts-about-title">
            <h2 id="parts-about-title">{t('aboutPart')}</h2>
            <p className="parts-description" dir="auto">
              {part.description}
            </p>
          </section>
        ) : null}
      </article>
    </PageShell>
  );
}
