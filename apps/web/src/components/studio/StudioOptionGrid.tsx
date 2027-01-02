'use client';

/**
 * One option group: a legend, a row of choices, and the selected one marked.
 *
 * The same grid serves paint swatches, interior colours, wheel designs and lighting,
 * because they differ only in what a card shows. A swatch shows a colour; a wheel card
 * shows its name and the file it loads. Nothing here decides what is renderable: a
 * group only receives options the catalog says the viewer can show.
 *
 * It is a radiogroup, not a list of buttons: a visitor picking a colour is choosing one
 * value out of a set, and a screen reader should say so.
 */
export type OptionGridItem = {
  id: string;
  label: string;
  /** CSS colour for a swatch, absent for a named option. */
  swatch?: string;
  /** A second line, such as the asset a wheel loads. */
  note?: string;
};

export default function StudioOptionGrid({
  legend,
  options,
  value,
  onChange,
  hint,
  disabled = false,
}: {
  legend: string;
  options: readonly OptionGridItem[];
  value: string | null;
  onChange: (id: string) => void;
  hint?: string;
  /** No renderer (WebGL unavailable): choices would change nothing visible. */
  disabled?: boolean;
}) {
  return (
    <fieldset className="studio-build-group" disabled={disabled}>
      <legend className="studio-build-legend">{legend}</legend>
      {hint ? <p className="studio-build-hint">{hint}</p> : null}
      <div className="studio-build-options" role="radiogroup" aria-label={legend}>
        {options.map((option) => {
          const checked = option.id === value;
          return (
            <button
              key={option.id}
              type="button"
              disabled={disabled}
              role="radio"
              aria-checked={checked}
              className="studio-build-option"
              data-option={option.id}
              data-checked={checked ? '1' : undefined}
              onClick={() => onChange(option.id)}
            >
              {option.swatch ? (
                <span
                  className="studio-build-swatch"
                  style={{ backgroundColor: option.swatch }}
                  aria-hidden="true"
                />
              ) : null}
              <span className="studio-build-option-label">{option.label}</span>
              {option.note ? <span className="studio-build-option-note">{option.note}</span> : null}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
