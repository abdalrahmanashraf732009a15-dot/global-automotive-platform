import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { pickClientMessages } from '@/i18n/client-messages';
import { routing } from '@/i18n/routing';
import { FEATURES } from '@/lib/features';
import { RegistrationHeaderLink } from '@/components/SurfaceGate';
import '@gap/ui/src/tokens.css';
import '../globals.css';
import { BrandMark } from '@/components/BrandMark';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { MobileMenu } from '@/components/MobileMenu';
import { NavLinks } from '@/components/NavLinks';
import { OfflineNotice } from '@/components/OfflineNotice';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';
import { SessionRefresh } from '@/components/SessionRefresh';
import { SiteFooter } from '@/components/SiteFooter';
import { BottomNav } from '@/components/BottomNav';
import { HeaderSearch } from '@/components/HeaderSearch';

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
    /* WP38: the installable app. The manifest is a static file in public/ so a
     * reviewer reads exactly what the browser reads; the icons are the brand
     * mark rasterised at the sizes the manifest claims. The apple-touch icon is
     * separate because iOS ignores the manifest icons on the home screen. */
    manifest: '/manifest.json',
    icons: {
      icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
      shortcut: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      apple: [{ url: '/icons/apple-touch-icon-180.png', sizes: '180x180', type: 'image/png' }],
    },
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

/* The address bar colour an installed app draws, and the same value the
 * manifest carries: Lighthouse's "address bar matches brand colours" reads both
 * and they must agree, so the pair is written once here and once in
 * public/manifest.json (scripts/pwa.test.mjs checks they still match). */
export const viewport: Viewport = {
  themeColor: '#ffffff',
};

type Messages = {
  brand: string;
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
      menu: string;
    };
    langShort: string;
    langLabel: string;
  };
  states: { offline: string; backOnline: string; dismiss: string; retry: string };
  ui: {
    searchPlaceholder: string;
    searchSubmit: string;
    searchMake: string;
    searchModel: string;
    recentSearches: string;
    clearRecentSearches: string;
    clearSearchInput: string;
    removeRecentSearch: string;
    searchKeyboardHints: string;
    searchNoSuggestions: string;
    searchLoading: string;
    searchClose: string;
    searchUnavailable: string;
    searchViewAll: string;
    searchMakeModels: string;
  };
  vision: {
    navParts: string;
    navCompare: string;
    navStudio3d: string;
    navAccount: string;
    navFavorites: string;
    navCarsShort: string;
    brandDescriptor: string;
  };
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
     browser (see i18n/client-messages.ts for the list and for why it is a list a
     test can read). The rest of `pages` stays on the server: those pages take their
     strings from getTranslations. */
  const clientMessages = pickClientMessages(messages as Record<string, unknown>);
  const m = messages as unknown as Messages;
  const w = m.werks;
  const other = locale === 'ar' ? 'en' : 'ar';
  const otherDir = other === 'ar' ? 'rtl' : 'ltr';
  /* Only the sections that are complete enough to open. The garage and compare
     are deferred and the studio is experimental, so none of the three sits in
     the bar; every item here leads to a route that exists and says something
     true (owner decisions, 2026-12-10: garage and compare deferred, studio out
     of the main navigation). The routes themselves stay reachable by URL.

     The dealer directory is dropped here as well while FEATURES.DEALERS is off
     (order 060 WP57): the page answers 404, so a bar link to it would be a dead
     end. The route and its components stay in the build. */
  /* Approved header (2026-12-31): home, cars, compare, parts, workshops,
     community, plus a distinct 3D Studio entry that clearly signals the 3D
     inside and leads to car selection first. */
  const navItems = [
    { href: `/${locale}`, label: w.nav.home, exact: true },
    { href: `/${locale}/cars`, label: w.nav.explore },
    { href: `/${locale}/cars/compare`, label: m.vision.navCompare },
    { href: `/${locale}/parts`, label: m.vision.navParts },
    ...(FEATURES.WORKSHOPS ? [{ href: `/${locale}/workshops`, label: w.nav.workshops }] : []),
    ...(FEATURES.DEALERS ? [{ href: `/${locale}/dealers`, label: w.nav.dealers }] : []),
    { href: `/${locale}/community`, label: w.nav.community },
  ];
  /* Registration is closed in production by reviewer decision: do not
     advertise a sign-up door that can only refuse. The direct /sign-up page
     still states the closed state; entry points appear only where public
     registration is explicitly open on a non-production deployment. */
  /* Registration state is per-request (SurfaceGate), never baked into this
     layout's static HTML: a preview build must not advertise sign-up in
     production, where registration is hard-closed. */
  const mobileLinks = [
    ...navItems,
    { href: `/${locale}/studio`, label: m.vision.navStudio3d },
    { href: `/${locale}/sign-in`, label: w.nav.login },
  ];
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      {locale === 'ar' ? (
        <head>
          {/* Both Arabic faces up front: the fallback swap itself was the
              layout shift on /ar/cars (CLS 0.101, web font loaded). */}
          <link
            rel="preload"
            href="/fonts/NotoKufiArabic.woff2"
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
          <link
            rel="preload"
            href="/fonts/Cairo.woff2"
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
        </head>
      ) : null}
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
   system sans it used to fall back to is about 1.15 em, and the swap grew every
   line box on the Arabic car page at once (Lighthouse: one shift of 0.191 on
   div.car-body, 5 of 5 readings). The substitute is a real file, not a local()
   name: Chrome on Linux does not resolve those names, so a local()-only face
   never applied and the text was drawn in the browser's own sans-serif. Cairo is
   already self-hosted and licensed here, and its average Arabic advance (0.6734
   em) is within 2.3% of Noto Kufi's (0.6891 em), so size-adjust carries the
   difference; the overrides make it occupy exactly the box the real face will
   occupy. It is listed right after Noto Kufi in the Arabic stacks in tokens.css
   and globals.css, and it is never shown once the real font has arrived. */}
@font-face{font-family:'Noto Kufi Arabic Fallback';src:url('/fonts/Cairo.woff2') format('woff2');font-weight:400 700;font-style:normal;size-adjust:102.3%;ascent-override:128.2%;descent-override:61.5%;line-gap-override:0%;font-display:swap;}`}
          </style>
        ) : null}
        <NextIntlClientProvider messages={clientMessages}>
          <a className="skip" href="#content">
            {w.skip}
          </a>
          <header className="top">
            <div className="wrap inner">
              <Link prefetch={false} className="brand" href={`/${locale}`}>
                {/* Approved lockup (design 01/36): the VISION mark and word
                    with the descriptor under it. The descriptor is the
                    approved «موقع السيارات», never the site name repeated. */}
                <span className="brand-lock">
                  <BrandMark />
                  <span className="brand-tag">{m.vision.brandDescriptor}</span>
                </span>
              </Link>
              <NavLinks brandLabel={w.nav.label} items={navItems} />
              <div className="top-tools">
                {/* Sign-in is the public account door (parts, community);
                    the admin console has its own /login. */}
                <span className="top-account">
                  <Link prefetch={false} className="btn ghost top-btn" href={`/${locale}/sign-in`}>
                    {w.nav.login}
                  </Link>
                </span>
                {/* Instant search, outside .top-account so it stays reachable
                    on phones where the account pair is shed. Without
                    JavaScript the trigger is still a link to /search. */}
                <HeaderSearch
                  locale={locale}
                  labels={{
                    search: w.nav.search,
                    placeholder: m.ui.searchPlaceholder,
                    submit: m.ui.searchSubmit,
                    close: m.ui.searchClose,
                    loading: m.ui.searchLoading,
                    unavailable: m.ui.searchUnavailable,
                    make: m.ui.searchMake,
                    model: m.ui.searchModel,
                    recent: m.ui.recentSearches,
                    clear: m.ui.clearRecentSearches,
                    clearInput: m.ui.clearSearchInput,
                    removeRecent: m.ui.removeRecentSearch,
                    hints: m.ui.searchKeyboardHints,
                    noSuggestions: m.ui.searchNoSuggestions,
                    viewAll: m.ui.searchViewAll,
                    makeModels: m.ui.searchMakeModels,
                  }}
                />
                {/* The accessible name must contain the visible text, or WCAG 2.5.3
                    (label in name) fails and axe reports label-content-name-mismatch. */}
                <LanguageSwitch locale={locale} other={other} otherDir={otherDir}>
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
                </LanguageSwitch>
                <Link
                  prefetch={false}
                  className="btn studio-3d-btn top-btn"
                  href={`/${locale}/studio`}
                >
                  <svg
                    className="ico"
                    viewBox="0 0 24 24"
                    width={18}
                    height={18}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.7}
                    strokeLinejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9zM12 12 20 7.5M12 12v9M12 12 4 7.5" />
                  </svg>
                  {m.vision.navStudio3d}
                </Link>
                <RegistrationHeaderLink locale={locale} label={w.nav.signup} />
                <MobileMenu
                  label={w.nav.menu}
                  navLabel={w.nav.label}
                  links={mobileLinks}
                  registrationLink={{ href: `/${locale}/sign-up`, label: w.nav.signup }}
                />
              </div>
            </div>
          </header>
          <main id="content">{children}</main>
          <SiteFooter locale={locale} />
          <BottomNav
            locale={locale}
            labels={{
              home: w.nav.home,
              cars: m.vision.navCarsShort,
              compare: m.vision.navCompare,
              favorites: m.vision.navFavorites,
              account: m.vision.navAccount,
              label: w.nav.label,
            }}
          />
          <OfflineNotice
            message={m.states.offline}
            onlineMessage={m.states.backOnline}
            retryLabel={m.states.retry}
            dismissLabel={m.states.dismiss}
          />
          <ServiceWorkerRegister />
          <SessionRefresh />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
