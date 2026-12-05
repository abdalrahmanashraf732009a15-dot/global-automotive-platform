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
  /* Only two namespaces are read by a client component: CarsBrowser reads cars.*,
     and the admin forms read admin.*. Every other string on these pages is rendered
     on the server. Passing the whole bundle shipped every page's messages to the
     browser and hydrated strings the page never reads. */
  const all = messages as unknown as Record<string, unknown>;
  const clientMessages = { cars: all.cars, admin: all.admin } as never;
  const m = messages as unknown as {
    brand: string;
    nav: { home: string; cars: string; studio: string; language: string };
    footer: { note: string };
  };
  const other = locale === 'ar' ? 'en' : 'ar';
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <body>
        <NextIntlClientProvider messages={clientMessages}>
          <header>
            <strong>{m.brand}</strong>
            <nav aria-label="Main">
              {/* prefetch={false}: the header sits on every page, and prefetching three
                  routes from each one asks the server to render those routes on the same
                  machine that is still answering for this page. Navigation stays a client
                  transition; it just stops being a speculative fetch. */}
              <Link prefetch={false} href={`/${locale}`}>
                {m.nav.home}
              </Link>
              <Link prefetch={false} href={`/${locale}/cars`}>
                {m.nav.cars}
              </Link>
              <Link prefetch={false} href={`/${locale}/studio`}>
                {m.nav.studio}
              </Link>
              <Link prefetch={false} href={`/${other}`} lang={other} dir="auto">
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
