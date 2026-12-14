/**
 * Pexels search. Every photo Pexels serves is under the Pexels License, which allows commercial
 * use and modification and asks for no credit (credit is still recorded and shown).
 *
 * The key comes from `PEXELS_API_KEY`. Without it the client refuses loudly instead of returning
 * an empty list that would read like "Pexels has nothing".
 */

import { validateImageLicense } from './license-validator.js';

const PEXELS_API = 'https://api.pexels.com/v1';

export interface PexelsImage {
  id: number;
  url: string;
  thumbnail: string;
  width: number;
  height: number;
  photographer: string;
  photographerUrl: string;
  sourceUrl: string;
  license: 'pexels license';
  licenseLabel: 'Pexels License';
  attributionRequired: false;
}

export interface PexelsSearchOptions {
  perPage?: number;
  page?: number;
  orientation?: 'landscape' | 'portrait' | 'square';
  timeoutMs?: number;
}

interface PexelsPhoto {
  id: number;
  width: number;
  height: number;
  url: string;
  photographer: string;
  photographer_url?: string;
  src: { original: string; medium?: string; large?: string };
}

interface PexelsSearchResponse {
  photos?: PexelsPhoto[];
  total_results?: number;
  error?: string;
}

export function pexelsApiKey(env: NodeJS.ProcessEnv = process.env): string {
  const key = env.PEXELS_API_KEY?.trim();
  if (!key) {
    throw new Error('PEXELS_API_KEY is not set: Pexels results cannot be fetched without it');
  }
  return key;
}

export async function searchPexels(
  query: string,
  options: PexelsSearchOptions = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<PexelsImage[]> {
  const perPage = Math.min(Math.max(options.perPage ?? 20, 1), 80);
  const params = new URLSearchParams({
    query,
    per_page: String(perPage),
    page: String(options.page ?? 1),
  });
  if (options.orientation) {
    params.set('orientation', options.orientation);
  }

  const response = await fetch(`${PEXELS_API}/search?${params}`, {
    headers: { authorization: pexelsApiKey(env), accept: 'application/json' },
    signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
  });
  if (!response.ok) {
    throw new Error(`Pexels returned HTTP ${response.status} for "${query}"`);
  }

  const payload = (await response.json()) as PexelsSearchResponse;
  const photos = payload.photos ?? [];

  return photos.map((photo) => {
    const image: PexelsImage = {
      id: photo.id,
      url: photo.src.original,
      thumbnail: photo.src.medium ?? photo.src.large ?? photo.src.original,
      width: photo.width,
      height: photo.height,
      photographer: photo.photographer,
      photographerUrl: photo.photographer_url ?? '',
      sourceUrl: photo.url,
      license: 'pexels license',
      licenseLabel: 'Pexels License',
      attributionRequired: false,
    };
    const verdict = validateImageLicense(image.license);
    if (!verdict.ok) {
      throw new Error(`Pexels result ${photo.id} failed the licence gate: ${verdict.reason ?? ''}`);
    }
    return image;
  });
}
