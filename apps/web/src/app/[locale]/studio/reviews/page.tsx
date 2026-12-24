import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import reviewsFile from '../../../../../../../data/models/reviews.json';

/**
 * The review page (order 068 §1, 18 Dec 2026).
 *
 * The order made two judgements part of the review record: whether the model is stock and
 * whether it reads as real. This page is where a reviewer and the owner read that record, so
 * a review that does not carry them is visible as incomplete instead of passing quietly. It
 * renders `data/models/reviews.json` as it stands; it does not judge anything itself, and a
 * review with no recorded judgement shows "not recorded" rather than a default.
 */

type Review = {
  uid?: string;
  title?: string;
  watermark?: string;
  mesh?: string;
  interior?: string;
  stock?: string;
  realistic?: string;
  reviewed_at?: string;
  reviewer?: string;
  note?: string;
  evidence?: string[];
};

const REVIEWS = ((reviewsFile as { reviews?: Record<string, Review> }).reviews ?? {}) as Record<
  string,
  Review
>;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'studioReviews' });
  // An internal review record: kept out of the index, like the studio it belongs to.
  return { title: t('title'), robots: { index: false, follow: false } };
}

const rowStyle = {
  borderBottom: '1px solid var(--gap-line, #e2e8f0)',
  padding: '10px 8px',
  verticalAlign: 'top',
  textAlign: 'start',
} as const;

export default async function StudioReviews({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('studioReviews');

  const entries = Object.entries(REVIEWS);
  const value = (raw: string | undefined) => (raw && raw.length > 0 ? raw : t('notRecorded'));

  return (
    <PageShell>
      <h1>{t('title')}</h1>
      <p style={{ margin: '0 0 6px', maxWidth: '70ch' }}>{t('intro')}</p>
      <p style={{ margin: '0 0 18px', fontSize: 14 }} data-review-count={entries.length}>
        {t('count', { count: entries.length })}
      </p>
      {entries.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 15 }}>
          <caption style={{ textAlign: 'start', paddingBottom: 8 }}>{t('title')}</caption>
          <thead>
            <tr>
              {[
                'fieldModel',
                'fieldStock',
                'fieldRealistic',
                'fieldInterior',
                'fieldWatermark',
                'fieldMesh',
                'fieldReviewed',
                'fieldReviewer',
              ].map((key) => (
                <th key={key} scope="col" style={{ ...rowStyle, fontWeight: 600 }}>
                  {t(key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map(([sha256, review]) => (
              <tr key={sha256} data-review-sha={sha256.slice(0, 12)}>
                <td style={rowStyle}>
                  <span dir="ltr">{review.title ?? review.uid ?? sha256.slice(0, 12)}</span>
                  {review.note ? (
                    <details style={{ marginTop: 6 }}>
                      <summary style={{ cursor: 'pointer', fontSize: 13 }}>
                        {t('fieldNote')}
                      </summary>
                      <p style={{ margin: '6px 0 0', fontSize: 13, maxWidth: '52ch' }}>
                        {review.note}
                      </p>
                    </details>
                  ) : null}
                </td>
                <td style={rowStyle} data-review-stock={value(review.stock)}>
                  {value(review.stock)}
                </td>
                <td style={rowStyle} data-review-realistic={value(review.realistic)}>
                  {value(review.realistic)}
                </td>
                <td style={rowStyle}>{value(review.interior)}</td>
                <td style={rowStyle}>{value(review.watermark)}</td>
                <td style={rowStyle}>{value(review.mesh)}</td>
                <td style={rowStyle}>
                  <span dir="ltr">{value(review.reviewed_at)}</span>
                </td>
                <td style={rowStyle}>
                  <span dir="ltr">{value(review.reviewer)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </PageShell>
  );
}
