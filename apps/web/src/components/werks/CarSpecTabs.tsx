'use client';

import { useState } from 'react';

export type SpecRow = { label: string; value: string };
export type SpecTab = { id: string; label: string; rows: SpecRow[]; empty?: string };

/* The four tabs from the owner's car page reference. Everything inside them is
   read off the car's own record; a field the manufacturer did not publish is
   written out as such instead of being left blank or guessed. */
export function CarSpecTabs({ tabs }: { tabs: SpecTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id ?? '');
  const current = tabs.find((x) => x.id === active) ?? tabs[0];

  return (
    <section className="spec-card" aria-label={current?.label}>
      <div className="spec-tabs" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={tab.id === current?.id}
            aria-controls={`panel-${tab.id}`}
            className="spec-tab"
            onClick={() => setActive(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div
        className="spec-panel"
        role="tabpanel"
        id={`panel-${current?.id}`}
        aria-labelledby={`tab-${current?.id}`}
      >
        {current && current.rows.length > 0 ? (
          <dl className="spec-rows">
            {current.rows.map((r) => (
              <div key={r.label} className="spec-row">
                <dt>{r.label}</dt>
                <dd>
                  <bdi>{r.value}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="spec-empty">{current?.empty}</p>
        )}
      </div>
    </section>
  );
}
