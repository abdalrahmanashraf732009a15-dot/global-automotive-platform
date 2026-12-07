'use client';
import { useEffect, useState } from 'react';
import type { CameraPresetList } from '@/lib/api';
import PresetButtons from './PresetButtons';

type Labels = {
  title: string;
  interior: string;
  exterior: string;
  none: string;
  loading: string;
  codes: Record<string, string>;
};

/** ?model= as it is right now. Read after mount, never during the prerender. */
function readModel(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('model');
}

/**
 * The named camera views for the model in ?model=.
 *
 * The studio page reads ?model= here rather than on the server, so the page itself has
 * no dynamic input and prerenders. A prerendered page keeps its <title> and
 * <meta name="description"> in <head>; a dynamically rendered one has them streamed
 * into <body>, where Lighthouse's meta-description audit and HTML-limited bots do not
 * see them (the Arabic studio pages scored 0.92 for exactly that).
 *
 * Three states, and the pre-hydration one is neutral: nothing is claimed about the
 * model until the query string has actually been read. With no ?model= the row is
 * simply absent, which is what the page showed before this change.
 */
export default function StudioPresetsFromParams({ labels }: { labels: Labels }) {
  const [model, setModel] = useState<string | null>(null);
  /* undefined means "asked, no answer yet"; null means "the API has nothing for it". */
  const [presets, setPresets] = useState<CameraPresetList | null | undefined>(undefined);

  useEffect(() => {
    setModel(readModel());
  }, []);

  useEffect(() => {
    if (!model) return;
    let alive = true;
    setPresets(undefined);
    fetch(`/api/studio/models/${encodeURIComponent(model)}/camera-presets`)
      .then((r) => (r.ok ? (r.json() as Promise<CameraPresetList>) : null))
      .then((body) => {
        if (alive) setPresets(body);
      })
      .catch(() => {
        if (alive) setPresets(null);
      });
    return () => {
      alive = false;
    };
  }, [model]);

  if (!model) return null;

  if (presets === undefined) {
    return (
      <section className="presets" data-presets="loading">
        <h2>{labels.title}</h2>
        <p className="note" role="status">
          {labels.loading}
        </p>
      </section>
    );
  }

  if (presets === null) {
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
