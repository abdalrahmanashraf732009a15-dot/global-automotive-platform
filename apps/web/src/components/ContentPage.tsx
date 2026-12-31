import type { ReactNode } from 'react';
import PageShell from './PageShell';

/**
 * The shared body of the static information pages (about, services, contact,
 * privacy, terms): one heading, one lead, then headed sections.
 *
 * All five pages read their words from messages/<locale>.json, so the Arabic
 * and the English versions can never drift apart, and none of them invents a
 * claim the site cannot support.
 */
export function ContentPage({
  title,
  lead,
  sections,
  children,
}: {
  title: string;
  lead: string;
  sections: { h: string; p: string }[];
  children?: ReactNode;
}) {
  return (
    <PageShell>
      <article className="prose">
        <h1>{title}</h1>
        <p className="lead">{lead}</p>
        {sections.map((s) => (
          <section key={s.h} id={/cookie|ارتباط/i.test(s.h) ? 'cookies' : undefined}>
            <h2>{s.h}</h2>
            <p>{s.p}</p>
          </section>
        ))}
        {children}
      </article>
    </PageShell>
  );
}
