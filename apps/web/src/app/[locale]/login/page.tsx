import { getTranslations } from 'next-intl/server';
import { LoginForm } from './LoginForm';

// Session-gated: never prerender this route at build time.
export const dynamic = 'force-dynamic';
export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'admin.login' as never });
  return (
    <main className="admin-login" style={{ maxWidth: 420, margin: '4rem auto', padding: '0 1rem' }}>
      <h1>{t('title' as never)}</h1>
      <LoginForm locale={locale} />
    </main>
  );
}
