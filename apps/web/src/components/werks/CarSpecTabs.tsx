'use client';

import { useRef, useState } from 'react';

export type SpecRow = { label: string; value: string };
export type SpecTab = { id: string; label: string; rows: SpecRow[]; empty?: string };

/* The four tabs from the owner's car page reference. Everything inside them is
   read off the car's own record; a field the manufacturer did not publish is
   written out as such instead of being left blank or guessed.

   Every panel is rendered and the inactive ones are hidden, so each tab's
   aria-controls names an element that is really there. Arrow keys move between
   tabs and follow the reading direction: in RTL, ArrowRight goes to the previous
   tab. */
export function CarSpecTabs({ tabs }: { tabs: SpecTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id ?? '');
  const current = tabs.find((x) => x.id === active) ?? tabs[0];
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const i = tabs.findIndex((t) => t.id === current?.id);
    if (i < 0) return;
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    let next = i;
    if (e.key === 'ArrowRight') next = rtl ? i - 1 : i + 1;
    else if (e.key === 'ArrowLeft') next = rtl ? i + 1 : i - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    else return;
    e.preventDefault();
    const clamped = Math.min(Math.max(next, 0), tabs.length - 1);
    setActive(tabs[clamped].id);
    buttons.current[clamped]?.focus();
  }

  return (
    <section className="spec-card" aria-label={current?.label}>
      <div className="spec-tabs" role="tablist" onKeyDown={onKeyDown}>
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={tab.id === current?.id}
            aria-controls={`panel-${tab.id}`}
            tabIndex={tab.id === current?.id ? 0 : -1}
            className="spec-tab"
            onClick={() => setActive(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className="spec-panel"
          role="tabpanel"
          id={`panel-${tab.id}`}
          aria-labelledby={`tab-${tab.id}`}
          hidden={tab.id !== current?.id}
        >
          {tab.rows.length > 0 ? (
            <dl className="spec-rows">
              {tab.rows.map((r) => (
                <div key={r.label} className="spec-row">
                  <dt>{r.label}</dt>
                  <dd>
                    <bdi>{r.value}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="spec-empty">{tab.empty}</p>
          )}
        </div>
      ))}
    </section>
  );
}
