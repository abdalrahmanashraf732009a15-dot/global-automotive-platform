import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { BrandMark } from './BrandMark';
import { FooterGate } from './FooterGate';
import { NewsletterForm } from './NewsletterForm';
import { FEATURES } from '@/lib/features';

/**
 * Approved VISION footer (2026-12-31):
 * - detailed on public pages: brand + tagline, site sections, important
 *   links, contact, newsletter, and a bottom bar with privacy / terms /
 *   cookies. Every link resolves to a route that exists; no invented
 *   email, phone, address or social account is printed.
 * - minimal on sign-in / sign-up: rights + privacy + terms only.
 * - none inside the full-screen studio.
 * Mobile gets the compact form of the detailed footer plus the bottom
 * navigation (BottomNav, rendered by the layout).
 */
export async function SiteFooter({ locale }: { locale: string }) {
  const t = await getTranslations('footer');
  const v = await getTranslations('vision');
  const other = locale === 'ar' ? 'en' : 'ar';
  const otherLabel = locale === 'ar' ? 'English' : 'العربية';

  const detailed = (
    <footer className="site-foot">
      <div className="wrap site-foot-inner">
        <div className="site-foot-brandcol">
          <Link prefetch={false} className="site-foot-brand" href={`/${locale}`}>
            <BrandMark />
          </Link>
          <p className="site-foot-note">{v('footerTagline')}</p>
          <p className="site-foot-demo">{t('demo')}</p>
        </div>

        <nav className="site-foot-col" aria-label={v('footerSections')}>
          <h2>{v('footerSections')}</h2>
          <ul>
            <li>
              <Link prefetch={false} href={`/${locale}/cars`}>
                {v('footerCars')}
              </Link>
            </li>
            <li>
              <Link prefetch={false} href={`/${locale}/cars/compare`}>
                {v('footerCompare')}
              </Link>
            </li>
            <li>
              <Link prefetch={false} href={`/${locale}/parts`}>
                {v('footerParts')}
              </Link>
            </li>
            {FEATURES.WORKSHOPS ? (
              <li>
                <Link prefetch={false} href={`/${locale}/workshops`}>
                  {v('footerWorkshops')}
                </Link>
              </li>
            ) : null}
            <li>
              <Link prefetch={false} href={`/${locale}/community`}>
                {v('footerCommunity')}
              </Link>
            </li>
            <li>
              <Link prefetch={false} href={`/${locale}/studio`}>
                {v('footerStudio')}
              </Link>
            </li>
          </ul>
        </nav>

        <nav className="site-foot-col" aria-label={v('footerImportant')}>
          <h2>{v('footerImportant')}</h2>
          <ul>
            <li>
              <Link prefetch={false} href={`/${locale}/about`}>
                {v('footerAbout')}
              </Link>
            </li>
            {FEATURES.WORKSHOPS ? (
              <li>
                <Link prefetch={false} href={`/${locale}/services`}>
                  {v('footerServices')}
                </Link>
              </li>
            ) : null}
            <li>
              <Link prefetch={false} href={`/${locale}/faq`}>
                {v('footerFaq')}
              </Link>
            </li>
            {FEATURES.CONTACT ? (
              <li>
                <Link prefetch={false} href={`/${locale}/contact`}>
                  {v('footerContactLink')}
                </Link>
              </li>
            ) : null}
          </ul>
        </nav>

        <div className="site-foot-col site-foot-contact">
          <h2>{v('footerContact')}</h2>
          <ul>
            {FEATURES.CONTACT ? (
              <li>
                <Link prefetch={false} href={`/${locale}/contact`}>
                  {v('footerContactLink')}
                </Link>
              </li>
            ) : null}
          </ul>
          <NewsletterForm
            labels={{
              title: v('newsTitle'),
              placeholder: v('newsPlaceholder'),
              submit: v('newsSubmit'),
              ok: v('newsOk'),
              err: v('newsErr'),
              invalid: v('newsInvalid'),
            }}
          />
        </div>
      </div>

      <div className="wrap site-foot-bottom">
        <p style={{ margin: 0 }}>{t('rights')}</p>
        <nav className="site-foot-legal" aria-label={t('legal')}>
          <Link prefetch={false} href={`/${locale}/privacy`}>
            {t('privacy')}
          </Link>
          <Link prefetch={false} href={`/${locale}/terms`}>
            {t('terms')}
          </Link>
          <Link prefetch={false} href={`/${locale}/privacy#cookies`}>
            {v('footerCookies')}
          </Link>
        </nav>
        <nav className="site-foot-langs" aria-label={t('language')}>
          <Link
            prefetch={false}
            href={`/${locale}`}
            hrefLang={locale}
            lang={locale}
            dir={locale === 'ar' ? 'rtl' : 'ltr'}
            aria-current="true"
          >
            {locale === 'ar' ? 'العربية' : 'English'}
          </Link>
          <Link
            prefetch={false}
            href={`/${other}`}
            hrefLang={other}
            lang={other}
            dir={other === 'ar' ? 'rtl' : 'ltr'}
          >
            {otherLabel}
          </Link>
        </nav>
      </div>
    </footer>
  );

  const minimal = (
    <footer className="site-foot site-foot-minimal">
      <div className="wrap site-foot-bottom">
        <p style={{ margin: 0 }}>{t('rights')}</p>
        <nav className="site-foot-legal" aria-label={t('legal')}>
          <Link prefetch={false} href={`/${locale}/privacy`}>
            {t('privacy')}
          </Link>
          <Link prefetch={false} href={`/${locale}/terms`}>
            {t('terms')}
          </Link>
        </nav>
      </div>
    </footer>
  );

  return <FooterGate detailed={detailed} minimal={minimal} />;
}
