'use client';

import { useState } from 'react';
/** The fields the slot needs. Both photo kinds satisfy it — the catalogue
 *  pictures (`CarPhotoInfo`) and the licensed photographs (`VehiclePhotoInfo`) —
 *  and only the latter carries a credit. */
export type PhotoSlot = {
  assetId: string;
  src: string;
  srcSet: string;
  alt: string;
  width: number;
  height: number;
  objectPosition?: string;
  credit?: string | null;
  creditUrl?: string | null;
};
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
 * Every picture is a real photograph with its licence on record (order 058
 * WP59). A CC-BY photograph obliges the page to credit its author, so the credit
 * the record carries is drawn under the picture with a link to the source page;
 * a CC0 or Pexels picture carries no such obligation and no credit line.
 */
export function VehiclePhoto({
  photo,
  displayed = false,
  alt,
  make,
  model,
  missingLabel,
  className = '',
  priority = false,
  sizes = '(min-width: 1000px) 320px, 45vw',
  creditLink = false,
}: {
  photo?: PhotoSlot | null;
  /** Whether the picture's record allows it on the page: the caller reads the
   *  database's display state and passes the answer (order 027). Default false,
   *  so a slot rendered without a decision shows nothing. */
  displayed?: boolean;
  /** The asset record the picture belongs to. Documentation for the caller: the
   *  decision itself arrives as `displayed`, so this slot cannot make one. */
  assetId?: string;
  alt: string;
  make: string;
  model: string;
  missingLabel: string;
  className?: string;
  /** Set on the picture a visitor sees first: eager, with a high priority hint. */
  priority?: boolean;
  /** How wide this picture is drawn, so the browser picks 840 or 1680 honestly. */
  sizes?: string;
  /** Set where the slot is not inside a link, so a CC-BY credit can link to the
   *  source page. Default false: a card's slot sits in the card's own link. */
  creditLink?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  /* The decision is the caller's: it read the display state and withheld the
     picture when the record does not allow it. The default is false, so a slot
     that is handed a picture without a decision shows nothing. */
  const shown = displayed ? photo : null;

  if (shown && !failed) {
    return (
      <>
        {/* The 1680 px step is offered only where the picture is actually drawn
            wide. A phone at 2.6x density would otherwise choose it for a 420 px
            slot and pay for it in LCP - measured: the car gallery went from
            2.86 s to 3.53 s when both steps were offered unconditionally - while
            a wide screen keeps the detail it has the pixels for. */}
        <picture className="vphoto-picture">
          <source media="(min-width: 1000px)" srcSet={shown.srcSet} sizes={sizes} />
          <img
            className={`vphoto-img ${className}`.trim()}
            src={shown.src}
            alt={shown.alt || alt}
            width={shown.width}
            height={shown.height}
            style={shown.objectPosition ? { objectPosition: shown.objectPosition } : undefined}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
            onError={() => setFailed(true)}
          />
        </picture>
        {/* A CC-BY picture obliges the page to credit its author. Inside a card
            the slot sits in a link already, and a link inside a link is not
            markup a browser accepts, so the credit is text there and a link only
            where the caller says the slot is not wrapped (`creditLink`). */}
        {shown.credit ? (
          <span className="vphoto-credit">
            {creditLink && shown.creditUrl ? (
              <a href={shown.creditUrl} rel="noopener noreferrer nofollow" target="_blank">
                {shown.credit}
              </a>
            ) : (
              shown.credit
            )}
          </span>
        ) : null}
      </>
    );
  }
  return (
    <span className={`vphoto-missing ${className}`.trim()}>
      <span className="vphoto-mark" aria-hidden="true">
        <BrandMark />
      </span>
      {/* The make and the model are two runs of one line, so the space between
          them is in the markup: without it the placeholder read "MAZDAMX-5
          Miata" on every card, in both languages, wherever a car has no
          approved picture yet. */}
      <span className="vphoto-name">
        <b>{make}</b> <i>{model}</i>
      </span>
      <span className="vphoto-note">{missingLabel}</span>
    </span>
  );
}
