'use client';

import { useState, type ReactNode } from 'react';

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
  const items = [
    { key: 'overview' as const, label: labels.overview, body: overview },
    { key: 'specs' as const, label: labels.specs, body: specs },
    { key: 'sources' as const, label: labels.sources, body: sources },
  ];
  const active = items.find((i) => i.key === tab) ?? items[0];
  return (
    <div className="cartabs">
      <div className="tabs" role="tablist" aria-label={labels.overview}>
        {items.map((i) => (
          <button
            key={i.key}
            type="button"
            role="tab"
            aria-selected={tab === i.key}
            className="tab"
            onClick={() => setTab(i.key)}
          >
            {i.label}
          </button>
        ))}
      </div>
      <div className="cartabs-panel" role="tabpanel">
        {active.body}
      </div>
    </div>
  );
}
