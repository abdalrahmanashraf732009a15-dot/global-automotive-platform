import type { MetadataRoute } from 'next';
import { isPreviewDeployment, robotsPolicy } from '../../scripts/preview-mode.mjs';

/**
 * META-011: a preview deployment is not indexable.
 *
 * The header is the stronger signal (X-Robots-Tag on every response, set in next.config.ts);
 * this file is the one a crawler reads first, so it says the same thing rather than relying
 * on the header alone.
 */
export default function robots(): MetadataRoute.Robots {
  return robotsPolicy(isPreviewDeployment());
}
