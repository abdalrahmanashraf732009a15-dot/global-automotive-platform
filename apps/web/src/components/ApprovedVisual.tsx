import type { ReactNode } from 'react';
import Link from 'next/link';

/**
 * Shared approved-design surfaces (design-comparison 07–14, 18–26, 28, 29,
 * 32–35, 37, 38, left/approved side): the light hero band, the locked-surface
 * layout for sections closed by decision, and the CSS-only brand panel art.
 * Nothing here invents data or imagery: a locked surface draws the approved
 * frame with disabled controls and says plainly that it is locked.
 */

export function LockIcon({ className = 'vv-ico' }: { className?: string }) {
  return (
    <svg
      width="18"
      height="18"
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="4.5" y="10.5" width="15" height="9.5" rx="2" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
      <circle cx="12" cy="15.2" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function PageHero({
  eyebrow,
  title,
  lead,
  actions,
  children,
}: {
  eyebrow?: string;
  title: ReactNode;
  lead?: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="vv-hero">
      <div className="vv-hero-copy">
        {eyebrow ? <p className="vv-eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {lead ? <p className="vv-hero-lead">{lead}</p> : null}
        {actions ? <div className="vv-hero-actions">{actions}</div> : null}
      </div>
      <div className="vv-hero-art" aria-hidden="true">
        <span className="vv-hero-ring" />
        <span className="vv-hero-ring vv-hero-ring-2" />
        <span className="vv-hero-road" />
      </div>
      {children}
    </header>
  );
}

/** Approved locked layout: hero, lock badge, honest note, disabled skeleton
 *  cards/tabs (aria-disabled, never focusable actions), and real ways out. */
export function LockedSurface({
  locale,
  title,
  heading,
  lead,
  body,
  badge,
  note,
  tabs,
  cards,
  actions,
}: {
  locale: string;
  title: string;
  heading?: string;
  lead?: string;
  body: string;
  badge: string;
  note: string;
  tabs?: string[];
  cards?: string[];
  actions?: ReactNode;
}) {
  return (
    <div className="vv-locked">
      <PageHero
        eyebrow={badge}
        title={heading ?? title}
        lead={lead}
        actions={
          <span className="vv-lock-badge">
            <LockIcon /> {badge}
          </span>
        }
      />
      {tabs?.length ? (
        <div className="vv-tabs" role="tablist" aria-label={title}>
          {tabs.map((tab, i) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={i === 0}
              aria-disabled="true"
              disabled
              className={i === 0 ? 'vv-tab is-on' : 'vv-tab'}
            >
              {tab}
            </button>
          ))}
        </div>
      ) : null}
      <section className="vv-lock-card" aria-label={title}>
        <span className="vv-lock-orb" aria-hidden="true">
          <LockIcon className="vv-ico vv-ico-lg" />
        </span>
        <h2>{title}</h2>
        <p>{body}</p>
        <p className="vv-lock-note">{note}</p>
        <div className="vv-lock-actions">
          {actions ?? (
            <Link className="btn primary" href={`/${locale}/cars`}>
              {title}
            </Link>
          )}
        </div>
      </section>
      {cards?.length ? (
        <ul className="vv-skeleton-grid" aria-hidden="true">
          {cards.map((card) => (
            <li key={card} className="vv-skeleton-card">
              <span className="vv-skeleton-media">
                <LockIcon />
              </span>
              <b>{card}</b>
              <span className="vv-skeleton-line" />
              <span className="vv-skeleton-line vv-skeleton-line-short" />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** CSS-only side panel art for auth screens: gradient, rings and a road line.
 *  No invented car photograph is drawn. */
export function AuthPanelArt() {
  return (
    <span className="vv-auth-art" aria-hidden="true">
      <span className="vv-auth-ring" />
      <span className="vv-auth-ring vv-auth-ring-2" />
      <span className="vv-auth-road" />
      <span className="vv-auth-glow" />
    </span>
  );
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <span className="vv-field-error" id={id} role="alert">
      <svg
        width="18"
        height="18"
        className="vv-ico"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M12 4.5 21 20H3z" />
        <path d="M12 10v4.2" />
        <path d="M12 17.2h.01" />
      </svg>
      <span>{children}</span>
    </span>
  );
}
