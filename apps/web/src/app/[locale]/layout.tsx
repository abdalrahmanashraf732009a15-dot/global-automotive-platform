import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { routing } from '@/i18n/routing';
import '@gap/ui/src/tokens.css';
import '../globals.css';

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
    skip: string;
    nav: { catalog: string; studio: string; mods: string; garage: string; menu: string };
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
              <Link className="brand" href={`/${locale}`}>
                {w.brand}
              </Link>
              <nav className="links" aria-label={w.brand}>
                <Link href={`/${locale}/cars`}>{w.nav.catalog}</Link>
                <Link href={`/${locale}/studio`}>{w.nav.studio}</Link>
                <Link href={`/${locale}#modifications`}>{w.nav.mods}</Link>
                <Link href={`/${locale}#garage`}>{w.nav.garage}</Link>
              </nav>
              {/* Below 760px the four links live here instead of the hidden nav.
                  <details> hands the toggle to the keyboard and works with no
                  JavaScript at all, so the menu costs no hydration. */}
              <details className="mmenu">
                <summary>{w.nav.menu}</summary>
                <div className="mmenu-panel">
                  <nav aria-label={w.brand}>
                    <ul>
                      <li>
                        <Link href={`/${locale}/cars`}>{w.nav.catalog}</Link>
                      </li>
                      <li>
                        <Link href={`/${locale}/studio`}>{w.nav.studio}</Link>
                      </li>
                      <li>
                        <Link href={`/${locale}#modifications`}>{w.nav.mods}</Link>
                      </li>
                      <li>
                        <Link href={`/${locale}#garage`}>{w.nav.garage}</Link>
                      </li>
                    </ul>
                  </nav>
                </div>
              </details>
              {/* The language switch sits outside the nav so it stays reachable
                  when the nav links are hidden on narrow screens. */}
              {/* The accessible name must contain the visible text, or WCAG 2.5.3
                  (label in name) fails and axe reports label-content-name-mismatch. */}
              <Link
                className="lang"
                href={`/${other}`}
                hrefLang={other}
                lang={other}
                dir={otherDir}
                aria-label={`${w.langShort} — ${w.langLabel}`}
              >
                {w.langShort}
              </Link>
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
