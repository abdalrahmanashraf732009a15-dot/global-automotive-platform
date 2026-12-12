'use client';

/**
 * The customisation panel (WP7): the seven controls that work, and a plain statement of
 * what does not exist yet.
 *
 * Every control is wired to the DesignConfig the stage renders, and a control the
 * current model cannot support is disabled with the reason next to it rather than left
 * looking available. That is the owner's rule for the whole site: no control for
 * something that does not work.
 */
import { useState } from 'react';
import ColorPicker, { type ColorPickerLabels } from './ColorPicker';
import { useDesign } from './DesignProvider';
import {
  BODY_KIT_OPTIONS,
  IMPLEMENTED_FEATURES,
  INTERIOR_TRIMS,
  SPOILER_OPTIONS,
  VIEWS,
  WHEEL_DESIGNS,
  isAvailable,
  modelFor,
} from '@/lib/3d/config';

export type StudioControlsLabels = {
  tabs: { exterior: string; wheels: string; aero: string; interior: string };
  view: { title: string; exterior: string; interior: string };
  paint: ColorPickerLabels;
  wheels: { title: string; original: string; aero: string; spoke: string; unavailable: string };
  spoiler: { title: string; none: string; lip: string; wing: string };
  bodyKit: { title: string; none: string; street: string };
  interior: {
    title: string;
    black: string;
    tan: string;
    red: string;
    grey: string;
    unavailable: string;
  };
  partsNote: string;
  featureNote: string;
};

type TabKey = 'exterior' | 'wheels' | 'aero' | 'interior';

function RadioRow({
  title,
  group,
  value,
  options,
  onChange,
  disabled = false,
  note,
}: {
  title: string;
  group: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (next: string) => void;
  disabled?: boolean;
  note?: string;
}) {
  return (
    <div className="studio3d-group">
      <h3 className="studio-sub">{title}</h3>
      <ul className="studio3d-chips" role="radiogroup" aria-label={title} data-studio-group={group}>
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <li key={option.value}>
              <button
                type="button"
                role="radio"
                aria-checked={checked}
                className={`studio3d-chip${checked ? ' on' : ''}`}
                disabled={disabled}
                onClick={() => onChange(option.value)}
              >
                {option.label}
              </button>
            </li>
          );
        })}
      </ul>
      {disabled && note ? <p className="studio3d-note">{note}</p> : null}
    </div>
  );
}

export default function StudioControls({ labels }: { labels: StudioControlsLabels }) {
  const { config, models, update } = useDesign();
  const [tab, setTab] = useState<TabKey>('exterior');
  const model = modelFor(models, config.modelId);

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'exterior', label: labels.tabs.exterior },
    { key: 'wheels', label: labels.tabs.wheels },
    { key: 'aero', label: labels.tabs.aero },
    { key: 'interior', label: labels.tabs.interior },
  ];

  return (
    <div className="studio3d-controls">
      <ul className="studio3d-tabs" role="tablist" aria-label={labels.tabs.exterior}>
        {tabs.map((entry) => (
          <li key={entry.key} role="presentation">
            <button
              type="button"
              role="tab"
              id={`studio3d-tab-${entry.key}`}
              aria-selected={tab === entry.key}
              aria-controls={`studio3d-panel-${entry.key}`}
              className={`studio3d-tab${tab === entry.key ? ' on' : ''}`}
              onClick={() => setTab(entry.key)}
            >
              {entry.label}
            </button>
          </li>
        ))}
      </ul>

      <div
        className="studio3d-panel"
        id={`studio3d-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`studio3d-tab-${tab}`}
      >
        {tab === 'exterior' && (
          <>
            <RadioRow
              title={labels.view.title}
              group="view"
              value={config.view}
              options={[
                { value: VIEWS[0], label: labels.view.exterior },
                { value: VIEWS[1], label: labels.view.interior },
              ]}
              onChange={(next) => update({ view: next === 'interior' ? 'interior' : 'exterior' })}
              disabled={!isAvailable('interior', model)}
              note={labels.interior.unavailable}
            />
            <ColorPicker
              color={config.paint.color}
              finish={config.paint.finish}
              onChange={(next) => update({ paint: next })}
              labels={labels.paint}
            />
          </>
        )}

        {tab === 'wheels' && (
          <RadioRow
            title={labels.wheels.title}
            group="wheels"
            value={config.wheels}
            options={[
              { value: WHEEL_DESIGNS[0], label: labels.wheels.original },
              { value: WHEEL_DESIGNS[1], label: labels.wheels.aero },
              { value: WHEEL_DESIGNS[2], label: labels.wheels.spoke },
            ]}
            onChange={(next) =>
              update({ wheels: next === 'aero' ? 'aero' : next === 'spoke' ? 'spoke' : 'original' })
            }
            disabled={!isAvailable('wheels', model)}
            note={labels.wheels.unavailable}
          />
        )}

        {tab === 'aero' && (
          <>
            <RadioRow
              title={labels.spoiler.title}
              group="spoiler"
              value={config.spoiler}
              options={[
                { value: SPOILER_OPTIONS[0], label: labels.spoiler.none },
                { value: SPOILER_OPTIONS[1], label: labels.spoiler.lip },
                { value: SPOILER_OPTIONS[2], label: labels.spoiler.wing },
              ]}
              onChange={(next) =>
                update({ spoiler: next === 'lip' ? 'lip' : next === 'wing' ? 'wing' : 'none' })
              }
            />
            <RadioRow
              title={labels.bodyKit.title}
              group="bodyKit"
              value={config.bodyKit}
              options={[
                { value: BODY_KIT_OPTIONS[0], label: labels.bodyKit.none },
                { value: BODY_KIT_OPTIONS[1], label: labels.bodyKit.street },
              ]}
              onChange={(next) => update({ bodyKit: next === 'street' ? 'street' : 'none' })}
            />
            <p className="studio3d-note">{labels.partsNote}</p>
          </>
        )}

        {tab === 'interior' && (
          <RadioRow
            title={labels.interior.title}
            group="interior"
            value={config.interior}
            options={INTERIOR_TRIMS.map((trim) => ({ value: trim, label: labels.interior[trim] }))}
            onChange={(next) =>
              update({
                interior:
                  next === 'tan'
                    ? 'tan'
                    : next === 'red'
                      ? 'red'
                      : next === 'grey'
                        ? 'grey'
                        : 'black',
              })
            }
            disabled={!isAvailable('interior', model)}
            note={labels.interior.unavailable}
          />
        )}
      </div>

      <p
        className="studio3d-note studio3d-feature-note"
        data-studio-features={IMPLEMENTED_FEATURES.join(' ')}
      >
        {labels.featureNote}
      </p>
    </div>
  );
}
