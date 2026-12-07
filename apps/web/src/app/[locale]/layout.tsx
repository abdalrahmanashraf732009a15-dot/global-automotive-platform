import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { routing } from '@/i18n/routing';
import '@gap/ui/src/tokens.css';
import '../globals.css';
import { MobileMenu } from '@/components/MobileMenu';
import { NavLinks } from '@/components/NavLinks';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'brand' as never }).catch(() => null);
  void t;
  const m = (await import(`../../../messages/${locale}.json`)).default as {
    brand: string;
    home: { lead: string };
  };
  return {
    metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:3000'),
    title: { default: m.brand, template: `%s | ${m.brand}` },
    description: m.home.lead,
    alternates: { languages: { ar: '/ar', en: '/en' } },
  };
}

type WerksMessages = {
  brand: string;
  nav: { home: string; cars: string; studio: string; language: string };
  footer: { note: string };
  werks: {
    brand: string;
    brandName: string;
    skip: string;
    nav: {
      label: string;
      home: string;
      catalog: string;
      studio: string;
      mods: string;
      garage: string;
      menu: string;
    };
    langShort: string;
    langLabel: string;
    footer: { truth: string; sources: string; real: string; credits: string; rights: string };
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
  /* Only what the pages that share this layout actually hydrate with. The favourites and
     registration strings are handed to those two pages alone (see each page), because
     every route used to carry all four namespaces in its client payload. */
  const clientMessages = {
    cars: (messages as Record<string, unknown>).cars,
    admin: (messages as Record<string, unknown>).admin,
  };
  const m = messages as unknown as WerksMessages;
  const w = m.werks;
  const other = locale === 'ar' ? 'en' : 'ar';
  const otherDir = other === 'ar' ? 'rtl' : 'ltr';
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <body>
        {/* Only the namespaces a client component actually reads are handed to the
            browser. The pages themselves are server components: they take their
            strings from getTranslations on the server, so shipping the whole
            message file (13 kB of Arabic, including the long werks arrays) was
            payload the client never used and had to parse before it could hydrate. */}
        <NextIntlClientProvider messages={clientMessages}>
          <a className="skip" href="#content">
            {w.skip}
          </a>
          <header className="top">
            <div className="wrap inner">
              <Link prefetch={false} className="brand" href={`/${locale}`}>
                {/* The identity mark: a car outline over the wordmark, drawn
                    inline so it inherits currentColor and needs no image
                    request. Decorative: the name is in the text beside it. */}
                <svg viewBox="0 0 46 19" aria-hidden="true" focusable="false">
                  <path
                    d="M2.4 15.2c0-1.6 1.2-2.3 3.2-2.6l5-.7c2.8-3.7 6.4-5.6 10.4-5.6 4.2 0 7.6 1.8 10 4.8l7.4 1.3c3.2.5 5.2 1.2 5.2 3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M13.2 11.6c2.4-3 5.2-4.2 8-4.2 3 0 5.6 1.2 7.8 3.8"
                    fill="none"
                    stroke="var(--yc-white)"
                    strokeWidth="1.1"
                    strokeLinecap="round"
                    opacity="0.75"
                  />
                </svg>
                <span className="brand-word">
                  <span className="brand-word-1">YOUR</span>CAR
                </span>
                <span className="sr-only"> — {w.brandName}</span>
              </Link>
              {/* The four section links plus the home link. NavLinks only adds the
                  aria-current marker; the links themselves are server-rendered. */}
              <NavLinks
                brandLabel={w.nav.label}
                items={[
                  { href: `/${locale}`, label: w.nav.home, exact: true },
                  { href: `/${locale}/cars`, label: w.nav.catalog },
                  { href: `/${locale}/studio`, label: w.nav.studio },
                  { href: `/${locale}#modifications`, label: w.nav.mods },
                  { href: `/${locale}#garage`, label: w.nav.garage },
                ]}
              />
              <div className="top-tools">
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
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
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
                  <span>{w.langShort}</span>
                  <span className="sr-only"> — {w.langLabel}</span>
                </Link>
                <MobileMenu
                  label={w.nav.menu}
                  navLabel={w.nav.label}
                  links={[
                    { href: `/${locale}`, label: w.nav.home, exact: true },
                    { href: `/${locale}/cars`, label: w.nav.catalog },
                    { href: `/${locale}/studio`, label: w.nav.studio },
                    { href: `/${locale}#modifications`, label: w.nav.mods },
                    { href: `/${locale}#garage`, label: w.nav.garage },
                  ]}
                />
              </div>
            </div>
          </header>
          <main id="content">{children}</main>
          <footer>
            <div className="wrap foot">
              <p style={{ margin: 0, maxWidth: '46ch' }}>{w.footer.truth}</p>
              <ul className="foot-links">
                <li>{w.footer.sources}</li>
                <li>{w.footer.real}</li>
                <li>
                  <Link href={`/${locale}/studio#credits`}>{w.footer.credits}</Link>
                </li>
                <li>© 2026</li>
              </ul>
            </div>
          </footer>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
