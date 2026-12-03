'use client';
import {
  useId,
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
  url: string;
  retrieved?: string;
}) {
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
