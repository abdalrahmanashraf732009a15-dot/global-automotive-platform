'use client';

/**
 * The 20 features of the studio, each with the state it is really in.
 *
 * The list is generated from lib/3d/studio-config, the same table the panels read, so
 * this screen cannot say a feature is live while its panel is blocked or the other way
 * round. A blocked feature carries what it needs instead of a "coming soon".
 */
export type FeatureRow = {
  id: string;
  label: string;
  state: 'live' | 'blocked';
  /** What the feature needs, when it needs something. */
  note?: string;
};

export default function StudioFeatureGrid({
  title,
  liveLabel,
  blockedLabel,
  features,
  summary,
}: {
  title: string;
  liveLabel: string;
  blockedLabel: string;
  features: readonly FeatureRow[];
  summary: string;
}) {
  return (
    <section className="studio-build-features" aria-label={title}>
      <h2 className="studio-build-title">{title}</h2>
      <p className="studio-build-hint" data-feature-summary="1">
        {summary}
      </p>
      <ol className="studio-build-feature-list">
        {features.map((feature) => (
          <li key={feature.id} className="studio-build-feature" data-feature={feature.id}>
            <span
              className="studio-build-feature-state"
              data-state={feature.state}
              aria-hidden="true"
            />
            <span className="studio-build-feature-label">{feature.label}</span>
            <span className="studio-build-feature-badge" data-state={feature.state}>
              {feature.state === 'live' ? liveLabel : blockedLabel}
            </span>
            {feature.note ? (
              <span className="studio-build-feature-note">{feature.note}</span>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
