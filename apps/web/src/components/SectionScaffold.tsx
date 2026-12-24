import type { ReactNode } from 'react';
import PageShell from './PageShell';
import { StateBlock } from './StateBlock';

/**
 * The layout the reference design gives its section pages: a title and a lead,
 * an optional row of headline numbers, a filter rail on the reading side and the
 * results area.
 *
 * Every section page that has no data behind it yet uses this, so the empty
 * state sits inside the design's own structure instead of on a bare page. The
 * rail lists the groups the design filters by as plain text: they are not
 * controls, because a control that cannot filter anything is a promise the page
 * cannot keep.
 */
export function SectionScaffold({
  title,
  lead,
  stats,
  railTitle,
  railGroups,
  railNote,
  state,
  children,
}: {
  title: string;
  lead: string;
  stats?: { value: string; label: string }[];
  railTitle?: string;
  railGroups?: { title: string; items: string[] }[];
  railNote?: string;
  state?: { title: string; body: string; action?: ReactNode };
  children?: ReactNode;
}) {
  return (
    <PageShell>
      <h1>{title}</h1>
      <p className="lead">{lead}</p>

      {stats && stats.length > 0 ? (
        <ul className="statrow">
          {stats.map((s) => (
            <li key={s.label}>
              <b dir="ltr">{s.value}</b>
              <span>{s.label}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className={railGroups ? 'sect' : undefined}>
        {railGroups ? (
          <aside className="sect-rail" aria-label={railTitle}>
            <h2>{railTitle}</h2>
            {railGroups.map((g) => (
              <div className="sect-group" key={g.title}>
                <h3>{g.title}</h3>
                <ul>
                  {g.items.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              </div>
            ))}
            {railNote ? <p className="sect-note">{railNote}</p> : null}
          </aside>
        ) : null}

        <div className="sect-main">
          {state ? (
            <StateBlock kind="empty" title={state.title} body={state.body} actions={state.action} />
          ) : null}
          {children}
        </div>
      </div>
    </PageShell>
  );
}
