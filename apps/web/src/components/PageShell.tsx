import type { ReactNode } from 'react';

/**
 * The container every non-home route puts its content in.
 *
 * `main` itself carries no gutter and no max width, because the home page is
 * full-bleed and draws its own sections edge to edge. That makes the container
 * opt-in per route, and the routes that forgot it (car detail, studio/measure
 * and the 404) laid their headings and tables out from x=0 to the full viewport
 * width: in RTL that is the right edge, where the first table column and the end
 * of every heading were clipped. Keeping the container in one component means
 * the gutter is defined once and a new route cannot invent a slightly different
 * one.
 */
export default function PageShell({ children }: { children: ReactNode }) {
  return <div className="wrap page">{children}</div>;
}
