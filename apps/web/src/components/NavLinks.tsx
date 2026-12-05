'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * The header nav. A client component only because the current section has to be
 * marked: the layout is a server component and cannot read the pathname, and a
 * CSS-only active state is not possible for a shared layout.
 *
 * The marker is aria-current="page", which is what a screen reader announces,
 * so the accent underline and the accessible state cannot drift apart.
 */
export default function NavLinks({ links }: { links: { href: string; label: string }[] }) {
  const pathname = usePathname() ?? '';
  const isCurrent = (href: string) => {
    /* A hash link is an anchor on the page it points at, never a section of its
       own: without this, /ar#modifications would mark "modifications" as the
       current page while the visitor is on the home page. */
    if (href.includes('#')) return false;
    const path = href;
    if (!path) return false;
    return pathname === path || pathname.startsWith(`${path}/`);
  };
  return (
    <nav className="links">
      {links.map((l) => (
        <Link key={l.href} href={l.href} aria-current={isCurrent(l.href) ? 'page' : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
