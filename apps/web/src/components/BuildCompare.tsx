import type { BuildComparison } from '@/lib/api';

export type BuildCompareLabels = {
  title: string;
  changed: string;
  same: string;
  none: string;
  slot: string;
  buildA: string;
  buildB: string;
  states: Record<string, string>;
  slots: Record<string, string>;
};

/**
 * Two saved builds, side by side. Only the slots that differ are worth a row, so the
 * changed ones come first and the identical ones are collapsed to a count - the same
 * decision compare_builds makes in SQL, shown rather than re-derived here.
 *
 * Presentation only: the comparison arrives from CompareFromParams, which reads the two
 * build ids in the browser so this page can stay prerendered (and keep its metadata in
 * <head>). A visitor without a session, or one who may not read both builds, gets the
 * same "nothing to compare" state as a missing build instead of a server error.
 */
export default function BuildCompare({
  cmp,
  labels,
}: {
  cmp: BuildComparison | null;
  labels: BuildCompareLabels;
}) {
  if (!cmp) {
    return (
      <section className="compare" data-compare="missing">
        <h2>{labels.title}</h2>
        <p className="note">{labels.none}</p>
      </section>
    );
  }
  const changed = cmp.rows.filter((r) => r.state !== 'same');
  const same = cmp.rows.length - changed.length;
  return (
    <section className="compare" data-compare={cmp.changedCount}>
      <h2>{labels.title}</h2>
      <p className="note">
        {labels.changed}: {cmp.changedCount} · {labels.same}: {same}
      </p>
      {changed.length === 0 ? (
        <p className="note">{labels.none}</p>
      ) : (
        <table className="compare-table">
          <thead>
            <tr>
              <th>{labels.slot}</th>
              <th>{labels.buildA}</th>
              <th>{labels.buildB}</th>
            </tr>
          </thead>
          <tbody>
            {changed.map((r) => (
              <tr key={r.slotId} data-state={r.state}>
                <td>
                  {r.slotName ? (
                    (labels.slots[r.slotName] ?? r.slotName.replace(/_/g, ' '))
                  ) : (
                    <span dir="ltr">{r.slotId.slice(0, 8)}</span>
                  )}
                  <span className="compare-state">{labels.states[r.state] ?? r.state}</span>
                </td>
                <td>
                  {r.optionAName ?? (
                    <span dir="ltr">{(r.optionA ?? r.materialA ?? '—').slice(0, 8)}</span>
                  )}
                </td>
                <td>
                  {r.optionBName ?? (
                    <span dir="ltr">{(r.optionB ?? r.materialB ?? '—').slice(0, 8)}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
