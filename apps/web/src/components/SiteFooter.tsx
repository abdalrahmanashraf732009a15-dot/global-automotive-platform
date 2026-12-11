import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { dirFor } from '@/lib/dir';
import { BrandMark } from './BrandMark';

/**
 * The one footer every public page shares (rendered by the locale layout, so it
 * is present on all of them: home, explore, car detail, studio, compare,
 * measure, about, services, contact, privacy, terms, login).
 *
 * Owner directive 2026-12-09: brand, About, Explore, Automotive Services,
 * Contact, Privacy Policy, Terms, language selection, copyright.
 *
 * Every link here resolves to a route that exists. The footer deliberately does
 * not link to accounts, the garage, the community, dealers, markets or the
 * workshop directory: those are excluded from Phase 1 or have no data yet, and
 * a footer link that opens a page with nothing on it is worse than no link.
 */
export async function SiteFooter({ locale }: { locale: string }) {
  const t = await getTranslations('footer');
  const other = locale === 'ar' ? 'en' : 'ar';
  const otherLabel = locale === 'ar' ? 'English' : 'العربية';

  return (
    <footer className="site-foot">
      <div className="wrap site-foot-inner">
        <div>
          <Link prefetch={false} className="site-foot-brand" href={`/${locale}`}>
            <BrandMark />
          </Link>
          <p className="site-foot-note">{t('note')}</p>
          {/* One disclosure line for the whole site: the home band's three
              figures are presentation copy and every car picture is a render. */}
          <p className="site-foot-demo">{t('demo')}</p>
        </div>

        <nav className="site-foot-col" aria-label={t('explore')}>
          <h2>{t('explore')}</h2>
          <ul>
            <li>
              <Link prefetch={false} href={`/${locale}/cars`}>
                {t('exploreCars')}
              </Link>
            </li>
            <li>
              <Link prefetch={false} href={`/${locale}/studio`}>
                {t('studio')}
              </Link>
            </li>
            <li>
              <Link prefetch={false} href={`/${locale}/services`}>
                {t('services')}
              </Link>
            </li>
          </ul>
        </nav>

        <nav className="site-foot-col" aria-label={t('company')}>
          <h2>{t('company')}</h2>
          <ul>
            <li>
              <Link prefetch={false} href={`/${locale}/about`}>
                {t('about')}
              </Link>
            </li>
            <li>
              <Link prefetch={false} href={`/${locale}/contact`}>
                {t('contact')}
              </Link>
            </li>
          </ul>
        </nav>

        <nav className="site-foot-col" aria-label={t('legal')}>
          <h2>{t('legal')}</h2>
          <ul>
            <li>
              <Link prefetch={false} href={`/${locale}/privacy`}>
                {t('privacy')}
              </Link>
            </li>
            <li>
              <Link prefetch={false} href={`/${locale}/terms`}>
                {t('terms')}
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="wrap site-foot-bottom">
        <p style={{ margin: 0 }}>{t('rights')}</p>
        <nav className="site-foot-langs" aria-label={t('language')}>
          <Link
            prefetch={false}
            href={`/${locale}`}
            hrefLang={locale}
            lang={locale}
            dir={dirFor(locale)}
            aria-current="true"
          >
            {locale === 'ar' ? 'العربية' : 'English'}
          </Link>
          <Link
            prefetch={false}
            href={`/${other}`}
            hrefLang={other}
            lang={other}
            dir={dirFor(other)}
          >
            {otherLabel}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
