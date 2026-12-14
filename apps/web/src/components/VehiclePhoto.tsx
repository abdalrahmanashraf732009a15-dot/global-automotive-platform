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
 * The pictures are not resized or re-encoded on the way out. next/image would do
 * that, but its optimiser re-encodes to WebP/AVIF by default, and the owner's
 * rule is that no picture is converted to those formats; forcing the source
 * format instead (`images.formats: []`) makes Next serve JPEG bytes under an
 * `image/apng` content type, which is worse than the bytes it saves. So the
 * source file is what a card downloads, and making it smaller needs either that
 * format decision or resized JPEG derivatives added to the repository - both
 * owner decisions, neither taken here.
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
  sizes = '(min-width: 1000px) 320px, 45vw',
}: {
  photo?: VehiclePhotoInfo | null;
  alt: string;
  make: string;
  model: string;
  missingLabel: string;
  className?: string;
  /** Set on the picture a visitor sees first: eager, with a high priority hint. */
  priority?: boolean;
  /** How wide this picture is drawn, so the browser picks 840 or 1680 honestly. */
  sizes?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (photo && !failed) {
    return (
      /* The 1680 px step is offered only where the picture is actually drawn wide.
         A phone at 2.6x density would otherwise choose it for a 420 px slot and pay
         for it in LCP - measured: the car gallery went from 2.86 s to 3.53 s when
         both steps were offered unconditionally - while a wide screen keeps the
         detail it has the pixels for. */
      <picture className="vphoto-picture">
        <source media="(min-width: 1000px)" srcSet={photo.srcSet} sizes={sizes} />
        <img
          className={`vphoto-img ${className}`.trim()}
          src={photo.src}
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
