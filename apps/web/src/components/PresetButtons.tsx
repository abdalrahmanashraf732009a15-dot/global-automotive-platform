'use client';
import type { CameraPreset } from '@/lib/api';

/**
 * The preset buttons. A click is dispatched as one window event, which StudioViewer
 * listens for and applies to the same camera its keyboard handler moves. No state is
 * shared and no three.js import reaches this file.
 */
export default function PresetButtons({
  presets,
  labels,
}: {
  presets: CameraPreset[];
  labels: { interior: string; exterior: string; codes: Record<string, string> };
}) {
  return (
    <ul className="preset-list">
      {presets.map((p) => (
        <li key={p.id}>
          <button
            type="button"
            className="preset-btn"
            data-preset={p.code}
            data-kind={p.kind}
            title={p.kind === 'interior' ? labels.interior : labels.exterior}
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('gap:preset', {
                  detail: { position: p.position, target: p.target, fov: p.fov },
                }),
              )
            }
          >
            {labels.codes[p.code] ?? p.code}
          </button>
        </li>
      ))}
    </ul>
  );
}
