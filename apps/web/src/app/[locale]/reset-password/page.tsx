import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { ResetPasswordForm } from './ResetPasswordForm';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reset' as never });
  return { title: t('newTitle' as never), robots: { index: false, follow: false } };
}

/**
 * The token travels in the query string, exactly as it does in the email. It is read here
 * and handed to the form; it is never printed, logged or kept after the submit.
 */
export default async function ResetPasswordPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { locale } = await params;
  const { token } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'reset' as never });
  return (
    <PageShell>
      <h1>{t('newTitle' as never)}</h1>
      <p>{t('newLede' as never)}</p>
      {token ? (
        <ResetPasswordForm locale={locale} token={token} />
      ) : (
        <p>{t('missingToken' as never)}</p>
      )}
    </PageShell>
  );
}
