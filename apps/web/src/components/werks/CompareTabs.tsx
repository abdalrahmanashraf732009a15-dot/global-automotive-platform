'use client';

import { useState } from 'react';

export type CompareRow = { label: string; a: string; b: string };
export type CompareTab = { id: string; label: string; rows: CompareRow[]; empty?: string };

/* The four tabs from the owner's comparison reference: the field on one side,
   then the two cars' values either side of the divider. Every value is a field
   of the two records; a field neither car published is written out as such. */
export function CompareTabs({ tabs }: { tabs: CompareTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id ?? '');
  const current = tabs.find((x) => x.id === active) ?? tabs[0];

  return (
    <section className="spec-card cmp-card" aria-label={current?.label}>
      <div className="spec-tabs" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`ctab-${tab.id}`}
            aria-selected={tab.id === current?.id}
            aria-controls={`cpanel-${tab.id}`}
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
        id={`cpanel-${current?.id}`}
        aria-labelledby={`ctab-${current?.id}`}
      >
        {current && current.rows.length > 0 ? (
          <dl className="cmp-rows">
            {current.rows.map((r) => (
              <div key={r.label} className="cmp-row">
                <dt>{r.label}</dt>
                <dd className="cmp-a">
                  <bdi>{r.a}</bdi>
                </dd>
                <dd className="cmp-b">
                  <bdi>{r.b}</bdi>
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
