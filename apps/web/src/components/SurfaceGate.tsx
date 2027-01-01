'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

export interface SurfaceState {
  registrationOpen: boolean;
  garageOpen: boolean;
}

/* Closed until the per-request state answers: a static page must never
   advertise a door the current deployment keeps shut. */
export function useSurfaceState(): SurfaceState {
  const [state, setState] = useState<SurfaceState>({
    registrationOpen: false,
    garageOpen: false,
  });
  useEffect(() => {
    let live = true;
    fetch('/api/surface-state', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (live && data)
          setState({
            registrationOpen: data.registrationOpen === true,
            garageOpen: data.garageOpen === true,
          });
      })
      .catch(() => {
        /* state unknown: doors stay unadvertised */
      });
    return () => {
      live = false;
    };
  }, []);
  return state;
}

export function RegistrationHeaderLink({ locale, label }: { locale: string; label: string }) {
  const { registrationOpen } = useSurfaceState();
  if (!registrationOpen) return null;
  return (
    <Link prefetch={false} className="btn primary top-btn" href={`/${locale}/sign-up`}>
      {label}
    </Link>
  );
}

export function GarageGate({
  href,
  label,
  openNote,
  closedNote,
}: {
  href: string;
  label: string;
  openNote: string;
  closedNote: string;
}) {
  const { garageOpen } = useSurfaceState();
  return garageOpen ? (
    <>
      <Link className="btn primary" href={href}>
        {label}
      </Link>
      <p className="car-rail-line">{openNote}</p>
    </>
  ) : (
    <p className="car-rail-line">{closedNote}</p>
  );
}
