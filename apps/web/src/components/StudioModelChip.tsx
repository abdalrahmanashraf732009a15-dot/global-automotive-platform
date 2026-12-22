'use client';
import { useEffect, useState } from 'react';

/* The model the stage is actually showing.
 *
 * The stage used to print one fixed catalogue name no matter what was on it, so a page
 * showing the preview still said "Aero-GT EV" - a name that belongs to no vehicle on
 * screen. This chip starts from what the server rendered (the preview poster) and follows
 * the viewer when it mounts and whenever its model changes, so the heading can only ever
 * name the model that is loaded. */
import { CATALOGUE_MODELS, catalogueLabel } from '@/lib/catalogue-models';

const FIXTURES = ['coupe', 'suv', 'test_sport_001', 'test_suv_001', 'preview_coupe'] as const;
const MODELS = [...CATALOGUE_MODELS.map((m) => m.id), ...FIXTURES] as const;
export type StudioModelId = (typeof MODELS)[number];

export default function StudioModelChip({
  initial,
  labels,
  suffix,
}: {
  initial: StudioModelId;
  labels: Partial<Record<StudioModelId, string>>;
  suffix: string;
}) {
  const [model, setModel] = useState<StudioModelId>(initial);

  useEffect(() => {
    const onModel = (e: Event) => {
      const id = (e as CustomEvent<{ model?: string }>).detail?.model;
      if (id && (MODELS as readonly string[]).includes(id)) setModel(id as StudioModelId);
    };
    window.addEventListener('gap:model', onModel);
    return () => window.removeEventListener('gap:model', onModel);
  }, []);

  return (
    <span className="studio-chip" data-studio-model={model}>
      {labels[model] ?? catalogueLabel(model)} · {suffix}
    </span>
  );
}
