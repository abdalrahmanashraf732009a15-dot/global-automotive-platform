'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Chev } from './Icons';

/**
 * The main-sections row from the owner's home reference: six picture cards in
 * one line with a round arrow on each side.
 *
 * The arrows are real controls, not decoration. The row scrolls by two cards per
 * press, and an arrow is disabled at the edge it cannot move past, so the
 * carousel never offers a click that does nothing. When every card fits (1440
 * and up) both arrows sit disabled, which is the honest state for a row with
 * nothing to scroll.
 *
 * RTL is handled by measurement, not by a mirrored guess: Chrome, Firefox and
 * Safari all report negative scrollLeft in a right-to-left scroller, so the
 * position is normalised before it is compared with the two edges.
 */

type Item = { label: string; image: string };

type Props = {
  items: Item[];
  locale: string;
  label: string;
  prevLabel: string;
  nextLabel: string;
};

function Chevron({ dir }: { dir: 'start' | 'end' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {dir === 'start' ? <path d="M14.5 5.5L8 12l6.5 6.5" /> : <path d="M9.5 5.5L16 12l-6.5 6.5" />}
    </svg>
  );
}

export function SectionsRow({ items, locale, label, prevLabel, nextLabel }: Props) {
  const rowRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const rtl = locale === 'ar';

  const measure = useCallback(() => {
    const el = rowRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pos = el.scrollLeft < 0 ? -el.scrollLeft : el.scrollLeft;
    setEdges({ start: pos > 2, end: pos < max - 2 });
  }, []);

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      el.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  const step = (dir: 1 | -1) => {
    const el = rowRef.current;
    if (!el) return;
    const card = el.querySelector('li');
    const amount = (card ? card.getBoundingClientRect().width : 200) + 14;
    el.scrollBy({ left: (rtl ? -dir : dir) * amount * 2, behavior: 'smooth' });
  };

  return (
    <div className="sections-row">
      <button
        type="button"
        className="row-arrow row-arrow-start"
        onClick={() => step(-1)}
        disabled={!edges.start}
        aria-label={prevLabel}
      >
        <Chevron dir={rtl ? 'end' : 'start'} />
      </button>
      <ul className="cards5" ref={rowRef} aria-label={label}>
        {items.map((s) => (
          <li className="sec-card" key={s.label}>
            <Link className="sec-card-link" href={`/${locale}/cars`}>
              <img src={s.image} alt="" width={506} height={196} loading="lazy" decoding="async" />
              <span className="sec-label">{s.label}</span>
              <span className="sec-go" aria-hidden="true">
                <Chev className="chev" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="row-arrow row-arrow-end"
        onClick={() => step(1)}
        disabled={!edges.end}
        aria-label={nextLabel}
      >
        <Chevron dir={rtl ? 'start' : 'end'} />
      </button>
    </div>
  );
}
