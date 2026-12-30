import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';

/* The one route that must not describe itself as a page.
 *
 * No canonical and no hreflang: the URL does not exist, so a canonical would send a
 * crawler to a page that is not there, and an alternate would advertise that non-page
 * in two languages. Both used to arrive from the locale layout, which declared them
 * for every route (see lib/site-identity.ts). The status is a real 404, and Next marks
 * the response noindex by itself; this file adds neither of the two tags back.
 */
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
      <h1 dir="ltr">404</h1>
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
    </PageShell>
  );
}
