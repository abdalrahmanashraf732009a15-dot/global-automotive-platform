import { getTranslations } from 'next-intl/server';
import report from '@/data/data-quality-report.json';

/**
 * The data-quality dashboard (order 044, WP23).
 *
 * The numbers are not fetched at request time and none of them are invented here: they are the
 * committed output of `scripts/ci/validate-all-data.ts`, which runs fifteen checks over
 * `data/vehicles/**` and the export built from it, and writes
 * `apps/web/src/data/data-quality-report.json`. A page that recomputed them per request would
 * report a different dataset from the one a reviewer read, so the report carries a fingerprint
 * of the input files instead, and the page prints that fingerprint.
 *
 * A server component with no client JavaScript: it is a table, and a table does not need any.
 */
const TONE: Record<string, 'success' | 'warning' | 'error'> = {
  pass: 'success',
  review: 'warning',
  fail: 'error',
};

export async function QualityDashboard({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'admin.quality' as never });
  const { dataset, coverage, checks, totals } = report;
  const status = totals.errors > 0 ? 'fail' : totals.review > 0 ? 'review' : 'pass';

  return (
    <>
      <p className="quality-status" data-tone={TONE[status]}>
        {t(`status.${status}` as never)}
      </p>

      <dl className="quality-totals">
        <div>
          <dt>{t('totals.checks' as never)}</dt>
          <dd dir="ltr">{totals.checks}</dd>
        </div>
        <div>
          <dt>{t('totals.errors' as never)}</dt>
          <dd dir="ltr">{totals.errors}</dd>
        </div>
        <div>
          <dt>{t('totals.review' as never)}</dt>
          <dd dir="ltr">{totals.review}</dd>
        </div>
        <div>
          <dt>{t('totals.models' as never)}</dt>
          <dd dir="ltr">{dataset.models}</dd>
        </div>
        <div>
          <dt>{t('totals.variants' as never)}</dt>
          <dd dir="ltr">{dataset.variants}</dd>
        </div>
        <div>
          <dt>{t('totals.values' as never)}</dt>
          <dd dir="ltr">{dataset.values}</dd>
        </div>
      </dl>

      <div className="quality-table-wrap">
        <table className="quality-table">
          <caption>{t('checksTitle' as never)}</caption>
          <thead>
            <tr>
              <th scope="col">{t('columns.check' as never)}</th>
              <th scope="col">{t('columns.status' as never)}</th>
              <th scope="col">{t('columns.measured' as never)}</th>
              <th scope="col">{t('columns.findings' as never)}</th>
            </tr>
          </thead>
          <tbody>
            {checks.map((check) => (
              <tr key={check.id}>
                <th scope="row">{t(`checks.${check.id}` as never)}</th>
                <td>
                  <span className="quality-flag" data-tone={TONE[check.status]}>
                    {t(`status.${check.status}` as never)}
                  </span>
                </td>
                {/* The measurement line is the validation script's own output, in the
                    repository's working language. It is marked as English and LTR so it
                    renders as a measurement inside the Arabic page instead of being
                    re-ordered by the bidi algorithm. */}
                <td>
                  <span dir="ltr" lang="en">
                    {check.measured}
                  </span>
                </td>
                <td dir="ltr">
                  {check.errors} / {check.review}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="quality-coverage">
        <section>
          <h2>{t('coverage.byMarket' as never)}</h2>
          <ul>
            {Object.entries(coverage.byMarket).map(([market, count]) => (
              <li key={market}>
                <span>{market}</span>
                <bdi dir="ltr">{count}</bdi>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>{t('coverage.byMake' as never)}</h2>
          <ul>
            {Object.entries(coverage.byMake).map(([make, count]) => (
              <li key={make}>
                <span>{make}</span>
                <bdi dir="ltr">{count}</bdi>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <p className="quality-source">
        {t('fingerprint' as never)}: <code dir="ltr">{dataset.fingerprint.slice(0, 16)}</code>
      </p>
      <p className="quality-source">{t('regenerate' as never)}</p>
    </>
  );
}
