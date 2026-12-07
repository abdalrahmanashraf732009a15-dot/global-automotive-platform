'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * The admin sections. The same list is drawn twice: as the sidebar on a wide screen and
 * inside the القائمة drawer on a phone, so a narrow screen never gets a sidebar lying on
 * top of the content. Icons are decorative; the label beside each one carries the name.
 */
const icons: Record<string, string> = {
  dashboard: 'M4 4h6.5v9H4zM13.5 4H20v5h-6.5zM13.5 12.5H20V20h-6.5zM4 16.5h6.5V20H4z',
  parts: 'M12 3 3.5 7.5v9L12 21l8.5-4.5v-9zM3.5 7.5 12 12l8.5-4.5M12 12v9',
  users:
    'M9 11a3.4 3.4 0 1 0 0-6.8A3.4 3.4 0 0 0 9 11M2.5 20c1-3.4 3.6-5.1 6.5-5.1s5.5 1.7 6.5 5.1M16.8 4.6a3 3 0 0 1 0 5.8M18 13.2c2 .6 3.3 2.2 4 4.6',
  moderation: 'M12 3l7 3v6c0 4.2-3 7.3-7 9-4-1.7-7-4.8-7-9V6zM9 12l2 2 4-4',
};

export type AdminNavItem = { href: string; label: string; icon: string; exact?: boolean };

export function AdminNav({ items, label }: { items: AdminNavItem[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav className="admin-nav" aria-label={label}>
      <ul>
        {items.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                prefetch={false}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                data-active={active ? 'true' : 'false'}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d={icons[item.icon]} />
                </svg>
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
