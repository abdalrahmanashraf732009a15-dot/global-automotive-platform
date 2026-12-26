import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { ForgotPasswordForm } from './ForgotPasswordForm';

export const dynamic = 'force-dynamic';

/* A reset page is not a destination: it is reached from the sign-in form, and it is never
   indexed. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'reset' as never });
  return {
    title: t('forgotTitle' as never),
    robots: { index: false, follow: false },
  };
}

export default async function ForgotPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'reset' as never });
  return (
    <PageShell>
      <h1>{t('forgotTitle' as never)}</h1>
      <p>{t('forgotLede' as never)}</p>
      <ForgotPasswordForm locale={locale} />
    </PageShell>
  );
}
