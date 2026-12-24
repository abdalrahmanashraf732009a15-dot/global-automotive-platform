'use client';

/**
 * Original against modified, from the renderer's own state.
 *
 * The list is computed by diffDesigns over the two designs, so it can only name fields
 * the viewer reads. That is the difference between this panel and a wish list: if a
 * change is not in the renderer, it cannot appear here.
 */
export type CompareChange = { field: string; label: string; from: string; to: string };

export default function StudioCompare({
  title,
  originalLabel,
  modifiedLabel,
  changeLabel,
  noneLabel,
  changes,
  on,
  onToggle,
  toggleOnLabel,
  toggleOffLabel,
}: {
  title: string;
  originalLabel: string;
  modifiedLabel: string;
  changeLabel: string;
  noneLabel: string;
  changes: readonly CompareChange[];
  on: boolean;
  onToggle: () => void;
  toggleOnLabel: string;
  toggleOffLabel: string;
}) {
  return (
    <section
      className="studio-build-compare"
      aria-label={title}
      data-compare-changes={changes.length}
    >
      <h2 className="studio-build-title">{title}</h2>
      <button
        type="button"
        className="studio-build-action"
        aria-pressed={on}
        onClick={onToggle}
        data-compare-toggle="1"
      >
        {on ? toggleOnLabel : toggleOffLabel}
      </button>
      {/* An empty <dl> with a lone <dd> is not a definition list: axe reports it as a
          serious definition-list violation, and it was the one finding on this route in
          both locales. The empty state is prose, so it is a paragraph. */}
      {changes.length === 0 ? (
        <p className="studio-build-compare-none">{noneLabel}</p>
      ) : (
        <dl className="studio-build-compare-list">
          {changes.map((change) => (
            <div key={change.field} className="studio-build-compare-row" data-change={change.field}>
              <dt>{change.label}</dt>
              <dd>
                <span className="studio-build-compare-from">{change.from}</span>
                <span className="studio-build-compare-arrow" aria-hidden="true">
                  →
                </span>
                <span className="studio-build-compare-to">{change.to}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      <p className="studio-build-compare-legend">
        {originalLabel} · {modifiedLabel} · {changeLabel}
      </p>
    </section>
  );
}
