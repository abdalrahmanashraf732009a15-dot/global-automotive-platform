/**
 * Unsplash search. Every photo Unsplash serves is under the Unsplash License, which allows
 * commercial use and modification and asks for no credit (credit is still recorded and shown).
 *
 * The key comes from `UNSPLASH_ACCESS_KEY`. Without it the client refuses loudly.
 *
 * Unsplash's API terms also ask a client to hit `links.download_location` when a photo is actually
 * used; `downloadLocation` on each result is that URL, kept so the caller can honour it.
 */

import { validateImageLicense } from './license-validator.js';

const UNSPLASH_API = 'https://api.unsplash.com';

export interface UnsplashImage {
  id: string;
  url: string;
  thumbnail: string;
  width: number;
  height: number;
  photographer: string;
  photographerUrl: string;
  sourceUrl: string;
  downloadLocation: string;
  license: 'unsplash license';
  licenseLabel: 'Unsplash License';
  attributionRequired: false;
}

export interface UnsplashSearchOptions {
  perPage?: number;
  page?: number;
  orientation?: 'landscape' | 'portrait' | 'squarish';
  timeoutMs?: number;
}

interface UnsplashPhoto {
  id: string;
  width: number;
  height: number;
  urls: { raw: string; full?: string; regular?: string; small?: string };
  links: { html: string; download_location?: string };
  user: { name: string; links?: { html?: string } };
}

interface UnsplashSearchResponse {
  results?: UnsplashPhoto[];
  total?: number;
  errors?: string[];
}

export function unsplashAccessKey(env: NodeJS.ProcessEnv = process.env): string {
  const key = env.UNSPLASH_ACCESS_KEY?.trim();
  if (!key) {
    throw new Error(
      'UNSPLASH_ACCESS_KEY is not set: Unsplash results cannot be fetched without it',
    );
  }
  return key;
}

export async function searchUnsplash(
  query: string,
  options: UnsplashSearchOptions = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<UnsplashImage[]> {
  const perPage = Math.min(Math.max(options.perPage ?? 20, 1), 30);
  const params = new URLSearchParams({
    query,
    per_page: String(perPage),
    page: String(options.page ?? 1),
  });
  if (options.orientation) {
    params.set('orientation', options.orientation);
  }

  const response = await fetch(`${UNSPLASH_API}/search/photos?${params}`, {
    headers: {
      authorization: `Client-ID ${unsplashAccessKey(env)}`,
      'accept-version': 'v1',
      accept: 'application/json',
    },
    signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
  });
  if (!response.ok) {
    throw new Error(`Unsplash returned HTTP ${response.status} for "${query}"`);
  }

  const payload = (await response.json()) as UnsplashSearchResponse;
  const results = payload.results ?? [];

  return results.map((photo) => {
    const image: UnsplashImage = {
      id: photo.id,
      url: photo.urls.raw,
      thumbnail: photo.urls.regular ?? photo.urls.small ?? photo.urls.raw,
      width: photo.width,
      height: photo.height,
      photographer: photo.user.name,
      photographerUrl: photo.user.links?.html ?? '',
      sourceUrl: photo.links.html,
      downloadLocation: photo.links.download_location ?? '',
      license: 'unsplash license',
      licenseLabel: 'Unsplash License',
      attributionRequired: false,
    };
    const verdict = validateImageLicense(image.license);
    if (!verdict.ok) {
      throw new Error(
        `Unsplash result ${photo.id} failed the licence gate: ${verdict.reason ?? ''}`,
      );
    }
    return image;
  });
}
