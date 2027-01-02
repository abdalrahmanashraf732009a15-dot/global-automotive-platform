'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * Approved footer variants: detailed on public pages, minimal on the
 * sign-in / sign-up screens, and no site footer at all inside the
 * full-screen studio. The layout is a server component and cannot see the
 * pathname, so both variants are rendered on the server and this gate picks
 * one on the client.
 */
export function FooterGate({ detailed, minimal }: { detailed: ReactNode; minimal: ReactNode }) {
  const pathname = usePathname() ?? '';
  if (/\/studio(\/|$)/.test(pathname)) return null;
  if (/\/(sign-in|sign-up|login|recovery)(\/|$)/.test(pathname)) return <>{minimal}</>;
  return <>{detailed}</>;
}
