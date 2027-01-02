'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * Mobile bottom navigation (approved design 36): home, cars, compare,
 * favorites (the garage's saved tab, opened directly by ?tab=saved) and
 * my account. Every item is a real route; the account page itself states
 * the signed-out / closed state honestly. Hidden on desktop by CSS, and
 * hidden entirely on the studio and auth screens (body:has rules).
 */
export function BottomNav({
  locale,
  labels,
}: {
  locale: string;
  labels: {
    home: string;
    cars: string;
    compare: string;
    favorites: string;
    account: string;
    label: string;
  };
}) {
  const pathname = usePathname() ?? '';
  const items = [
    { href: `/${locale}`, label: labels.home, exact: true, icon: 'M4 11 12 4l8 7v9H4z' },
    {
      href: `/${locale}/cars`,
      label: labels.cars,
      icon: 'M4 15h16M6 15l2-5h8l2 5M7 18h.01M17 18h.01',
    },
    {
      href: `/${locale}/cars/compare`,
      label: labels.compare,
      icon: 'M8 4v13M4 8l4-4 4 4M16 20V7M12 16l4 4 4-4',
    },
    {
      href: `/${locale}/garage?tab=saved`,
      label: labels.favorites,
      icon: 'M12 20s-7-4.3-9.3-9A5.2 5.2 0 0 1 12 6.4 5.2 5.2 0 0 1 21.3 11C19 15.7 12 20 12 20z',
    },
    {
      href: `/${locale}/account`,
      label: labels.account,
      icon: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5',
    },
  ];
  return (
    <nav className="bottom-nav" aria-label={labels.label}>
      {items.map((item) => {
        const base = item.href.split('?')[0];
        /* Compare lives under /cars, so the cars item must not light up on
           the compare page: the longest matching base wins. */
        const active = item.exact
          ? pathname === base
          : (pathname === base || pathname.startsWith(`${base}/`)) &&
            !items.some(
              (other) =>
                other !== item &&
                !other.exact &&
                other.href.split('?')[0].length > base.length &&
                (pathname === other.href.split('?')[0] ||
                  pathname.startsWith(`${other.href.split('?')[0]}/`)),
            );
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={false}
            aria-current={active ? 'page' : undefined}
          >
            <svg
              className="ico"
              viewBox="0 0 24 24"
              width={22}
              height={22}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d={item.icon} />
            </svg>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
