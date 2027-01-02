'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useSurfaceState } from './SurfaceGate';

/**
 * The below-760px menu.
 *
 * It stays a real <details>/<summary>, so it toggles from the keyboard and works
 * with JavaScript off. The one thing <details> cannot do on its own is close
 * itself when a link inside it is followed: the app router keeps the layout
 * mounted across navigation, so the panel stayed open over the new page. This
 * component closes it on link click and on Escape, which costs one small
 * hydrated component instead of a menu that hides the page it just opened.
 */
export function MobileMenu({
  label,
  navLabel,
  links,
  registrationLink,
}: {
  label: string;
  navLabel: string;
  links: { href: string; label: string; exact?: boolean }[];
  registrationLink?: { href: string; label: string };
}) {
  const { registrationOpen } = useSurfaceState();
  const allLinks = registrationOpen && registrationLink ? [...links, registrationLink] : links;
  const [open, setOpen] = useState(false);
  /* The current page is marked in the panel as well as in the desktop nav, so
     the red "you are here" state is the same in both. */
  const pathname = usePathname() ?? '';
  const isActive = (l: { href: string; exact?: boolean }) => {
    if (l.href.includes('#')) return false;
    if (l.exact) return pathname === l.href;
    return pathname === l.href || pathname.startsWith(`${l.href}/`);
  };
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      ref.current?.querySelector('summary')?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <details
      className="mmenu"
      open={open}
      ref={ref}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>{label}</summary>
      <div className="mmenu-panel">
        <nav aria-label={navLabel}>
          <ul>
            {allLinks.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={isActive(l) ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </details>
  );
}
