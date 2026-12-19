import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import StudioLaunch from '@/components/StudioLaunch';
import type { StudioViewerLabels } from '@/components/StudioViewer';
import { catalogueCard, catalogueCards } from '@/lib/catalogue';

/**
 * The catalogue configurator: the same viewer the studio uses, opened on a car from
 * the asset manifest (?model=<id>) instead of the built-in test vehicles.
 *
 * The design page at /studio is the owner's static screen; this route is the working
 * one, so a catalogue card can link straight to a car that loads, paints and measures.
 * Labels are the English set the viewer expects; the design page keeps its own copy.
 */

const LABELS = {
  model: 'Model',
  lod: 'LOD',
  coupe: 'Coupé',
  suv: 'SUV',
  testSport: 'Test sports car',
  testSuv: 'Test SUV',
  loading: 'Loading',
  stats: 'Stats',
  paint: 'Paint',
  paints: {
    red: 'Red',
    blue: 'Blue',
    yellow: 'Yellow',
    green: 'Green',
    silver: 'Silver',
    matte: 'Matte black',
  },
  wheels: 'Wheels',
  wheelOriginal: 'Original',
  wheelAero: 'Aero',
  wheelSpoke: 'Spoke',
  env: 'Environment',
  envStudio: 'Studio',
  envOutdoor: 'Outdoor',
  quality: 'Quality',
  qAuto: 'Auto',
  qLow: 'Low',
  qMedium: 'Medium',
  qHigh: 'High',
  lodAuto: 'Auto',
  active: 'Active',
  measureTitle: 'Measure',
  copyJson: 'Copy JSON',
  copyRow: 'Copy row',
  copied: 'Copied',
  measuring: 'Measuring',
  canvasHint: 'Drag to orbit, scroll to zoom.',
  loadFailed: 'The model could not be loaded.',
  envFailed: 'The environment map failed; the car still renders.',
  noInterior: 'This model has no interior geometry.',
  webglUnavailable: 'WebGL is not available in this browser.',
  contextLost: 'The 3D context was lost.',
  presetCodes: { front: 'Front', threeQuarter: '3/4', side: 'Side', rear: 'Rear', top: 'Top' },
  storedPresets: false,
  viewerLabel: '3D model viewer',
  loadingStage: 'Loading the model…',
  detail: 'Detail',
  retry: 'Try again',
};

const LAUNCH = {
  title: '3D configurator',
  intro: 'Open the viewer to rotate the car, change paint and switch LODs.',
  cta: 'Open the 3D viewer',
  hint: 'The model streams from the catalogue dataset.',
  back: 'Close the viewer',
  viewerLabel: '3D model viewer',
  posterAlt: 'Studio stage',
  webglFallback: 'This browser cannot open the 3D viewer.',
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  await params;
  return { title: '3D configurator', robots: { index: false, follow: false } };
}

export default async function Studio3DPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ model?: string }>;
}) {
  const { locale } = await params;
  const { model } = await searchParams;
  setRequestLocale(locale);
  /* Resolved on the server so the first paint is about the requested car: the launch
     control and the poster belong to the generic coupe, and a visitor who arrived from
     a catalogue card asked for a specific one. */
  const requested = catalogueCard(model);
  const models = catalogueCards().map((c) => ({ id: c.id, name: c.name, render: c.render }));
  return (
    <div className="studio-dark">
      <main className="wrap" style={{ padding: '16px 0 48px' }}>
        <StudioLaunch
          labels={LAUNCH}
          viewerLabels={LABELS as StudioViewerLabels}
          models={models}
          initialModel={requested?.id}
        />
      </main>
    </div>
  );
}
