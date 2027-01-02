import type { ReactNode } from 'react';

/**
 * The site's state surfaces: loading, empty, error, no results, no internet and
 * data unavailable.
 *
 * One component so every state reads the same way: an icon in a tinted circle,
 * a plain sentence, and a way forward when there is one. It never shows a raw
 * error, a stack trace or an English fallback inside an Arabic page, and it is
 * rendered on the server, so a state is in the first HTML the browser gets
 * instead of appearing after hydration.
 */

type StateKind = 'empty' | 'search' | 'error' | 'offline' | 'unavailable' | 'loading';

const ICONS: Record<StateKind, ReactNode> = {
  empty: (
    <>
      <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" />
      <path d="M4 11h16" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </>
  ),
  error: (
    <>
      <path d="M12 4.5l8.5 15h-17z" />
      <path d="M12 10v4" />
      <path d="M12 17h.01" />
    </>
  ),
  offline: (
    <>
      <path d="M4 8.5a12 12 0 0 1 16 0" />
      <path d="M7 12a8 8 0 0 1 10 0" />
      <path d="M10 15.5a4 4 0 0 1 4 0" />
      <path d="M3 3l18 18" />
    </>
  ),
  unavailable: (
    <>
      <ellipse cx="12" cy="6" rx="7.5" ry="3" />
      <path d="M4.5 6v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6" />
      <path d="M4.5 12v6c0 1.7 3.4 3 7.5 3 1.5 0 2.9-.15 4-.42" />
      <path d="M18 15.5l3.5 3.5" />
    </>
  ),
  loading: (
    <>
      <path d="M12 3.5v4" />
      <path d="M12 16.5v4" />
      <path d="M3.5 12h4" />
      <path d="M16.5 12h4" />
      <path d="M6 6l2.8 2.8" />
      <path d="M15.2 15.2L18 18" />
      <path d="M18 6l-2.8 2.8" />
      <path d="M8.8 15.2L6 18" />
    </>
  ),
};

export function StateBlock({
  kind = 'empty',
  tone,
  title,
  body,
  hint,
  actions,
  headingLevel = 2,
}: {
  kind?: StateKind;
  tone?: 'info' | 'error' | 'warning';
  title: string;
  body?: string;
  hint?: string;
  actions?: ReactNode;
  headingLevel?: 1 | 2;
}) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const resolvedTone =
    tone ?? (kind === 'error' ? 'error' : kind === 'offline' ? 'warning' : 'info');
  return (
    <div
      className="state"
      data-tone={resolvedTone}
      data-state={kind}
      role={resolvedTone === 'error' ? 'alert' : 'status'}
    >
      <span className="state-icon" aria-hidden="true">
        <svg
          className="icon"
          viewBox="0 0 24 24"
          width={24}
          height={24}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          focusable="false"
        >
          {ICONS[kind]}
        </svg>
      </span>
      <Heading className="state-title">{title}</Heading>
      {body ? <p className="state-body">{body}</p> : null}
      {actions ? <div className="state-actions">{actions}</div> : null}
      {hint ? <p className="state-hint">{hint}</p> : null}
    </div>
  );
}
