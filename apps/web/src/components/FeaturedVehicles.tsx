'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { VehiclePhotoInfo } from '@/lib/vehicle-photos';
import { ASSET_CARS } from '@/lib/image-display';
import { VehiclePhoto } from './VehiclePhoto';

/**
 * Featured vehicles: the four-card band the reference frame puts under the brand
 * row.
 *
 * A card carries four things and no more: the picture, the name, one row of
 * three outlined chips (power, the 0-100 time, then the drive or engine), and a
 * full-width button where the slot under it used to hold an amount (order 060
 * WP56: nothing is priced, so the button takes the slot). There is no status chip,
 * no model year, no rating and no by-line: the frame does not draw them, and
 * adding one is designing instead of matching.
 *
 * A figure the record does not hold prints a dash in the same chip, so the row
 * never reflows and nothing is invented to fill it.
 */
export type FeaturedItem = {
  id: string;
  name: string;
  /* Make and model as the record states them, apart: splitting `name` on
     its first space breaks a multi-word marque ("Land Rover Defender"
     became make "Land", model "Rover Defender"). */
  make: string;
  model: string;
  photo: VehiclePhotoInfo | null;
  body: string | null;
  powerHp: number | null;
  zeroToHundred: number | null;
  /** Second chip's fallbacks, in order, so the chip is never a bare dash when
   *  the record holds anything usable for it. */
  drive: string | null;
  engine: string | null;
  fuel: string | null;
};

const TAB_KEYS = ['all', 'supercars', 'suv', 'electric', 'luxury', 'sports'] as const;
type TabKey = (typeof TAB_KEYS)[number];

const DASH = '—';

/** The second chip: 0-100 when the record holds it, else the drive, the engine or
 *  the fuel, in that order, so it is never a bare dash while something is known. */
function specChip(item: FeaturedItem, labels: Record<string, string>): string {
  if (item.zeroToHundred !== null) {
    return `${item.zeroToHundred} ${labels.unitSeconds} ${labels.zeroToHundred}`;
  }
  return item.drive ?? item.engine ?? item.fuel ?? DASH;
}

/** A chip holds a figure, not a sentence: a full engine description ("1.6L HEV
 *  (Smartstream G1.6 GDI Hybrid)") belongs in the car page's spec table, so the
 *  chip skips anything longer than this and takes the next usable field. */
const CHIP_MAX = 16;

function chipFit(value: string | null | undefined, shown: string): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === shown || trimmed.length > CHIP_MAX) return null;
  return trimmed;
}

/** The third chip: the next spec the row has not already shown. */
function thirdChip(item: FeaturedItem, labels: Record<string, string>): string {
  const shown = specChip(item, labels);
  /* Shortest first, so the three chips stay on one line: a long spec would wrap
     the row and break the four cards' shared baseline. The chip still carries a
     real field from the record, never a shortened or invented one. */
  const fits = [item.engine, item.fuel, item.drive]
    .map((v) => chipFit(v, shown))
    .filter((v): v is string => Boolean(v))
    .sort((a, b) => a.length - b.length);
  return fits[0] ?? DASH;
}

function inTab(item: FeaturedItem, tab: TabKey): boolean {
  if (tab === 'all') return true;
  const b = (item.body ?? '').toLowerCase();
  if (tab === 'suv') return b.includes('suv') || b.includes('crossover');
  if (tab === 'sports') return b.includes('coupe') || b.includes('sports');
  /* No row in the catalogue is classified as a supercar, an EV or a luxury trim
     yet, so those keys match nothing. The tab bar below hides any tab with no
     car behind it instead of offering a permanently empty panel. */
  return false;
}

export function FeaturedVehicles({
  locale,
  items,
  labels,
  displayed = false,
}: {
  locale: string;
  items: FeaturedItem[];
  labels: Record<string, string>;
  /** Whether the record allows the catalogue's pictures (order 027). The page
   *  decides it from the database and hands the card the decision, never the record. */
  displayed?: boolean;
}) {
  const [tab, setTab] = useState<TabKey>('all');
  /* Only tabs that hold at least one of the featured cars are drawn: a tab
     whose category the catalogue does not carry yet (supercars, electric,
     luxury) is a dead control, and with a single surviving tab the bar itself
     says nothing, so it is not drawn either. The empty line below remains
     for a band with no cars at all. */
  const visibleTabs = TAB_KEYS.filter((key) => items.some((i) => inTab(i, key)));
  const activeTab = visibleTabs.includes(tab) ? tab : 'all';
  const shown = items.filter((i) => inTab(i, activeTab));

  return (
    <section className="sec featured" id="featured" aria-labelledby="featured-title">
      <div className="wrap">
        <div className="feat-head home-sec-head">
          <h2 id="featured-title">{labels.title}</h2>
          <Link prefetch={false} className="feat-all home-sec-all" href={`/${locale}/cars`}>
            {labels.viewAll}
          </Link>
        </div>
        {visibleTabs.length > 1 ? (
          <div className="tabs" role="tablist" aria-label={labels.title}>
            {visibleTabs.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                className="tab"
                onClick={() => setTab(key)}
              >
                {labels[key]}
              </button>
            ))}
          </div>
        ) : null}

        {shown.length === 0 ? (
          <p className="tabs-empty">{labels.emptyTab}</p>
        ) : (
          <ul className="vehgrid">
            {shown.map((v) => (
              <li className="vehcard" key={v.id}>
                {/* The picture is a link to the car, and what the link shows is
                    its name. The photograph's own alt is empty by design
                    (car-photos.ts leaves the description to the caller), so `??`
                    never reached the car's name and the link had none at all;
                    `||` treats the empty string as the missing value it is. With
                    no photograph the panel prints the car's name and the line
                    saying the picture is missing, and both are read as the link's
                    name. The link is in the tab order so a keyboard reaches it.

                    No aria-label here, deliberately. axe's
                    label-content-name-mismatch reads the text a visitor sees,
                    which inside the panel includes the brand word and the parts
                    the layout separates with whitespace, joined without those
                    separators; no label can contain that string, so the name has
                    to come from the content. The label this replaced named only
                    the car and the rule flagged all four cards, in ar and en. */}
                <Link className="vehcard-media" href={`/${locale}/cars/${v.id}`}>
                  <VehiclePhoto
                    assetId={ASSET_CARS}
                    displayed={displayed}
                    photo={v.photo}
                    alt={v.photo?.alt || v.name}
                    make={v.make}
                    model={v.model}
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
                      <span dir="ltr">{specChip(v, labels)}</span>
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
                      <span dir="ltr">{thirdChip(v, labels)}</span>
                    </li>
                  </ul>
                  <div className="vehcard-slot">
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
