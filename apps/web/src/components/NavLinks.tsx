'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * The desktop nav. It stays a server-rendered list of links; the only thing the
 * browser does here is mark the current page, which the server cannot know in a
 * shared layout. The active item is marked with aria-current="page" and the
 * stylesheet paints that in the identity red, so the state is announced to
 * assistive tech as well as shown.
 */
export function NavLinks({
  brandLabel,
  items,
}: {
  brandLabel: string;
  items: { href: string; label: string; exact?: boolean }[];
}) {
  const pathname = usePathname() ?? '';
  const matches = (item: { href: string; exact?: boolean }) => {
    if (item.href.includes('#')) return false;
    if (item.exact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };
  /* One active item only: /cars/compare sits under /cars, so the
     longest matching href wins and the catalogue does not light up
     beside Compare. */
  const activeHref = items.filter(matches).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const isActive = (item: { href: string; exact?: boolean }) => item.href === activeHref;
  return (
    <nav className="links" aria-label={brandLabel}>
      {items.map((item) => (
        <Link
          key={item.href}
          prefetch={false}
          href={item.href}
          aria-current={isActive(item) ? 'page' : undefined}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
