import type { ReactNode } from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import PageShell from './PageShell';
import { PageHero } from './ApprovedVisual';

/**
 * The shared body of the static information pages (about, faq, contact,
 * privacy, terms): approved hero, a sections sidebar, then honest content
 * cards — or an accordion for the FAQ. All words come from
 * messages/<locale>.json, so Arabic and English can never drift apart, and
 * no invented statistic or claim is drawn.
 */
export async function ContentPage({
  title,
  lead,
  sections,
  children,
  locale = 'ar',
  accordion = false,
}: {
  title: string;
  lead: string;
  sections: { h: string; p: string }[];
  children?: ReactNode;
  locale?: string;
  accordion?: boolean;
}) {
  const v = await getTranslations({ locale, namespace: 'vision' });
  const f = await getTranslations({ locale, namespace: 'footer' });
  const links = [
    { href: `/${locale}/about`, label: f('about') },
    { href: `/${locale}/contact`, label: v('footerContactLink') },
    { href: `/${locale}/privacy`, label: f('privacy') },
    { href: `/${locale}/terms`, label: f('terms') },
    { href: `/${locale}/faq`, label: v('footerFaq') },
  ];
  const sectionId = (h: string, i: number) =>
    /cookie|ارتباط/i.test(h) ? 'cookies' : `section-${i + 1}`;

  return (
    <PageShell>
      <PageHero title={title} lead={lead} />
      <div className="vv-static-layout">
        <aside className="vv-side-card" aria-label={v('visualStaticSections')}>
          <h2>{v('visualStaticSections')}</h2>
          {sections.map((s, i) => (
            <a key={s.h} className="vv-side-link" href={`#${sectionId(s.h, i)}`}>
              {s.h}
            </a>
          ))}
          <h2>{title}</h2>
          {links.map((link) => (
            <Link key={link.href} className="vv-side-link" href={link.href}>
              {link.label}
            </Link>
          ))}
          <Link className="btn primary" href={`/${locale}/cars`}>
            {v('visualBrowseCars')}
          </Link>
        </aside>
        <article className="vv-static-main">
          {accordion ? (
            <div className="vv-accordion">
              {sections.map((s, i) => (
                <details key={s.h} id={sectionId(s.h, i)} open={i === 0}>
                  <summary>{s.h}</summary>
                  <p>{s.p}</p>
                </details>
              ))}
            </div>
          ) : (
            sections.map((s, i) => (
              <section key={s.h} id={sectionId(s.h, i)} className="vv-static-card">
                <h2>{s.h}</h2>
                <p>{s.p}</p>
              </section>
            ))
          )}
          {children ? <div className="vv-static-card">{children}</div> : null}
        </article>
      </div>
    </PageShell>
  );
}
