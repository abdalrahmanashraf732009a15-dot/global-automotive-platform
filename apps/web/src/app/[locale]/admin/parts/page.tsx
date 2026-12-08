import { getTranslations } from 'next-intl/server';
import Link from 'next/link';

// Session-gated: never prerender this route at build time.
export const dynamic = 'force-dynamic';
export default async function AdminParts({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'admin.parts' as never });
  return (
    <>
      <h1>{t('title' as never)}</h1>
      {/* Honest placeholder: the parts catalogue is not built, so this screen says what
          the section will hold and points at the public catalogue that does exist. */}
      <div className="adm-empty">
        <svg
          viewBox="0 0 24 24"
          width="30"
          height="30"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9zM3.5 7.5 12 12l8.5-4.5M12 12v9" />
        </svg>
        <p>{t('placeholder' as never)}</p>
        <Link prefetch={false} className="adm-stat-link" href={`/${locale}/cars`}>
          {t('openCatalog' as never)}
        </Link>
      </div>
    </>
  );
}
