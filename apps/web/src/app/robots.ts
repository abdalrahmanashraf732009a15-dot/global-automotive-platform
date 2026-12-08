import type { MetadataRoute } from 'next';

/** Same base as the sitemap and metadataBase, so the advertised sitemap URL is the one served. */
const BASE = () => (process.env.SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: `${BASE()}/sitemap.xml`,
  };
}
