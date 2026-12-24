/**
 * The console's tabs, in the order the strip shows them.
 *
 * One list, imported by the page that routes on `?tab=` and by the sections that
 * link back to their own tab, so a renamed tab cannot leave a link pointing at an
 * id the page does not recognise.
 */
export const TABS = [
  'dashboard',
  'quality',
  'review',
  'bulk',
  'audit',
  'manufacturers',
  'images',
  '3d',
] as const;

export type Tab = (typeof TABS)[number];
