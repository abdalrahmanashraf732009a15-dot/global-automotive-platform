'use client';

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

/** The three panels the reference design stacks under a car's numbers. The panels
 *  themselves are rendered on the server and handed in, so nothing is fetched twice. */
export function CarTabs({
  labels,
  overview,
  specs,
  sources,
}: {
  labels: { overview: string; specs: string; sources: string };
  overview: ReactNode;
  specs: ReactNode;
  sources: ReactNode;
}) {
  const [tab, setTab] = useState<'overview' | 'specs' | 'sources'>('overview');
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const items = [
    { key: 'overview' as const, label: labels.overview, body: overview },
    { key: 'specs' as const, label: labels.specs, body: specs },
    { key: 'sources' as const, label: labels.sources, body: sources },
  ];
  const active = items.find((i) => i.key === tab) ?? items[0];

  /* The tablist keyboard pattern: one tab in the tab order, arrows move
     between tabs (mirrored in RTL, where the next tab sits to the left),
     Home/End jump to the ends, and focus follows the selection. */
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const rtl = document.documentElement.dir === 'rtl';
    const step =
      event.key === 'ArrowRight' ? (rtl ? -1 : 1) : event.key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0;
    let next: number | null = null;
    if (step !== 0) next = (index + step + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    if (next === null) return;
    event.preventDefault();
    setTab(items[next].key);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="cartabs">
      <div className="tabs" role="tablist" aria-label={labels.overview}>
        {items.map((i, index) => (
          <button
            key={i.key}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            id={`car-tab-${i.key}`}
            type="button"
            role="tab"
            aria-selected={tab === i.key}
            aria-controls="car-tabpanel"
            tabIndex={tab === i.key ? 0 : -1}
            className="tab"
            onClick={() => setTab(i.key)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {i.label}
          </button>
        ))}
      </div>
      <div
        className="cartabs-panel"
        role="tabpanel"
        id="car-tabpanel"
        aria-labelledby={`car-tab-${active.key}`}
      >
        {active.body}
      </div>
    </div>
  );
}
