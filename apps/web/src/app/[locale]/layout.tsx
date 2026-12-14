import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { routing } from '@/i18n/routing';
import '@gap/ui/src/tokens.css';
import '../globals.css';
import { BrandMark } from '@/components/BrandMark';
import { MobileMenu } from '@/components/MobileMenu';
import { NavLinks } from '@/components/NavLinks';
import { OfflineNotice } from '@/components/OfflineNotice';
import { SiteFooter } from '@/components/SiteFooter';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/* The identity is VISION in every place a name is published: the browser tab,
 * the metadata, the Open Graph card and the social preview. The old names
 * (YOURCAR / WERKS) are gone from the title, the description, the site name and
 * the template, so a shared link cannot carry the previous brand. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const m = (await import(`../../../messages/${locale}.json`)).default as {
    brand: string;
    home: { lead: string };
    meta: { description: string };
  };
  const site = process.env.SITE_URL ?? 'http://localhost:3000';
  return {
    metadataBase: new URL(site),
    title: { default: m.brand, template: `%s | ${m.brand}` },
    description: m.meta.description,
    applicationName: m.brand,
    alternates: {
      canonical: `/${locale}`,
      languages: { ar: '/ar', en: '/en' },
    },
    openGraph: {
      type: 'website',
      siteName: m.brand,
      title: m.brand,
      description: m.meta.description,
      locale: locale === 'ar' ? 'ar_EG' : 'en_US',
      alternateLocale: locale === 'ar' ? 'en_US' : 'ar_EG',
      url: `/${locale}`,
    },
    twitter: {
      card: 'summary_large_image',
      title: m.brand,
      description: m.meta.description,
    },
  };
}

type Messages = {
  brand: string;
  ui: { accountsClosed: string };
  nav: { label: string; home: string; cars: string; studio: string; language: string };
  werks: {
    skip: string;
    nav: {
      label: string;
      home: string;
      explore: string;
      compare: string;
      garage: string;
      customization: string;
      workshops: string;
      dealers: string;
      community: string;
      login: string;
      signup: string;
      search: string;
      tagline: string;
      menu: string;
    };
    langShort: string;
    langLabel: string;
  };
  states: { offline: string };
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as never)) notFound();
  setRequestLocale(locale);
  const messages = await getMessages();
  /* Only the namespaces a client component actually reads are handed to the
     browser. The pages are server components and take their strings from
     getTranslations, so shipping the whole message file would be payload the
     client never used. */
  const clientMessages = {
    cars: (messages as Record<string, unknown>).cars,
    ui: (messages as Record<string, unknown>).ui,
    admin: (messages as Record<string, unknown>).admin,
    states: (messages as Record<string, unknown>).states,
    /* The workshops directory filters in the browser, so its own strings have
       to reach it; the rest of `pages` stays on the server. */
    pages: {
      workshops: ((messages as Record<string, unknown>).pages as Record<string, unknown>)
        ?.workshops,
      dealers: ((messages as Record<string, unknown>).pages as Record<string, unknown>)?.dealers,
      /* The sign-in card switches between its two tabs in the browser, so its
         strings have to reach the client too. */
      signIn: ((messages as Record<string, unknown>).pages as Record<string, unknown>)?.signIn,
    },
  };
  const m = messages as unknown as Messages;
  const w = m.werks;
  const other = locale === 'ar' ? 'en' : 'ar';
  const otherDir = other === 'ar' ? 'rtl' : 'ltr';
  /* Only the sections that are complete enough to open. The garage and compare
     are deferred and the studio is experimental, so none of the three sits in
     the bar; every item here leads to a route that exists and says something
     true (owner decisions, 2026-12-10: garage and compare deferred, studio out
     of the main navigation). The routes themselves stay reachable by URL. */
  const navItems = [
    { href: `/${locale}`, label: w.nav.home, exact: true },
    { href: `/${locale}/cars`, label: w.nav.explore },
    { href: `/${locale}/workshops`, label: w.nav.workshops },
    { href: `/${locale}/dealers`, label: w.nav.dealers },
    { href: `/${locale}/community`, label: w.nav.community },
  ];
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <body>
        {/* The Arabic face, declared only on the pages that draw Arabic. It used to
            sit in the global stylesheet, where an English page still fetched its
            140 kB for one word in the language switcher. React moves this style
            into the document head, so it is in place before the first paint. */}
        {locale === 'ar' ? (
          <style precedence="font-arabic">
            {`@font-face{font-family:'Noto Kufi Arabic';src:url('/fonts/NotoKufiArabic.woff2') format('woff2');font-weight:400 700;font-style:normal;font-display:swap;}
/* The face that stands in for Noto Kufi Arabic while the 140 kB file loads, with
   the same box. Noto Kufi's own vertical metrics are ascent 1282, descent -615
   and line gap 0 at unitsPerEm 1000, so one line of it is 1.897 em tall; the
   system sans it falls back to is about 1.15 em. The swap therefore grew every
   line box in the Arabic car page at once and moved the whole body: Lighthouse
   measured a single shift of 0.191 on div.car-body, 5 of 5 readings. The
   overrides make the substitute occupy the box the real face will occupy, so the
   swap no longer changes any height, and size-adjust (x-height 536/1000 against
   Arial's 1062/2048) keeps the line breaks where they will be. The face is
   listed right after Noto Kufi in the three Arabic stacks in tokens.css and
   globals.css; it is never shown once the real font has arrived. */}
@font-face{font-family:'Noto Kufi Arabic Fallback';src:local('Arial'),local('Liberation Sans'),local('Helvetica'),local('DejaVu Sans'),local('Roboto'),local('Noto Sans Arabic'),local('Segoe UI');size-adjust:103.4%;ascent-override:128.2%;descent-override:61.5%;line-gap-override:0%;}`}
          </style>
        ) : null}
        <NextIntlClientProvider messages={clientMessages}>
          <a className="skip" href="#content">
            {w.skip}
          </a>
          <header className="top">
            <div className="wrap inner">
              <Link prefetch={false} className="brand" href={`/${locale}`}>
                <span className="brand-lock">
                  <BrandMark />
                  <span className="brand-tag">{w.nav.tagline}</span>
                </span>
                <span className="sr-only"> — {m.brand}</span>
              </Link>
              <NavLinks brandLabel={w.nav.label} items={navItems} />
              <div className="top-tools">
                {/* Accounts are not open yet: the sign-in that exists is the admin
                    console's, so sending a visitor there would be the wrong door.
                    Both controls keep the reference's shape and stay inert until
                    there is an account system behind them. */}
                <span className="top-account">
                  <Link
                    prefetch={false}
                    className="btn ghost top-btn"
                    href={`/${locale}/sign-in`}
                    title={m.ui.accountsClosed}
                  >
                    {w.nav.login}
                  </Link>
                  <Link
                    prefetch={false}
                    className="top-icon"
                    href={`/${locale}/cars`}
                    aria-label={w.nav.search}
                  >
                    <svg
                      className="ico"
                      viewBox="0 0 24 24"
                      width={18}
                      height={18}
                      aria-hidden="true"
                      focusable="false"
                    >
                      <circle
                        cx="11"
                        cy="11"
                        r="7"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      />
                      <path
                        d="m16.2 16.2 4.3 4.3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </svg>
                  </Link>
                </span>
                {/* The accessible name must contain the visible text, or WCAG 2.5.3
                    (label in name) fails and axe reports label-content-name-mismatch. */}
                <Link
                  prefetch={false}
                  className="lang"
                  href={`/${other}`}
                  hrefLang={other}
                  lang={other}
                  dir={otherDir}
                >
                  <svg
                    className="icon"
                    viewBox="0 0 24 24"
                    width={20}
                    height={20}
                    aria-hidden="true"
                    focusable="false"
                  >
                    <circle
                      cx="12"
                      cy="12"
                      r="9"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                    <path
                      d="M3 12h18M12 3c3 3.4 3 14.6 0 18M12 3c-3 3.4-3 14.6 0 18"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.4"
                    />
                  </svg>
                  {/* The reference's tool row carries the globe alone, so the
                      short code stays in the accessible name and off the bar. */}
                  <span className="sr-only">
                    {w.langShort} — {w.langLabel}
                  </span>
                </Link>
                <span
                  className="btn primary top-btn"
                  aria-disabled="true"
                  title={m.ui.accountsClosed}
                >
                  {w.nav.signup}
                </span>
                <MobileMenu label={w.nav.menu} navLabel={w.nav.label} links={navItems} />
              </div>
            </div>
          </header>
          <main id="content">{children}</main>
          <SiteFooter locale={locale} />
          <OfflineNotice message={m.states.offline} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
