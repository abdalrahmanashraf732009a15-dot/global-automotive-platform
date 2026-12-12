import { defineRouting } from 'next-intl/routing';

/* English is the primary locale and the site reads left to right, the way the
 * owner's reference screens read (owner decision, 2026-12-10). Arabic stays a
 * full locale behind the language switch: same pages, same data, mirrored. */
export const routing = defineRouting({ locales: ['en', 'ar'], defaultLocale: 'en' });
export type Locale = (typeof routing.locales)[number];
