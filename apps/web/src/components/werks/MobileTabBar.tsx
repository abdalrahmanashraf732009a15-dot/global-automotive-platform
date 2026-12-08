import Link from 'next/link';
import { useTranslations } from 'next-intl';

/* The bottom bar from the owner's catalogue reference. Every item goes to a
   page that exists: the favourites list built for this design, the studio's
   build comparison, the catalogue, the filter card on this page, and home. */
/* `modifications` marks no tab: the bar has no slot for that page yet, and
   marking a neighbouring tab as current would say the visitor is somewhere else. */
export function MobileTabBar({
  locale,
  active,
}: {
  locale: string;
  active: 'cars' | 'favorites' | 'modifications';
}) {
  const t = useTranslations('cars');
  return (
    <>
      <nav className="cat-tabs" aria-label={t('tabsLabel')}>
        <Link
          href={`/${locale}/favorites`}
          aria-current={active === 'favorites' ? 'page' : undefined}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 20.5s-7.5-4.6-7.5-9.6A4.4 4.4 0 0 1 12 8a4.4 4.4 0 0 1 7.5 2.9c0 5-7.5 9.6-7.5 9.6Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
          {t('tabFavorites')}
        </Link>
        <Link href={`/${locale}/cars/compare`}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M4 7h7M4 12h7M4 17h7M17 5v14m-3-3 3 3 3-3"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
          {t('tabCompare')}
        </Link>
        <Link href={`/${locale}/cars`} aria-current={active === 'cars' ? 'page' : undefined}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M3 15h18M5 15l1.6-5A2 2 0 0 1 8.5 8.5h7a2 2 0 0 1 1.9 1.5L19 15v3h-2.5v-1.5h-9V18H5v-3Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
          {t('tabCars')}
        </Link>
        <Link href="#filters">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M4 7h16M7 12h10M10 17h4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
          {t('tabFilter')}
        </Link>
        <Link href={`/${locale}`}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M4 11 12 4l8 7v9h-6v-5h-4v5H4v-9Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
          {t('tabHome')}
        </Link>
      </nav>
      <div className="cat-tabs-spacer" aria-hidden="true" />
    </>
  );
}
