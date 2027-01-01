'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

/**
 * Language switch that stays on the current page: only the locale segment
 * changes, and the query/hash the visitor arrived with are preserved.
 * Sending every switch to the other locale's home lost the car/offer/
 * workshop the visitor was reading.
 */
export function LanguageSwitch({
  locale,
  other,
  otherDir,
  children,
}: {
  locale: string;
  other: string;
  otherDir: string;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? `/${locale}`;
  const base =
    pathname === `/${locale}` || pathname.startsWith(`/${locale}/`)
      ? `/${other}${pathname.slice(locale.length + 1)}`
      : `/${other}`;
  const [href, setHref] = useState(base);
  useEffect(() => {
    setHref(`${base}${window.location.search}${window.location.hash}`);
  }, [base]);
  return (
    <Link
      prefetch={false}
      className="lang"
      href={href}
      hrefLang={other}
      lang={other}
      dir={otherDir}
    >
      {children}
    </Link>
  );
}
