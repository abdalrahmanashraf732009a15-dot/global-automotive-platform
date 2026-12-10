'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/* The reference draws page 07 as the stage and nothing else: the build panel and
   the customisation studio are not part of the frame, so a permanently fixed
   column over the car is our own addition and it was covering the car (owner,
   2026-12-10: "the left and right panels cover the car ... they are not
   permanently fixed over the stage").

   Both panels therefore park off the stage and open over it. The stage is the
   only thing in the layout, so opening a panel never reflows it: the car does not
   jump or shrink while a panel is open, it is simply covered where the panel sits.
   Closed panels stay out of the tab order and out of the accessibility tree
   through `visibility: hidden` in the stylesheet. */

type Panel = 'build' | 'customize';

type Switches = { open: Panel | null; toggle: (panel: Panel) => void };
const SwitchContext = createContext<Switches | null>(null);

/* The two panel switches belong in the toolbar strip, between the project chip
   and the view controls, so the strip is one flex row and nothing is absolutely
   centred over the chip. The strip is rendered by the page, so the switches read
   their state from this context instead of being positioned over the stage. */
export function StudioSwitchSlot({
  labels,
}: {
  labels: { build: string; customize: string; close: string; group: string };
}) {
  const state = useContext(SwitchContext);
  if (!state) return null;
  const { open, toggle } = state;
  return (
    <div className="studio-panel-switches" role="group" aria-label={labels.group}>
      <button
        type="button"
        className="studio-switch"
        aria-expanded={open === 'build'}
        onClick={() => toggle('build')}
      >
        <svg
          className="studio-switch-icon"
          viewBox="0 0 24 24"
          width="15"
          height="15"
          aria-hidden="true"
          focusable="false"
        >
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 4v16" />
        </svg>
        {open === 'build' ? labels.close : labels.build}
      </button>
      <button
        type="button"
        className="studio-switch"
        aria-expanded={open === 'customize'}
        onClick={() => toggle('customize')}
      >
        <svg
          className="studio-switch-icon"
          viewBox="0 0 24 24"
          width="15"
          height="15"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="8" cy="17" r="2" />
        </svg>
        {open === 'customize' ? labels.close : labels.customize}
      </button>
    </div>
  );
}

export default function StudioShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<Panel | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const toggle = (panel: Panel) => setOpen((current) => (current === panel ? null : panel));

  return (
    <SwitchContext.Provider value={{ open, toggle }}>
      <div className="studio-app" data-panel={open ?? 'none'}>
        {children}
      </div>
    </SwitchContext.Provider>
  );
}
