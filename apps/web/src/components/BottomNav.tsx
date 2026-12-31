'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * Mobile bottom navigation (approved design): home, cars, 3D studio in the
 * middle, community, account. Hidden on desktop by CSS, and hidden entirely
 * on the studio and auth screens (body:has rules in globals.css).
 */
export function BottomNav({
  locale,
  labels,
}: {
  locale: string;
  labels: {
    home: string;
    cars: string;
    studio: string;
    community: string;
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
      href: `/${locale}/studio`,
      label: labels.studio,
      studio: true,
      icon: 'M12 3 20 7.5v9L12 21l-8-4.5v-9zM12 12 20 7.5M12 12v9M12 12 4 7.5',
    },
    {
      href: `/${locale}/community`,
      label: labels.community,
      icon: 'M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3 2.8-4.5 5.5-4.5S12.9 17 13.5 20M16 4.6a3.5 3.5 0 0 1 0 6.8M17.5 15.7c2.2.4 3.6 1.8 4 4.3',
    },
    {
      href: `/${locale}/sign-in`,
      label: labels.account,
      icon: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5',
    },
  ];
  return (
    <nav className="bottom-nav" aria-label={labels.label}>
      {items.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={false}
            aria-current={active ? 'page' : undefined}
            className={item.studio ? 'bottom-nav-studio' : undefined}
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
