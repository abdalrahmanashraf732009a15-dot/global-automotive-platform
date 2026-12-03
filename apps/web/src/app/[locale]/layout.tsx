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
  const m = messages as unknown as {
    brand: string;
    nav: { home: string; cars: string; studio: string; language: string };
    footer: { note: string };
  };
  const other = locale === 'ar' ? 'en' : 'ar';
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <body>
        <NextIntlClientProvider messages={messages}>
          <header>
            <strong>{m.brand}</strong>
            <nav aria-label="Main">
              <Link href={`/${locale}`}>{m.nav.home}</Link>
              <Link href={`/${locale}/cars`}>{m.nav.cars}</Link>
              <Link href={`/${locale}/studio`}>{m.nav.studio}</Link>
              <Link href={`/${other}`} lang={other} dir="auto">
                {m.nav.language}
              </Link>
            </nav>
          </header>
          <main id="content">{children}</main>
          <footer>{m.footer.note}</footer>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
