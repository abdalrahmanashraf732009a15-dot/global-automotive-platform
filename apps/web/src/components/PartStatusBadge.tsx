/**
 * The verification state of a part, drawn the same way wherever a part appears:
 * under its title in the list, and under its title on its own page. It is a
 * state, not a warning, so it reads as a label rather than as an alert.
 */
export function PartStatusBadge({ label }: { label: string }) {
  return <p className="parts-status">{label}</p>;
}
