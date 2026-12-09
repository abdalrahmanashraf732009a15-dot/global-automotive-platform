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
 * The slot never shows an empty rectangle: the image loads eagerly (five renders
 * of ~115 KB are cheaper than a card that looks broken while it waits), and if
 * the file 404s or decodes badly the same branded panel takes its place instead
 * of a blank navy block.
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
  eager = true,
}: {
  photo?: VehiclePhotoInfo | null;
  alt: string;
  make: string;
  model: string;
  missingLabel: string;
  className?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (photo && !failed) {
    return (
      <img
        className={`vphoto-img ${className}`.trim()}
        src={photo.src}
        alt={photo.alt || alt}
        width={photo.width}
        height={photo.height}
        style={photo.objectPosition ? { objectPosition: photo.objectPosition } : undefined}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onError={() => setFailed(true)}
      />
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
