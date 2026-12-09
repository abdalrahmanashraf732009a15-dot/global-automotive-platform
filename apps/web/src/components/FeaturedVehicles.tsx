'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { VehiclePhotoInfo } from '@/lib/vehicle-photos';
import { VehiclePhoto } from './VehiclePhoto';

/**
 * Featured vehicles: the band the reference design puts under the brand row.
 *
 * Tabs filter what is on screen; a tab with nothing behind it says so instead of
 * showing an empty grid. A card carries the car's own photograph when the site
 * has one, and otherwise says the photo is missing rather than substituting a
 * drawing or another car's picture.
 */
export type FeaturedItem = {
  id: string;
  make: string;
  model: string;
  year: number;
  trim: string;
  bodyStyle: string | null;
  powerHp: number | null;
  torqueNm: number | null;
  displacementCc: number | null;
  photo: VehiclePhotoInfo | null;
};

const TAB_KEYS = ['all', 'supercars', 'suv', 'electric', 'luxury', 'sports'] as const;
type TabKey = (typeof TAB_KEYS)[number];

function inTab(item: FeaturedItem, tab: TabKey): boolean {
  if (tab === 'all') return true;
  const body = (item.bodyStyle ?? '').toLowerCase();
  if (tab === 'suv') return body.includes('suv') || body.includes('crossover');
  if (tab === 'sports') return body.includes('coupe') || body.includes('sports');
  /* No row in the catalogue is classified as a supercar, an EV or a luxury trim
     yet. Those tabs therefore show the honest empty line, never a made-up car. */
  return false;
}

export function FeaturedVehicles({
  locale,
  items,
  labels,
}: {
  locale: string;
  items: FeaturedItem[];
  labels: Record<string, string>;
}) {
  const [tab, setTab] = useState<TabKey>('all');
  const shown = items.filter((i) => inTab(i, tab));

  return (
    <section className="sec featured" id="featured" aria-labelledby="featured-title">
      <div className="wrap">
        <div className="sec-head sec-head-row">
          <h2 id="featured-title">{labels.title}</h2>
          <div className="tabs" role="tablist" aria-label={labels.title}>
            {TAB_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className="tab"
                onClick={() => setTab(key)}
              >
                {labels[key]}
              </button>
            ))}
          </div>
        </div>

        {shown.length === 0 ? (
          <p className="tabs-empty">{labels.emptyTab ?? labels.all}</p>
        ) : (
          <ul className="vehgrid">
            {shown.map((v) => (
              <li className="vehcard" key={v.id}>
                <Link className="vehcard-media" href={`/${locale}/cars/${v.id}`}>
                  <VehiclePhoto
                    photo={v.photo}
                    alt={`${v.year} ${v.make} ${v.model}`}
                    make={v.make}
                    model={v.model}
                    missingLabel={labels.noImage}
                  />
                </Link>
                <div className="vehcard-body">
                  <p className="vehcard-badges">
                    <span>{v.year}</span>
                    {v.bodyStyle ? <span>{v.bodyStyle}</span> : null}
                  </p>
                  <h3>
                    <Link href={`/${locale}/cars/${v.id}`}>
                      {v.make} {v.model}
                    </Link>
                  </h3>
                  <ul className="vehcard-specs">
                    <li>
                      <b>{v.powerHp ?? '—'}</b>
                      <span>hp</span>
                    </li>
                    <li>
                      <b>{v.torqueNm ?? '—'}</b>
                      <span>Nm</span>
                    </li>
                    <li>
                      <b>{v.displacementCc ?? '—'}</b>
                      <span>cc</span>
                    </li>
                  </ul>
                  <p className="vehcard-price">{labels.priceUnavailable}</p>
                  <Link className="btn ghost vehcard-cta" href={`/${locale}/cars/${v.id}`}>
                    {labels.viewDetails}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
