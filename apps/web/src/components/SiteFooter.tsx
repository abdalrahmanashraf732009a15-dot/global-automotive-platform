import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { BrandMark } from './BrandMark';
import { FooterGate } from './FooterGate';
import { NewsletterForm } from './NewsletterForm';
import { FEATURES } from '@/lib/features';

/**
 * Approved VISION footer (design 01/02/36, left side):
 * - detailed navy footer on public pages, five columns: brand + tagline,
 *   quick links, services, support, and contact + newsletter, over a
 *   bottom bar with rights, privacy / terms / cookies and the language
 *   switch. Every link resolves to a route that exists; no invented
 *   email, phone, address or social account is printed — «تواصل معنا»
 *   leads to the real contact page and the newsletter keeps its real
 *   POST /api/newsletter behaviour.
 * - minimal on sign-in / sign-up: rights + privacy + terms only.
 * - none inside the full-screen studio.
 * Mobile stacks the columns above the bottom navigation.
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
            <span className="brand-tag">{v('brandDescriptor')}</span>
          </Link>
          <p className="site-foot-note">{v('footerTagline')}</p>
          <p className="site-foot-demo">{t('demo')}</p>
        </div>

        <nav className="site-foot-col" aria-label={v('footerQuick')}>
          <h2>{v('footerQuick')}</h2>
          <ul>
            <li>
              <Link prefetch={false} href={`/${locale}`}>
                {v('footerHome')}
              </Link>
            </li>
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
            <li>
              <Link prefetch={false} href={`/${locale}/studio`}>
                {v('footerStudio')}
              </Link>
            </li>
          </ul>
        </nav>

        <nav className="site-foot-col" aria-label={v('footerServicesCol')}>
          <h2>{v('footerServicesCol')}</h2>
          <ul>
            {FEATURES.WORKSHOPS ? (
              <>
                <li>
                  <Link prefetch={false} href={`/${locale}/workshops`}>
                    {v('footerWorkshops')}
                  </Link>
                </li>
                <li>
                  <Link prefetch={false} href={`/${locale}/services`}>
                    {v('footerServices')}
                  </Link>
                </li>
              </>
            ) : null}
            <li>
              <Link prefetch={false} href={`/${locale}/community`}>
                {v('footerCommunity')}
              </Link>
            </li>
            <li>
              <Link prefetch={false} href={`/${locale}/garage?tab=saved`}>
                {v('footerGarage')}
              </Link>
            </li>
            <li>
              <Link prefetch={false} href={`/${locale}/search`}>
                {v('footerSearch')}
              </Link>
            </li>
            <li>
              <Link prefetch={false} href={`/${locale}/account`}>
                {v('footerAccount')}
              </Link>
            </li>
          </ul>
        </nav>

        <nav className="site-foot-col" aria-label={v('footerSupport')}>
          <h2>{v('footerSupport')}</h2>
          <ul>
            <li>
              <Link prefetch={false} href={`/${locale}/about`}>
                {v('footerAbout')}
              </Link>
            </li>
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
            <li>
              <Link prefetch={false} href={`/${locale}/about`}>
                {v('footerAbout')}
              </Link>
            </li>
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
