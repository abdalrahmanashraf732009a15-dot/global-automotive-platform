'use client';

/**
 * Paint colour and finish (WP7).
 *
 * A radio group, not a row of divs: the swatch is a real button with aria-checked, so
 * the keyboard and a screen reader get the same three states the eye gets, and the
 * colour name is text, never only a colour.
 */
import { PAINT_COLORS, PAINT_FINISHES, type PaintFinish } from '@/lib/3d/config';

export type ColorPickerLabels = {
  title: string;
  finishTitle: string;
  colors: Record<string, string>;
  finishes: Record<string, string>;
};

export default function ColorPicker({
  color,
  finish,
  onChange,
  labels,
  disabled = false,
}: {
  color: string;
  finish: PaintFinish;
  onChange: (next: { color?: string; finish?: PaintFinish }) => void;
  labels: ColorPickerLabels;
  disabled?: boolean;
}) {
  return (
    <div className="studio3d-group" data-studio-feature="paint">
      <h3 className="studio-sub">{labels.title}</h3>
      <ul
        className="studio3d-swatches"
        role="radiogroup"
        aria-label={labels.title}
        data-studio-colour={color}
      >
        {PAINT_COLORS.map((option) => {
          const checked = option.hex.toLowerCase() === color.toLowerCase();
          return (
            <li key={option.id} role="presentation">
              <button
                type="button"
                role="radio"
                aria-checked={checked}
                className={`studio3d-swatch${checked ? ' on' : ''}`}
                disabled={disabled}
                onClick={() => onChange({ color: option.hex })}
              >
                <span
                  className="studio3d-swatch-dot"
                  style={{ background: option.hex }}
                  aria-hidden="true"
                />
                <span>{labels.colors[option.id] ?? option.id}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <h3 className="studio-sub">{labels.finishTitle}</h3>
      <ul
        className="studio3d-chips"
        role="radiogroup"
        aria-label={labels.finishTitle}
        data-studio-finish={finish}
      >
        {PAINT_FINISHES.map((option) => {
          const checked = option === finish;
          return (
            <li key={option} role="presentation">
              <button
                type="button"
                role="radio"
                aria-checked={checked}
                className={`studio3d-chip${checked ? ' on' : ''}`}
                disabled={disabled}
                onClick={() => onChange({ finish: option })}
              >
                {labels.finishes[option] ?? option}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
