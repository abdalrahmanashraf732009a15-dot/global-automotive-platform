import { BrandMark } from './BrandMark';

/**
 * The picture slot on a catalogue card or a car page.
 *
 * A car with an approved photograph of its own shows it. A car without one gets
 * this panel, which is a deliberate, branded state rather than an empty box: the
 * mark, the model's own name, and one line saying the photograph is still
 * missing. The design cars in the reference PDF are never used here, because
 * they are not the cars in the catalogue (owner decision, 2026-12-09 8:50 PM).
 */
export function VehiclePhoto({
  src,
  alt,
  make,
  model,
  missingLabel,
  className = '',
  width = 320,
  height = 180,
}: {
  src?: string | null;
  alt: string;
  make: string;
  model: string;
  missingLabel: string;
  className?: string;
  width?: number;
  height?: number;
}) {
  if (src) {
    return <img src={src} alt={alt} width={width} height={height} loading="lazy" />;
  }
  return (
    <span className={`vphoto-missing ${className}`.trim()}>
      <span className="vphoto-mark" aria-hidden="true">
        <BrandMark />
      </span>
      <span className="vphoto-name">
        <b>{make}</b>
        <i>{model}</i>
      </span>
      <span className="vphoto-note">{missingLabel}</span>
    </span>
  );
}
