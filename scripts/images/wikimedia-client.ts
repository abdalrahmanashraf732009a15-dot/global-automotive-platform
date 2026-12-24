/**
 * Wikimedia Commons search, filtered to the licences Order 016 allows.
 *
 * The filter runs on the metadata the search already returned, before any file is downloaded:
 * a CC-BY-SA, non-commercial, no-derivative, unknown or copyrighted result never reaches the
 * downloader. Every accepted result carries the licence as Commons states it, the author credit,
 * the file description page and the pixel dimensions, so a row can be checked by a person.
 */

import {
  canonicalizeImageLicense,
  requireAttribution,
  validateImageLicense,
  type ImageLicense,
} from './license-validator.js';

const API_URL = 'https://commons.wikimedia.org/w/api.php';
const FILE_NAMESPACE = 6;
const DEFAULT_USER_AGENT = 'global-automotive-platform/0.2 (image sourcing; contact: repo owner)';

/** Commons hosts audio, video and PDF in the file namespace too; only raster photos are usable. */
const SUPPORTED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface WikiImage {
  pageId: number | null;
  title: string;
  url: string;
  thumbnail: string;
  width: number;
  height: number;
  mime: string;
  /** Canonical key the gate decided on. */
  license: ImageLicense;
  /** Exactly what Commons reported, kept so a person can re-check the licence. */
  licenseRaw: string;
  licenseUrl: string | null;
  attribution: string;
  attributionRequired: boolean;
  sourceUrl: string;
}

export interface WikiRejection {
  title: string;
  licenseRaw: string;
  reason: string;
}

export interface WikiSearchResult {
  accepted: WikiImage[];
  rejected: WikiRejection[];
}

export interface WikiSearchOptions {
  limit?: number;
  minWidth?: number;
  minHeight?: number;
  timeoutMs?: number;
  userAgent?: string;
}

interface ExtMetadataField {
  value?: string;
}

interface ImageInfo {
  url?: string;
  thumburl?: string;
  descriptionurl?: string;
  width?: number;
  height?: number;
  mime?: string;
  extmetadata?: Record<string, ExtMetadataField>;
}

interface QueryPage {
  pageid?: number;
  title?: string;
  imageinfo?: ImageInfo[];
}

interface QueryResponse {
  query?: { pages?: Record<string, QueryPage> };
}

export class WikimediaImageClient {
  private readonly timeoutMs: number;
  private readonly userAgent: string;

  constructor(options: WikiSearchOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
  }

  async search(query: string, options: WikiSearchOptions = {}): Promise<WikiSearchResult> {
    const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
    const minWidth = options.minWidth ?? 1_200;
    const minHeight = options.minHeight ?? 800;

    const payload = await this.call({
      action: 'query',
      format: 'json',
      generator: 'search',
      gsrsearch: query,
      gsrlimit: String(limit),
      gsrnamespace: String(FILE_NAMESPACE),
      prop: 'imageinfo',
      iiprop: 'url|size|mime|extmetadata',
      iiurlwidth: '1280',
    });

    const pages = Object.values(payload.query?.pages ?? {});
    const accepted: WikiImage[] = [];
    const rejected: WikiRejection[] = [];

    for (const page of pages) {
      const title = page.title ?? '';
      const info = page.imageinfo?.[0];
      if (!info) {
        rejected.push({ title, licenseRaw: 'unknown', reason: 'the search returned no imageinfo' });
        continue;
      }

      const meta = info.extmetadata ?? {};
      const licenseRaw = stripHtml(meta.LicenseShortName?.value ?? 'unknown');
      const verdict = validateImageLicense(licenseRaw);
      if (!verdict.ok) {
        rejected.push({
          title,
          licenseRaw,
          reason: verdict.reason ?? 'rejected by the licence gate',
        });
        continue;
      }

      const mime = info.mime ?? 'unknown';
      if (!SUPPORTED_MIME.has(mime)) {
        rejected.push({ title, licenseRaw, reason: `mime ${mime} is not a raster photo` });
        continue;
      }

      const width = info.width ?? 0;
      const height = info.height ?? 0;
      if (width < minWidth || height < minHeight) {
        rejected.push({
          title,
          licenseRaw,
          reason: `${width}x${height} is below the ${minWidth}x${minHeight} minimum`,
        });
        continue;
      }

      const attribution = stripHtml(meta.Artist?.value ?? meta.Credit?.value ?? '');
      accepted.push({
        pageId: page.pageid ?? null,
        title,
        url: info.url ?? '',
        thumbnail: info.thumburl ?? info.url ?? '',
        width,
        height,
        mime,
        license: canonicalizeImageLicense(licenseRaw),
        licenseRaw,
        licenseUrl: meta.LicenseUrl?.value ?? null,
        attribution,
        attributionRequired: requireAttribution(licenseRaw),
        sourceUrl: info.descriptionurl ?? '',
      });
    }

    return { accepted, rejected };
  }

  private async call(params: Record<string, string>): Promise<QueryResponse> {
    const url = `${API_URL}?${new URLSearchParams({ ...params, origin: '*' })}`;
    const response = await fetch(url, {
      headers: { 'user-agent': this.userAgent, accept: 'application/json' },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`Commons returned HTTP ${response.status} for ${params.action ?? 'query'}`);
    }
    return (await response.json()) as QueryResponse;
  }
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
