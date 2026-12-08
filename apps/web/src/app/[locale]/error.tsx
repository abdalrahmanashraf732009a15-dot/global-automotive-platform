'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import PageShell from '@/components/PageShell';

/**
 * The site's error state, for every route inside the locale layout.
 *
 * Why it looks like the 404 and not like something new: the approved design set has
 * no error state, and inventing a visual treatment for a page nobody drew would put
 * a second, unapproved look in front of the owner. So this reuses the 404's own
 * pattern (`.nf`, `.nf-panel`, `.nf-kicker`, `.nf-title`, `.nf-body`, `.nf-actions`,
 * `.nf-btn`, `.nf-hint`) and the same container, which means it inherits the
 * approved typography, colours and RTL behaviour for free. The one difference is the
 * heading: the 404 leads with its code because that page *is* the code, while here
 * the heading is the sentence. A raw status code is not the only text a reader
 * should get, and the code would be misleading anyway: a boundary catches client
 * render errors too, not only a 500.
 *
 * It renders inside the locale layout, so the header, the footer and the text
 * direction survive: the reader can see that the rest of the site still works while
 * this page does not.
 */
export default function LocaleError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('errors');
  const locale = useLocale();
  return (
    <PageShell>
      <section className="nf">
        <div className="nf-panel">
          <p className="nf-kicker">{t('kicker')}</p>
          <h1 className="nf-title">{t('title')}</h1>
          <p className="nf-body">{t('body')}</p>
          <p className="nf-actions">
            <button type="button" className="nf-btn nf-btn-primary" onClick={() => reset()}>
              {t('retry')}
            </button>
            <Link className="nf-btn" href={`/${locale}/cars`}>
              {t('catalog')}
            </Link>
          </p>
          <p className="nf-hint">{t('hint')}</p>
        </div>
      </section>
    </PageShell>
  );
}
