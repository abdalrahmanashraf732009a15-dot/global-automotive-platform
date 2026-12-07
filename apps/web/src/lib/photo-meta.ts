/* Generated from the files in public/images/catalog: the real pixel size of every
   catalogue photograph and its WebP twin. The card reads them to reserve the image
   box before the file arrives (no layout shift) and to offer the smaller WebP first.
   Read off the files with ffprobe when they were added; regenerate the same way if a
   picture is replaced. */
export type PhotoMeta = { w: number; h: number; webp: string };

export const PHOTO_META: Record<string, PhotoMeta> = {
  '/images/catalog/civic.jpg': {
    w: 477,
    h: 204,
    webp: '/images/catalog/civic.webp',
  },
  '/images/catalog/crv-2x.jpg': {
    w: 720,
    h: 327,
    webp: '/images/catalog/crv-2x.webp',
  },
  '/images/catalog/crv-card.jpg': {
    w: 360,
    h: 164,
    webp: '/images/catalog/crv-card.webp',
  },
  '/images/catalog/gr86-2x.jpg': {
    w: 720,
    h: 327,
    webp: '/images/catalog/gr86-2x.webp',
  },
  '/images/catalog/gr86-card.jpg': {
    w: 360,
    h: 164,
    webp: '/images/catalog/gr86-card.webp',
  },
  '/images/catalog/mustang.jpg': {
    w: 487,
    h: 204,
    webp: '/images/catalog/mustang.webp',
  },
  '/images/catalog/mx5.jpg': {
    w: 476,
    h: 204,
    webp: '/images/catalog/mx5.webp',
  },
};
