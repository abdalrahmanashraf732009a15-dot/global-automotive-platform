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
    footer: {
      truth: string;
      sources: string;
      real: string;
      credits: string;
      rights: string;
      copyright: string;
    };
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
  const clientMessages = {
    cars: (messages as Record<string, unknown>).cars,
    admin: (messages as Record<string, unknown>).admin,
    favorites: (messages as Record<string, unknown>).favorites,
    register: (messages as Record<string, unknown>).register,
    /* The modifications page picks its parts and options in the browser, so its
       strings have to travel with it. */
    mods: (messages as Record<string, unknown>).mods,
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
                {/* The approved wordmark: a red arc over VIS|ON with the I in red,
                    drawn in CSS so it costs no image request and the name stays
                    real text. The arc is decorative; the name is in the text. */}
                <span className="brand-arc" aria-hidden="true" />
                <span className="brand-word" dir="ltr">
                  VIS<b>I</b>ON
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
                  { href: `/${locale}/modifications`, label: w.nav.mods },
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
                    { href: `/${locale}/modifications`, label: w.nav.mods },
                    { href: `/${locale}#garage`, label: w.nav.garage },
                  ]}
                />
              </div>
            </div>
          </header>
          <main id="content">{children}</main>
          <footer>
            <div className="wrap foot">
              <p className="foot-rights">{w.footer.copyright}</p>
              {/* The credits and truth links are held back until there is real
                  content behind them: an outlined box in the footer reads as
                  broken, not as pending. «المصادر» stays. */}
              <ul className="foot-links">
                <li>{w.footer.sources}</li>
              </ul>
              <p className="foot-note">{w.footer.truth}</p>
            </div>
          </footer>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
