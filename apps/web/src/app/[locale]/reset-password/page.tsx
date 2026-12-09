import { getTranslations } from 'next-intl/server';
import { Alert } from '@gap/ui';
import { ResetPasswordForm } from './ResetPasswordForm';

// The link carries a one-time token, so this page is never prerendered or cached.
export const dynamic = 'force-dynamic';

export default async function ResetPasswordPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { locale } = await params;
  const raw = (await searchParams).token;
  const token = typeof raw === 'string' ? raw : Array.isArray(raw) ? raw[0] : undefined;
  const t = await getTranslations({ locale, namespace: 'passwordReset' as never });
  return (
    <main className="admin-login" style={{ maxWidth: 420, margin: '4rem auto', padding: '0 1rem' }}>
      <h1>{t('resetTitle' as never)}</h1>
      <p>{t('resetIntro' as never)}</p>
      {token ? (
        <ResetPasswordForm locale={locale} token={token} />
      ) : (
        <Alert tone="error">{t('tokenMissing' as never)}</Alert>
      )}
      <p>
        <a href={`/${locale}/forgot-password`}>{t('requestAnother' as never)}</a>
      </p>
    </main>
  );
}
