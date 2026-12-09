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
}: {
  photo?: VehiclePhotoInfo | null;
  alt: string;
  make: string;
  model: string;
  missingLabel: string;
  className?: string;
}) {
  if (photo) {
    return (
      <img
        className={`vphoto-img ${className}`.trim()}
        src={photo.src}
        alt={photo.alt || alt}
        width={photo.width}
        height={photo.height}
        style={photo.objectPosition ? { objectPosition: photo.objectPosition } : undefined}
        loading="lazy"
        decoding="async"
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
