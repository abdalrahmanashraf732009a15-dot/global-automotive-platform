/**
 * Visual previews for the option cards (reviewer standard 5: an option card has
 * to show the part or the finish, never text alone).
 *
 * Paint swatches are the studio's own values: the same hex and the same finish
 * character (clearcoat gloss, metallic grain, matte with no highlight) as the
 * PAINTS table in components/StudioViewer.tsx, so the card and the 3D viewer
 * cannot disagree about what a finish looks like.
 *
 * Wheel previews are the three designs the studio actually ships (original, aero
 * disc, five spoke). The part previews are the four categories the catalogue
 * lists. Both are line diagrams, not product photography: no licensed product
 * image exists in the repository yet, and drawing a photo-like part would be
 * inventing an asset.
 */

type Finish = 'gloss' | 'metallic' | 'matte';

const PAINTS: { key: string; color: string; finish: Finish }[] = [
  { key: 'red', color: '#B00020', finish: 'gloss' },
  { key: 'blue', color: '#144EA6', finish: 'gloss' },
  { key: 'yellow', color: '#E0A800', finish: 'gloss' },
  { key: 'green', color: '#0E5A34', finish: 'gloss' },
  { key: 'silver', color: '#C8C8CC', finish: 'metallic' },
  { key: 'matte', color: '#151517', finish: 'matte' },
];

export function PaintSwatches({ label }: { label: string }) {
  return (
    <div className="thumb" role="img" aria-label={label}>
      {PAINTS.map((p) => (
        <span key={p.key} className={`sw sw-${p.finish}`} style={{ backgroundColor: p.color }} />
      ))}
    </div>
  );
}

function Wheel({ kind }: { kind: 'original' | 'aero' | 'spoke' }) {
  return (
    <svg
      className="icon icon-32"
      viewBox="0 0 28 28"
      width="32"
      height="32"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="14" cy="14" r="12" fill="none" stroke="currentColor" strokeWidth="1.4" />
      {kind === 'original' &&
        Array.from({ length: 10 }, (_, i) => {
          const a = (i * Math.PI) / 5;
          return (
            <line
              key={i}
              x1={14 + Math.cos(a) * 3}
              y1={14 + Math.sin(a) * 3}
              x2={14 + Math.cos(a) * 11}
              y2={14 + Math.sin(a) * 11}
              stroke="currentColor"
              strokeWidth="1.1"
            />
          );
        })}
      {kind === 'aero' && (
        <>
          <circle cx="14" cy="14" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.1" />
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const a = (i * Math.PI) / 3;
            return (
              <circle
                key={i}
                cx={14 + Math.cos(a) * 5.5}
                cy={14 + Math.sin(a) * 5.5}
                r="1.1"
                fill="currentColor"
              />
            );
          })}
        </>
      )}
      {kind === 'spoke' &&
        [0, 1, 2, 3, 4].map((i) => {
          const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
          return (
            <line
              key={i}
              x1={14 + Math.cos(a) * 3}
              y1={14 + Math.sin(a) * 3}
              x2={14 + Math.cos(a) * 11}
              y2={14 + Math.sin(a) * 11}
              stroke="currentColor"
              strokeWidth="2.6"
            />
          );
        })}
      <circle cx="14" cy="14" r="2.4" fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export function WheelSet({ label }: { label: string }) {
  return (
    <div className="thumb" role="img" aria-label={label}>
      <Wheel kind="original" />
      <Wheel kind="aero" />
      <Wheel kind="spoke" />
    </div>
  );
}

/** Three ground clearances, one diagram: what "drop it step by step" looks like. */
export function HeightSteps({ label }: { label: string }) {
  return (
    <div className="thumb" role="img" aria-label={label}>
      <svg
        className="icon-word"
        viewBox="0 0 132 36"
        width="132"
        height="36"
        aria-hidden="true"
        focusable="false"
      >
        <line x1="0" y1="33" x2="132" y2="33" stroke="currentColor" strokeWidth="1" opacity="0.5" />
        {[0, 1, 2].map((i) => {
          const x = 3 + i * 44;
          const drop = i * 3;
          const top = 8 + drop;
          return (
            <g key={i}>
              <path
                d={`M${x} ${top + 9} L${x + 2} ${top + 2} L${x + 9} ${top} L${x + 26} ${top} L${x + 32} ${top + 3} L${x + 34} ${top + 9} Z`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
              />
              <circle
                cx={x + 8}
                cy={top + 12}
                r="3"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.1"
              />
              <circle
                cx={x + 27}
                cy={top + 12}
                r="3"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.1"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function PartGlyph({ kind }: { kind: 'wheel' | 'suspension' | 'brake' | 'exhaust' }) {
  return (
    <svg
      className="icon icon-28"
      viewBox="0 0 24 24"
      width="28"
      height="28"
      aria-hidden="true"
      focusable="false"
    >
      {kind === 'wheel' && (
        <>
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="12" cy="12" r="2" fill="none" stroke="currentColor" strokeWidth="1.1" />
          {[0, 1, 2, 3, 4].map((i) => {
            const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
            return (
              <line
                key={i}
                x1={12 + Math.cos(a) * 2}
                y1={12 + Math.sin(a) * 2}
                x2={12 + Math.cos(a) * 8}
                y2={12 + Math.sin(a) * 8}
                stroke="currentColor"
                strokeWidth="1.1"
              />
            );
          })}
        </>
      )}
      {kind === 'suspension' && (
        <>
          <line x1="12" y1="2" x2="12" y2="6" stroke="currentColor" strokeWidth="1.3" />
          <path
            d="M6 7 L18 9 L6 11 L18 13 L6 15 L18 17 L12 18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <line x1="12" y1="18" x2="12" y2="22" stroke="currentColor" strokeWidth="1.3" />
        </>
      )}
      {kind === 'brake' && (
        <>
          <circle cx="11" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="11" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.1" />
          <path
            d="M18 7 L21 9 L21 15 L18 17 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
          />
        </>
      )}
      {kind === 'exhaust' && (
        <>
          <ellipse
            cx="8"
            cy="14"
            rx="3.2"
            ry="4.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <ellipse
            cx="16"
            cy="14"
            rx="3.2"
            ry="4.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <line x1="8" y1="4" x2="8" y2="9" stroke="currentColor" strokeWidth="1.3" />
          <line x1="16" y1="4" x2="16" y2="9" stroke="currentColor" strokeWidth="1.3" />
        </>
      )}
    </svg>
  );
}

export function PartCategories({ label }: { label: string }) {
  return (
    <div className="thumb" role="img" aria-label={label}>
      <PartGlyph kind="wheel" />
      <PartGlyph kind="suspension" />
      <PartGlyph kind="brake" />
      <PartGlyph kind="exhaust" />
    </div>
  );
}
