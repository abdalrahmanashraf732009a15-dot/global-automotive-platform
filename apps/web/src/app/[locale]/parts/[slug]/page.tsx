import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import PageShell from '@/components/PageShell';
import { PartStatusBadge } from '@/components/PartStatusBadge';
import { StateBlock } from '@/components/StateBlock';
import { loadPart } from '@/lib/parts-catalogue';
import { genericNameKey } from '@/lib/part-labels';

export const revalidate = 60;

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
  /* A generic description is translated; a trade designation is printed exactly as
     the maker wrote it. See lib/part-labels.ts. */
  const nameKey = genericNameKey(part.name);
  const name = nameKey && t.has(nameKey as never) ? t(nameKey as never) : part.name;

  return (
    <PageShell>
      <article>
        <h1>{name}</h1>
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
          {/* Three states, drawn differently, because they mean different things: a
              source the allowlist publishes, a source the policy withholds (no name,
              no link, no date - each of those would name it), and a row that records
              no source at all. */}
          <dt>{t('source')}</dt>
          <dd className="parts-source" dir="auto">
            {part.sourceState === 'shown' && part.sourceName ? (
              <>
                <span>{part.sourceName}</span>{' '}
                {part.sourceUrl ? (
                  <a href={part.sourceUrl} rel="noopener noreferrer nofollow" target="_blank">
                    {t('sourceLink')}
                  </a>
                ) : null}{' '}
                {part.sourceFetchedAt ? (
                  <small>{t('sourceDate', { date: part.sourceFetchedAt.slice(0, 10) })}</small>
                ) : null}
              </>
            ) : part.sourceState === 'blocked' ? (
              <span>{t('sourceBlocked')}</span>
            ) : (
              <span>{t('sourceMissing')}</span>
            )}
          </dd>
        </dl>

        {/* This text is the project's own copy, written from recorded values when the
            feed was built: the type, the part code, the catalogue it was read from and
            the printed page (docs/reports/m2-wp44-parts-report.md, licence reading
            `proprietary-source`: no page text, image or logo is reused). It is not a
            quotation and is not framed as one; attribution stays on the Source row
            above, where the allowlist governs it. Drawn only for a source the allowlist
            publishes, because the copy names the catalogue it came from. */}
        {part.description && part.sourceState === 'shown' ? (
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
