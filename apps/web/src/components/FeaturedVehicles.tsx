'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { VehiclePhotoInfo } from '@/lib/vehicle-photos';
import { VehiclePhoto } from './VehiclePhoto';

/**
 * Featured vehicles: the four-card band the reference frame puts under the brand
 * row.
 *
 * A card carries four things and no more: the picture, the name, one row of
 * three outlined chips (power, the 0-100 time, then the drive or engine), and a
 * slot at the bottom that holds the price and turns into a full-width button on
 * hover. There is no status chip, no model year, no rating and no by-line: the
 * frame does not draw them, and adding one is designing instead of matching.
 *
 * A figure the record does not hold prints a dash in the same chip, so the row
 * never reflows and nothing is invented to fill it.
 */
export type FeaturedItem = {
  id: string;
  name: string;
  photo: VehiclePhotoInfo | null;
  body: string | null;
  powerHp: number | null;
  zeroToHundred: number | null;
  /** Second chip's fallbacks, in order, so the chip is never a bare dash when
   *  the record holds anything usable for it. */
  drive: string | null;
  engine: string | null;
  fuel: string | null;
  /** Third chip, and the slot under it: the figure with its own currency, or the
   *  words "Price on request" when the maker publishes no figure. */
  price: { text: string; muted: boolean } | null;
};

const TAB_KEYS = ['all', 'supercars', 'suv', 'electric', 'luxury', 'sports'] as const;
type TabKey = (typeof TAB_KEYS)[number];

const DASH = '—';

function inTab(item: FeaturedItem, tab: TabKey): boolean {
  if (tab === 'all') return true;
  const b = (item.body ?? '').toLowerCase();
  if (tab === 'suv') return b.includes('suv') || b.includes('crossover');
  if (tab === 'sports') return b.includes('coupe') || b.includes('sports');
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
        <div className="feat-head">
          <h2 id="featured-title">{labels.title}</h2>
          <Link prefetch={false} className="feat-all" href={`/${locale}/cars`}>
            {labels.viewAll}
          </Link>
        </div>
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

        {shown.length === 0 ? (
          <p className="tabs-empty">{labels.emptyTab}</p>
        ) : (
          <ul className="vehgrid">
            {shown.map((v) => (
              <li className="vehcard" key={v.id}>
                <Link className="vehcard-media" href={`/${locale}/cars/${v.id}`} tabIndex={-1}>
                  <VehiclePhoto
                    photo={v.photo}
                    alt={v.photo?.alt ?? v.name}
                    make={v.name.split(' ')[0]}
                    model={v.name.split(' ').slice(1).join(' ')}
                    missingLabel={labels.noImage}
                  />
                </Link>
                <div className="vehcard-body">
                  <h3>
                    <Link prefetch={false} href={`/${locale}/cars/${v.id}`}>
                      {v.name}
                    </Link>
                  </h3>
                  <ul className="vehcard-chips">
                    <li>
                      <svg
                        className="ico"
                        viewBox="0 0 24 24"
                        width={12}
                        height={12}
                        aria-hidden="true"
                        focusable="false"
                      >
                        <path
                          d="M4 16a8 8 0 1 1 16 0"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                        <path
                          d="m12 16 4-5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span dir="ltr">
                        {v.powerHp !== null ? `${v.powerHp} ${labels.unitHp}` : DASH}
                      </span>
                    </li>
                    <li>
                      <svg
                        className="ico"
                        viewBox="0 0 24 24"
                        width={12}
                        height={12}
                        aria-hidden="true"
                        focusable="false"
                      >
                        <circle
                          cx="12"
                          cy="12"
                          r="8"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.9"
                        />
                        <path
                          d="M12 7.5V12l3 2"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span dir="ltr">
                        {v.zeroToHundred !== null
                          ? `${v.zeroToHundred} ${labels.unitSeconds} ${labels.zeroToHundred}`
                          : (v.drive ?? v.engine ?? v.fuel ?? DASH)}
                      </span>
                    </li>
                    <li>
                      <svg
                        className="ico"
                        viewBox="0 0 24 24"
                        width={12}
                        height={12}
                        aria-hidden="true"
                        focusable="false"
                      >
                        <path
                          d="M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span dir="ltr">{v.price ? v.price.text : labels.priceOnRequest}</span>
                    </li>
                  </ul>
                  <div className="vehcard-slot">
                    <p
                      className={`vehcard-price${v.price && !v.price.muted ? '' : ' is-dash'}`}
                      dir="ltr"
                    >
                      {!v.price
                        ? labels.priceOnRequest
                        : v.price.text === 'price_on_request'
                          ? labels.priceOnRequest
                          : v.price.text}
                    </p>
                    <Link prefetch={false} className="vehcard-cta" href={`/${locale}/cars/${v.id}`}>
                      {labels.viewDetails}
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
