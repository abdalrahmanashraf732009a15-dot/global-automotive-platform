/**
 * Wikimedia Commons, read through the MediaWiki action API. Metadata only.
 *
 * The pipeline never copies an image anywhere. An image needs an `asset_licenses` row that a
 * person verified, and an unverified image is exactly the kind of row this project refuses. What
 * this client does is answer "is there a freely licensed document or photo for this subject, and
 * under which licence", so a human reviewer has something real to look at.
 */

const API_URL = 'https://commons.wikimedia.org/w/api.php';
const FILE_NAMESPACE = 6;

export interface CommonsFile {
  title: string;
  mime: string;
  descriptionUrl: string;
  licenseShortName: string;
  licenseUrl: string | null;
  artist: string | null;
  /** True only when the licence is on the allow-list below. Nothing else may be reused. */
  reusable: boolean;
}

export interface WikimediaClientOptions {
  timeoutMs?: number;
  userAgent?: string;
}

/**
 * CC0, public domain and CC BY. ShareAlike, non-commercial and no-derivative licences are refused.
 *
 * Order 018 (2026-12-14) refuses CC-BY-SA everywhere: a file that is reused becomes a derivative
 * (cropped, resized, re-encoded), and ShareAlike would force the same licence onto the derivative
 * and so onto the whole platform. This client only reads metadata and copies nothing, but the word
 * `reusable` is what a later step would act on, so it answers no for CC-BY-SA as well.
 */
export function isReusableLicense(shortName: string): boolean {
  const name = shortName.toLowerCase();
  if (name.includes('nc') || name.includes('nd') || name.includes('sa')) {
    return false;
  }
  return (
    name.startsWith('cc0') ||
    name.startsWith('cc-zero') ||
    name.includes('public domain') ||
    name.includes('pd-') ||
    /^cc by[ -]?\d/.test(name) ||
    name === 'cc by'
  );
}

interface ExtMetadataField {
  value?: string;
}

export class WikimediaClient {
  private readonly timeoutMs: number;
  private readonly userAgent: string;

  constructor(options: WikimediaClientOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.userAgent =
      options.userAgent ?? 'global-automotive-platform/0.2 (data ingestion; contact: repo owner)';
  }

  async searchFiles(query: string, limit = 5): Promise<string[]> {
    const payload = await this.call({
      action: 'query',
      list: 'search',
      srsearch: query,
      srnamespace: String(FILE_NAMESPACE),
      srlimit: String(Math.min(limit, 20)),
    });
    const search = payload.query?.search;
    if (!Array.isArray(search)) {
      return [];
    }
    return search.map((hit) => String((hit as { title?: unknown }).title ?? '')).filter(Boolean);
  }

  async fileInfo(title: string): Promise<CommonsFile | null> {
    const payload = await this.call({
      action: 'query',
      titles: title,
      prop: 'imageinfo',
      iiprop: 'url|mime|extmetadata',
    });
    const pages = payload.query?.pages;
    if (!pages || typeof pages !== 'object') {
      return null;
    }
    const first = Object.values(pages as Record<string, unknown>)[0] as
      | {
          imageinfo?: {
            mime?: string;
            descriptionurl?: string;
            extmetadata?: Record<string, ExtMetadataField>;
          }[];
        }
      | undefined;
    const info = first?.imageinfo?.[0];
    if (!info) {
      return null;
    }
    const meta = info.extmetadata ?? {};
    const licenseShortName = stripHtml(meta.LicenseShortName?.value ?? 'unknown');
    return {
      title,
      mime: info.mime ?? 'unknown',
      descriptionUrl: info.descriptionurl ?? '',
      licenseShortName,
      licenseUrl: meta.LicenseUrl?.value ?? null,
      artist: meta.Artist?.value ? stripHtml(meta.Artist.value) : null,
      reusable: isReusableLicense(licenseShortName),
    };
  }

  private async call(params: Record<string, string>): Promise<{
    query?: { search?: unknown[]; pages?: Record<string, unknown> };
  }> {
    const url = `${API_URL}?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`;
    const response = await fetch(url, {
      headers: { 'user-agent': this.userAgent, accept: 'application/json' },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`Commons returned HTTP ${response.status} for ${params.action ?? 'query'}`);
    }
    return (await response.json()) as {
      query?: { search?: unknown[]; pages?: Record<string, unknown> };
    };
  }
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
