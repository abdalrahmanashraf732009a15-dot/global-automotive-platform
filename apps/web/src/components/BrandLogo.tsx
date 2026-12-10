'use client';

import { BRAND_MARKS } from './brand-marks';

/**
 * One marque's mark for the brand band.
 *
 * The band in the frame draws eight marks in one ink at one size. The catalogue
 * holds real marques, so the mark is the marque's own vector art, monochrome and
 * inheriting the row's colour; a marque with no clean vector on Commons falls back
 * to its name set as a wordmark, never to an invented glyph.
 */
export function BrandLogo({ make }: { make: string }) {
  const art = BRAND_MARKS[make];
  if (!art || art.kind === 'text') {
    return (
      <span className="brand-mark is-text" aria-hidden="true">
        {make}
      </span>
    );
  }
  /* A mark that carries its own optical height gets it on the element; the
     stylesheet's 100% width then lets the art take the width its own proportions
     give it, so the ink height is the number set in brand-marks.ts. */
  const size = art.height ? ` style="height:${art.height}px"` : '';
  return (
    <span
      className={`brand-mark is-${art.kind}`}
      aria-hidden="true"
      dangerouslySetInnerHTML={{
        __html: `<svg viewBox="${art.viewBox}" preserveAspectRatio="xMidYMid meet" focusable="false"${size}>${art.body}</svg>`,
      }}
    />
  );
}
