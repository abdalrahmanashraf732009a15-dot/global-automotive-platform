import { listCameraPresets } from '@/lib/api';
import PresetButtons from './PresetButtons';

/**
 * The named camera views for one model, fetched on the server. Rendered only when the
 * studio is given a model id; with no model id there is nothing to inspect and nothing
 * is shown, rather than a row of buttons that cannot work.
 */
export default async function StudioPresets({
  modelId,
  labels,
}: {
  modelId: string;
  labels: {
    title: string;
    interior: string;
    exterior: string;
    none: string;
    codes: Record<string, string>;
  };
}) {
  const presets = await listCameraPresets(modelId);
  if (!presets) {
    return (
      <section className="presets" data-presets="missing">
        <h2>{labels.title}</h2>
        <p className="note">{labels.none}</p>
      </section>
    );
  }
  return (
    <section
      className="presets"
      data-presets={presets.items.length}
      data-interior={presets.interiorCount}
    >
      <h2>{labels.title}</h2>
      <PresetButtons presets={presets.items} labels={labels} />
    </section>
  );
}
