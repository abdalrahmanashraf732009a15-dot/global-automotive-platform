import { getTranslations } from 'next-intl/server';
import { ForgotPasswordForm } from './ForgotPasswordForm';

// Nothing to prerender: the form posts to the API at request time.
export const dynamic = 'force-dynamic';

export default async function ForgotPasswordPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'passwordReset' as never });
  return (
    <main className="admin-login" style={{ maxWidth: 420, margin: '4rem auto', padding: '0 1rem' }}>
      <h1>{t('forgotTitle' as never)}</h1>
      <p>{t('forgotIntro' as never)}</p>
      <ForgotPasswordForm locale={locale} />
    </main>
  );
}
