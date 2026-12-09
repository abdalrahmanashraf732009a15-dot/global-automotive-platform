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

/* Example figures, by marque, for the card's price, 0-100 time and range. The
 * catalogue holds none of the three, and the owner's decision for this screen is
 * marked example data, so every figure is tagged on the card and disclosed under
 * the band. A marque with no entry prints the dash the rest of the site uses. */
export type CardDemo = {
  make: string;
  price: string;
  hp: string;
  zeroToHundred: string;
  range: string;
};

export function FeaturedVehicles({
  locale,
  items,
  demo,
  labels,
}: {
  locale: string;
  items: FeaturedItem[];
  demo: CardDemo[];
  labels: Record<string, string>;
}) {
  const [tab, setTab] = useState<TabKey>('all');
  const shown = items.filter((i) => inTab(i, tab));
  const demoFor = (make: string) => demo.find((d) => d.make === make) ?? null;

  return (
    <section className="sec featured" id="featured" aria-labelledby="featured-title">
      <div className="wrap">
        <div className="feat-head">
          <h2 id="featured-title">{labels.title}</h2>
          <Link prefetch={false} className="feat-all" href={`/${locale}/cars`}>
            {labels.viewAll}
            <svg
              className="ico"
              viewBox="0 0 24 24"
              width={16}
              height={16}
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M4 12h15m-6-6 6 6-6 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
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
                  {/* The reference puts the car's class over the photograph and its
                      rating opposite it. The class is the car's own body style; the
                      rating is example data and says so, on the card and under the
                      band. */}
                  <span className="vehcard-cat">{v.bodyStyle ?? labels.notAvailable}</span>
                  <span className="vehcard-rating" aria-label={labels.ratingLabel}>
                    <b dir="ltr">{labels.exampleRating}</b>
                    <span aria-hidden="true">★</span>
                    <span>{labels.exampleReviews}</span>
                    <em>{labels.exampleTag}</em>
                  </span>
                </Link>
                <div className="vehcard-body">
                  <h3>
                    <Link prefetch={false} href={`/${locale}/cars/${v.id}`}>
                      {v.make} {v.model}
                    </Link>
                  </h3>
                  <p className="vehcard-by">
                    {labels.cardBy} {v.make}, {v.year}
                  </p>
                  {/* The three figures the reference prints on the card. Power is
                      the car's own record where the catalogue holds one; where it
                      does not, the card prints the example figure its marque is
                      given so the row of cards stays even, and the EXAMPLE tag on
                      the price covers it. A marque with no example entry keeps the
                      dash rather than a number nobody sourced. */}
                  <ul className="vehcard-chips">
                    <li>
                      <svg
                        className="ico"
                        viewBox="0 0 24 24"
                        width={14}
                        height={14}
                        aria-hidden="true"
                        focusable="false"
                      >
                        <path
                          d="M4 16a8 8 0 1 1 16 0"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                        <path
                          d="m12 16 4-5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span dir="ltr">
                        {v.powerHp !== null
                          ? `${v.powerHp} ${labels.unitHp}`
                          : demoFor(v.make)
                            ? `${demoFor(v.make)!.hp} ${labels.unitHp}`
                            : '—'}
                      </span>
                    </li>
                    <li>
                      <svg
                        className="ico"
                        viewBox="0 0 24 24"
                        width={14}
                        height={14}
                        aria-hidden="true"
                        focusable="false"
                      >
                        <circle
                          cx="12"
                          cy="12"
                          r="8"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                        />
                        <path
                          d="M12 7.5V12l3 2"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span dir="ltr">
                        {labels.zeroToHundred}{' '}
                        {demoFor(v.make)
                          ? `${demoFor(v.make)!.zeroToHundred} ${labels.unitSeconds}`
                          : '—'}
                      </span>
                    </li>
                    <li>
                      <svg
                        className="ico"
                        viewBox="0 0 24 24"
                        width={14}
                        height={14}
                        aria-hidden="true"
                        focusable="false"
                      >
                        <path
                          d="M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span dir="ltr">
                        {labels.specRange}{' '}
                        {demoFor(v.make) ? `${demoFor(v.make)!.range} ${labels.unitKm}` : '—'}
                      </span>
                    </li>
                  </ul>
                  <p className="vehcard-price">
                    {demoFor(v.make) ? demoFor(v.make)!.price : labels.priceUnavailable}
                    <em className="vehcard-example">{labels.exampleTag}</em>
                  </p>
                  <Link
                    prefetch={false}
                    className="btn primary vehcard-cta"
                    href={`/${locale}/cars/${v.id}`}
                  >
                    {labels.viewDetails}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
        {shown.length > 0 ? <p className="feat-note">{labels.exampleNote}</p> : null}
      </div>
    </section>
  );
}
