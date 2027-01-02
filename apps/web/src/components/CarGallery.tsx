'use client';

import { useState } from 'react';
import { VehiclePhoto } from '@/components/VehiclePhoto';
import { ASSET_CARS } from '@/lib/image-display';
import type { CarPhotoInfo } from '@/lib/car-photos';
import type { VehiclePhotoInfo } from '@/lib/vehicle-photos';

export type GalleryPhoto = {
  photo: CarPhotoInfo | VehiclePhotoInfo;
  alt: string;
};

/**
 * The car page gallery: one 16:9 stage and, only when the record really
 * carries more than one approved picture (media[] resolved on the server),
 * a row of clickable thumbnails under it. With a single picture — or none —
 * it draws that one honest state and invents no extra angles.
 */
export function CarGallery({
  photos,
  displayed,
  make,
  model,
  missingLabel,
  fallbackAlt,
  galleryLabel,
  photoLabelTemplate,
  countLabel,
  illustrativeNote,
}: {
  photos: GalleryPhoto[];
  displayed: boolean;
  make: string;
  model: string;
  missingLabel: string;
  fallbackAlt: string;
  galleryLabel: string;
  /** Template with {count}: the thumbnail's accessible name. */
  photoLabelTemplate: string;
  countLabel: string;
  illustrativeNote: string | null;
}) {
  const [current, setCurrent] = useState(0);
  const active = photos[Math.min(current, Math.max(0, photos.length - 1))] ?? null;
  return (
    <figure className="car-gallery" aria-label={galleryLabel}>
      <div className="car-gallery-main">
        <VehiclePhoto
          assetId={ASSET_CARS}
          displayed={displayed}
          photo={active?.photo ?? null}
          alt={active?.alt || fallbackAlt}
          make={make}
          model={model}
          missingLabel={missingLabel}
          priority
          sizes="(min-width: 1200px) 760px, 100vw"
        />
        {photos.length > 1 ? (
          <span className="car-gallery-count" dir="auto">
            {countLabel}
          </span>
        ) : null}
      </div>
      {photos.length > 1 ? (
        <div className="car-gallery-thumbs">
          {photos.map((entry, index) => (
            <button
              key={entry.photo.src}
              type="button"
              className="car-gallery-thumb"
              data-current={index === current ? 'true' : undefined}
              aria-pressed={index === current}
              aria-label={photoLabelTemplate.replace('{count}', String(index + 1))}
              onClick={() => setCurrent(index)}
            >
              <VehiclePhoto
                assetId={ASSET_CARS}
                displayed={displayed}
                photo={entry.photo}
                alt=""
                make={make}
                model={model}
                missingLabel={missingLabel}
                sizes="96px"
              />
            </button>
          ))}
        </div>
      ) : null}
      {illustrativeNote ? (
        <figcaption className="car-gallery-note">{illustrativeNote}</figcaption>
      ) : null}
    </figure>
  );
}
