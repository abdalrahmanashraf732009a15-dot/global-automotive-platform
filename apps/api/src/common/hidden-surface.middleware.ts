import type { NextFunction, Request, Response } from 'express';
import { unversionedPath } from '../config/api-version';
import { features } from './features';

/**
 * The API half of order 060 WP57: a surface that is switched off answers 410 Gone,
 * not 404 and not a working route.
 *
 * 410 says the surface exists and is deliberately not available, which is the truth
 * here: the store and the dealer directory are kept for a later phase, so their
 * addresses are known and their answers are refused. A 404 would say the address was
 * never ours, and a working route would hand a visitor a cart nobody can check out.
 *
 * The prefixes are matched as whole path segments, so /cart and /cart/items are
 * refused while /cartography would not be touched. Nothing is deleted: setting
 * FEATURE_STORE=true (or FEATURE_DEALERS=true) lets every one of them through to
 * the module that owns it.
 */
const HIDDEN_SURFACES: readonly {
  prefix: string;
  surface: 'store' | 'dealers' | 'workshops' | 'contact';
  method?: string;
  exact?: boolean;
}[] = [
  { prefix: '/cart', surface: 'store' },
  { prefix: '/checkout', surface: 'store' },
  { prefix: '/orders', surface: 'store' },
  { prefix: '/payments', surface: 'store' },
  { prefix: '/dealers', surface: 'dealers' },
  { prefix: '/service-centers', surface: 'workshops' },
  // Only the public form closes; staff read/status routes stay available.
  { prefix: '/contact', surface: 'contact', method: 'POST', exact: true },
];

/** The request path without its query string and without a trailing slash. */
function requestPath(req: Request): string {
  const raw = req.originalUrl || req.url || '/';
  const path = (raw.split('?')[0] || '/').toLowerCase();
  /* Express routing is case-insensitive and resolves dot segments, so the
     gate must match the path the router will actually serve: /API/V1/CONTACT
     and /api/v1/./contact reach the contact handler and must not slip past
     a literal lowercase prefix match. */
  const segments: string[] = [];
  for (const segment of path.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') segments.pop();
    else segments.push(segment);
  }
  return `/${segments.join('/')}`;
}

function isUnder(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** Express middleware; mounted once in configureApp, before the routers. */
export function hiddenSurfaceMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    const versioned = unversionedPath(requestPath(req));
    const path = versioned.startsWith('/api/') ? versioned.slice('/api'.length) : versioned;
    const flags = features();
    for (const { prefix, surface, method, exact } of HIDDEN_SURFACES) {
      if (method && req.method !== method) continue;
      if (exact ? path !== prefix : !isUnder(path, prefix)) continue;
      if (flags[surface]) return next();
      res.status(410).json({
        code: 'FEATURE_HIDDEN',
        message: `This surface is not available (${prefix})`,
      });
      return;
    }
    next();
  };
}
