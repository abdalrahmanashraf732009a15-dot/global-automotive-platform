import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';

/**
 * The site's 404. It renders inside the locale layout, so it keeps the header,
 * the footer and the text direction, and it uses the same page container as
 * every other route. It is reached from the [locale]/[...rest] catch-all for an
 * unknown URL and from notFound() for an unknown car id.
 *
 * The heading is the status code itself, in Latin digits and its own direction,
 * because that is what the page is: e2e/public.spec.ts asserts the h1 reads
 * exactly "404", and a visitor (and a search engine) reads the code first. The
 * state under it says the same thing in the reader's language.
 */
export default async function NotFound() {
  const t = await getTranslations('notFound');
  const states = await getTranslations('states');
  const locale = await getLocale();
  return (
    <PageShell>
      <div className="vv-state-wrap">
        <div className="vv-state-art" aria-hidden="true">
          <span className="vv-hero-ring" />
          <span className="vv-hero-ring vv-hero-ring-2" />
          <span className="vv-hero-road" />
        </div>
        <h1 className="vv-state-code" dir="ltr">
          404
        </h1>
        <StateBlock
          kind="search"
          title={t('title')}
          body={t('body')}
          actions={
            <>
              <Link className="btn primary" href={`/${locale}`}>
                {t('home')}
              </Link>
              <Link className="btn ghost" href={`/${locale}/cars`}>
                {t('catalog')}
              </Link>
            </>
          }
          hint={states('unavailableHint')}
        />
      </div>
    </PageShell>
  );
}
