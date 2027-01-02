'use client';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';

export function Button({
  variant = 'primary',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' }) {
  return <button type="button" className="gap-btn" data-variant={variant} {...p} />;
}
export function Card({ children }: { children: ReactNode }) {
  return <div className="gap-card">{children}</div>;
}
export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: 'neutral' | 'verified' | 'warning';
  children: ReactNode;
}) {
  return (
    <span className="gap-badge" data-tone={tone}>
      {children}
    </span>
  );
}
export function TextField({
  label,
  error,
  ...p
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  const id = useId();
  return (
    <div className="gap-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="gap-input"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-e` : undefined}
        {...p}
      />
      {error && (
        <span id={`${id}-e`} className="gap-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
export function Alert({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'error';
  children: ReactNode;
}) {
  return (
    <div className="gap-alert" data-tone={tone} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}
export function Tabs({ tabs }: { tabs: { id: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const base = useId();
  return (
    <div>
      <div role="tablist" className="gap-tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`${base}-${t.id}`}
            className="gap-tab"
            aria-selected={active === t.id}
            aria-controls={`${base}-p-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => setActive(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${base}-p-${t.id}`}
          aria-labelledby={`${base}-${t.id}`}
          hidden={active !== t.id}
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}
export function SpecList({
  items,
}: {
  items: { label: string; value: string | number | null; unknownText: string }[];
}) {
  return (
    <dl className="gap-spec">
      {items.map((i) => (
        <div key={i.label} style={{ display: 'contents' }}>
          <dt>{i.label}</dt>
          <dd dir="ltr">{i.value ?? i.unknownText}</dd>
        </div>
      ))}
    </dl>
  );
}
export function SourceLink({
  name,
  url,
  retrieved,
}: {
  name: string;
  url: string | null;
  retrieved?: string;
}) {
  if (!url) {
    return (
      <span dir="ltr">
        {name}
        {retrieved ? ` (${retrieved})` : ''}
      </span>
    );
  }
  return (
    <a href={url} rel="noopener noreferrer" dir="ltr">
      {name}
      {retrieved ? ` (${retrieved})` : ''}
    </a>
  );
}
export function LevelBadge({ level, label }: { level: number; label: string }) {
  return <Badge tone={level >= 3 ? 'verified' : 'neutral'}>{label}</Badge>;
}

export function Modal({
  open,
  title,
  children,
  onClose,
  closeLabel,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  closeLabel?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<Element | null>(null);
  /* Callers pass onClose inline, so depending on it re-ran the effect
     (and its focus restore) on every render — typing in a modal field
     threw focus back to the opener behind the backdrop. */
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement;
    const box = boxRef.current;
    const focusables = () =>
      box
        ? [
            ...box.querySelectorAll<HTMLElement>(
              'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
            ),
          ].filter((el) => !el.hasAttribute('disabled'))
        : [];
    (focusables()[0] ?? box)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (restoreRef.current instanceof HTMLElement) restoreRef.current.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="gap-modal-backdrop" onClick={onClose}>
      <div
        ref={boxRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="gap-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <h2>{title}</h2>
        {children}
        <Button variant="secondary" onClick={onClose} aria-label={closeLabel ?? title}>
          ×
        </Button>
      </div>
    </div>
  );
}
export function Navbar({
  brand,
  links,
  navLabel,
}: {
  brand: string;
  links: { href: string; label: string }[];
  /** The landmark's own name ("Main", "التنقل الرئيسي"): a component kit cannot
   *  know the page's language, so the caller passes the message it translated. */
  navLabel: string;
}) {
  return (
    <nav aria-label={navLabel} className="gap-navbar">
      <strong>{brand}</strong>
      <ul>
        {links.map((l) => (
          <li key={l.href}>
            <a href={l.href}>{l.label}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
export function Footer({ note, children }: { note: string; children?: ReactNode }) {
  return (
    <footer className="gap-footer">
      <p>{note}</p>
      {children}
    </footer>
  );
}
export function Toast({
  tone = 'neutral',
  children,
}: {
  tone?: 'neutral' | 'warning';
  children: ReactNode;
}) {
  return (
    <div role="status" className="gap-toast" data-tone={tone}>
      {children}
    </div>
  );
}
export function Skeleton({ lines = 3, label }: { lines?: number; label: string }) {
  return (
    <div className="gap-skeleton" role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="gap-skeleton-line" />
      ))}
    </div>
  );
}
