import Link from 'next/link';
import type { FeaturedItem } from '@/components/FeaturedVehicles';
import s from './home-v4.module.css';

/**
 * The four cards under the brand row.
 *
 * A card carries the picture, the car's own name, one row of three spec chips and
 * the details button, which is what the design draws. Every chip prints a field
 * the record holds; a field the record does not hold prints a dash in the same
 * chip, so the row never reflows and nothing is invented to fill it. There is no
 * price anywhere (order 060 WP56) and no save control: the design's heart would
 * be a new action, and this page adds none.
 */
const CHIP_MAX = 16;

function fits(value: string | null | undefined, shown: string[]): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || shown.includes(trimmed) || trimmed.length > CHIP_MAX) return null;
  return trimmed;
}

export function FeaturedGrid({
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
    unitHp: string;
    unitSeconds: string;
    zeroToHundred: string;
    dash: string;
  };
}) {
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
            const shown: string[] = [];
            const power = item.powerHp !== null ? `${item.powerHp} ${labels.unitHp}` : null;
            if (power) shown.push(power);
            const second =
              item.zeroToHundred !== null
                ? `${item.zeroToHundred} ${labels.unitSeconds} ${labels.zeroToHundred}`
                : (fits(item.drive, shown) ?? fits(item.engine, shown) ?? fits(item.fuel, shown));
            if (second) shown.push(second);
            const third =
              [item.engine, item.fuel, item.drive]
                .map((v) => fits(v, shown))
                .filter((v): v is string => Boolean(v))
                .sort((a, b) => a.length - b.length)[0] ?? null;
            if (third) shown.push(third);
            const chips = [power, second, third];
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
                  <ul className={s.specs}>
                    {chips.map((chip, i) => (
                      <li key={i} className={s.spec}>
                        {chip ?? labels.dash}
                      </li>
                    ))}
                  </ul>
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
