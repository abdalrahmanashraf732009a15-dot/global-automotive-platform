import type { ReactNode } from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { FeaturedItem } from '@/components/FeaturedVehicles';
import { resolveSpecLabel, specLabel } from '@/lib/spec-labels';
import s from './home-v4.module.css';

/**
 * The four cards under the brand row.
 *
 * A card carries the picture, the car's own name, a row of spec chips and the
 * details button, which is what the design draws. Every chip prints a field the
 * record holds: a field the record does not hold is left out of the row rather
 * than drawn as a tile saying it is missing, so a card with one figure shows one
 * chip. There is no price anywhere (order 060 WP56) and no save control: the
 * design's heart would be a new action, and this page adds none.
 *
 * The record's own enum values are printed through the site's approved labels
 * (`spec-labels.ts`), never as the stored string: an Arabic card says «بنزين» and
 * «دفع خلفي», not "petrol" and "RWD". A Latin token that has no approved label
 * still prints, isolated left-to-right, so an Arabic line keeps its direction.
 */

/** A chip is a figure with its unit, and never a sentence: the car page's spec
 *  table is where a full engine description belongs. */
const CHIP_MAX = 16;

function short(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > CHIP_MAX) return null;
  return trimmed;
}

export async function FeaturedGrid({
  locale,
  items,
  labels,
}: {
  locale: string;
  items: FeaturedItem[];
  /** Whether the record allows the catalogue's pictures (order 027). The page
   *  decides it and hands the card the answer; a null photo is the neutral panel. */
  displayed?: boolean;
  labels: {
    title: string;
    viewAll: string;
    details: string;
    noImage: string;
  };
}) {
  const ui = await getTranslations('ui');

  return (
    <section className={s.featured} id="featured" aria-labelledby="v4-featured-title">
      <div className="wrap">
        <div className={s.featuredHead}>
          <h2 id="v4-featured-title" className={s.secTitle}>
            {labels.title}
          </h2>
          <Link className={s.viewAll} prefetch={false} href={`/${locale}/cars`}>
            {labels.viewAll}
          </Link>
        </div>
        <ul className={s.cards}>
          {items.map((item) => {
            /* The chips, in the design's order, and only the ones the record can
               answer. The second slot prefers the drive the record states, then the
               engine, then the fuel, so the row is never padded with a blank. */
            /* The chips the design draws, in its order: the fuel, the engine's
               capacity, the power. Only fields the record answers are drawn: a
               value the record does not hold is left out of the row rather than
               drawn as a tile saying so. The 0-100 time and the drivetrain are not
               in the design, so they are not drawn at all. */
            const chips: ReactNode[] = [];
            const fuel = resolveSpecLabel(specLabel('fuel', item.fuel, 'ar'), ui);
            if (fuel) {
              chips.push(
                <span className={s.chipText}>
                  {fuel.ltr ? <bdi dir="ltr">{fuel.text}</bdi> : fuel.text}
                </span>,
              );
            }
            const engine = short(item.engine);
            if (engine) {
              chips.push(
                <span className={s.chipText}>
                  {/[A-Za-z]/.test(engine) ? <bdi dir="ltr">{engine}</bdi> : engine}
                </span>,
              );
            }
            if (item.powerHp !== null) {
              chips.push(
                <span className={s.chipText}>
                  {item.powerHp} {ui('unitHp')}
                </span>,
              );
            }
            const href = `/${locale}/cars/${item.id}`;
            return (
              <li key={item.id} className={s.card}>
                <Link
                  className={s.cardMedia}
                  prefetch={false}
                  href={href}
                  tabIndex={-1}
                  aria-hidden="true"
                >
                  {item.photo ? (
                    <img
                      className={s.cardPhoto}
                      src={item.photo.src}
                      srcSet={item.photo.srcSet}
                      sizes="(min-width: 1100px) 280px, (min-width: 700px) 45vw, 90vw"
                      width={item.photo.width}
                      height={item.photo.height}
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <span className={s.cardNoPhoto}>{labels.noImage}</span>
                  )}
                </Link>
                <div className={s.cardBody}>
                  <h3 className={s.cardName}>{item.name}</h3>
                  {chips.length > 0 ? (
                    <ul className={s.specs}>
                      {chips.map((chip, i) => (
                        <li key={i} className={s.spec}>
                          {chip}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <Link className={s.cardCta} prefetch={false} href={href}>
                    {labels.details}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
