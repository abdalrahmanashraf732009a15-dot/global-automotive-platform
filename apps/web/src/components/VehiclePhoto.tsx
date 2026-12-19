'use client';

import { useState } from 'react';
import type { VehiclePhotoInfo } from '@/lib/vehicle-photos';
import { BrandMark } from './BrandMark';

/**
 * The picture slot on a catalogue card or a car page.
 *
 * A car with an approved photograph of its own shows it. A car without one gets
 * this panel, which is a deliberate, branded state rather than an empty box: the
 * mark, the model's own name, and one line saying the photograph is still
 * missing. The design cars in the reference PDF are never used here, because
 * they are not the cars in the catalogue (owner decision, 2026-12-09 8:50 PM).
 *
 * The slot loads lazily unless the picture is the first thing a visitor sees.
 * Four catalogue renders sat in the home page's first paint, below the fold:
 * 1034 kB of a 1470 kB page, fetched and decoded while the hero - the element
 * Lighthouse measures - was waiting to be painted. A picture that is above the
 * fold passes `priority`, which keeps the eager fetch and adds the high priority
 * hint.
 *
 * The pictures are served at the width the slot draws, in three formats. The
 * source file is 1400x788 and about 119 kB, which is four to nine times the
 * pixels a card or a car page actually paints, and on the car page that
 * photograph is the element Lighthouse measures as LCP. Each picture therefore
 * carries a `srcset` built from the variants in `w/` beside it (480 and 960 wide
 * in JPEG, WebP and AVIF, plus 1400-wide WebP and AVIF) and the browser picks by
 * `sizes`. The JPEG source stays the fallback, so a browser without AVIF or WebP
 * still gets the picture it got before. The owner took the format decision on
 * 2026-12-19 (modern formats with a JPEG fallback); it replaces the earlier note
 * in this file that said no picture is converted. Nothing is re-cropped: every
 * variant is the same photograph at another width.
 *
 * If the file 404s or decodes badly the same branded panel takes its place
 * instead of a blank navy block.
 *
 * The photograph is an illustrative render, so its alt text says so and the
 * pages that show it carry a visible line saying the same.
 */
export function VehiclePhoto({
  photo,
  alt,
  make,
  model,
  missingLabel,
  className = '',
  priority = false,
  sizes = '(max-width: 720px) 92vw, 640px',
}: {
  photo?: VehiclePhotoInfo | null;
  alt: string;
  make: string;
  model: string;
  missingLabel: string;
  className?: string;
  /** Set on the picture a visitor sees first: eager, with a high priority hint. */
  priority?: boolean;
  /** The width the slot draws at, so the browser picks the right variant. */
  sizes?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (photo && !failed) {
    const variants = photo.variants;
    return (
      /* display:contents keeps the wrapper out of the layout: the image keeps the
         box the stylesheet gives it, so a slot that positions or sizes the img
         directly still works. */
      <picture style={{ display: 'contents' }}>
        {variants ? <source type="image/avif" srcSet={variants.avif} sizes={sizes} /> : null}
        {variants ? <source type="image/webp" srcSet={variants.webp} sizes={sizes} /> : null}
        <img
          className={`vphoto-img ${className}`.trim()}
          src={photo.src}
          srcSet={variants?.jpg}
          sizes={variants ? sizes : undefined}
          alt={photo.alt || alt}
          width={photo.width}
          height={photo.height}
          style={photo.objectPosition ? { objectPosition: photo.objectPosition } : undefined}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          onError={() => setFailed(true)}
        />
      </picture>
    );
  }
  return (
    <span className={`vphoto-missing ${className}`.trim()}>
      <span className="vphoto-mark" aria-hidden="true">
        <BrandMark />
      </span>
      <span className="vphoto-name">
        <b>{make}</b>
        <i>{model}</i>
      </span>
      <span className="vphoto-note">{missingLabel}</span>
    </span>
  );
}
