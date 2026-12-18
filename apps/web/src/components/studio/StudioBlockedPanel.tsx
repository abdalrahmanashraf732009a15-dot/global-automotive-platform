'use client';

/**
 * The categories the order names and the project cannot render.
 *
 * Each row says what it is and what it needs. There is no control here on purpose: a
 * disabled dropdown still implies the choice exists, and the honest answer to "fit a
 * body kit" today is that the project owns no fitment-keyed part geometry to fit.
 */
export type BlockedItem = { id: string; label: string; needs: string };

export default function StudioBlockedPanel({
  title,
  note,
  items,
}: {
  title: string;
  note: string;
  items: readonly BlockedItem[];
}) {
  return (
    <section className="studio-build-blocked" aria-label={title} data-blocked-count={items.length}>
      <h2 className="studio-build-title">{title}</h2>
      <p className="studio-build-hint">{note}</p>
      <ul className="studio-build-blocked-list">
        {items.map((item) => (
          <li key={item.id} className="studio-build-blocked-item" data-blocked={item.id}>
            <span className="studio-build-blocked-label">{item.label}</span>
            <span className="studio-build-blocked-needs">{item.needs}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
