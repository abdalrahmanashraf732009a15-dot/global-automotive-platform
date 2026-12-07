import { getTranslations, setRequestLocale } from 'next-intl/server';
import MeasureRunner from '@/components/MeasureRunner';
import SwRegister from '@/components/SwRegister';
import PageShell from '@/components/PageShell';

// Deliberately not linked in the nav: this is the owner's measurement tool.
// No reference drawing covers this page, so it is designed in the site's own
// language: the dark band with the build it was made from, the framed tool on
// the start side, and a short honest note on what the tool reads and keeps.
export default async function StudioMeasure({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('studioMeasure');
  const chips = t.raw('heroChips') as string[];
  const notes = t.raw('asideItems') as string[];
  return (
    <PageShell>
      <section className="msr-hero">
        {/* The head this page was built from, so a screenshot of it proves itself. */}
        <p className="msr-kicker">
          {t('buildLabel')}{' '}
          <code dir="ltr" data-build-sha>
            {process.env.NEXT_PUBLIC_GAP_BUILD_SHA ?? 'unknown'}
          </code>
        </p>
        <h1>{t('title')}</h1>
        <ul className="msr-chips">
          {chips.map((chip) => (
            <li key={chip}>{chip}</li>
          ))}
        </ul>
      </section>

      <div className="msr-grid">
        <section className="msr-panel">
          <h2>{t('toolTitle')}</h2>
          <SwRegister />
          <MeasureRunner
            labels={{
              title: t('title'),
              intro: t('intro'),
              running: t.raw('running'),
              done: t('done'),
              summaryTitle: t('summaryTitle'),
              copyJson: t('copyJson'),
              copied: t('copied'),
              line: t.raw('line'),
              deviceTitle: t('deviceTitle'),
              gpu: t('gpu'),
              dpr: t('dpr'),
              screen: t('screen'),
              battery: t('battery'),
              offlineNote: t('offlineNote'),
              lodNames: [t('lodHigh'), t('lodMedium'), t('lodLow')],
              webglUnavailable: t('webglUnavailable'),
              diagNoWebgl: t('diagNoWebgl'),
              diagRuntime: t('diagRuntime'),
              diagWebgl2: t('diagWebgl2'),
              diagWebgl: t('diagWebgl'),
              diagRenderer: t('diagRenderer'),
              diagVendor: t('diagVendor'),
              diagError: t('diagError'),
              diagDevice: t('diagDevice'),
              diagUa: t('diagUa'),
              diagScreen: t('diagScreen'),
              diagYes: t('diagYes'),
              diagNo: t('diagNo'),
              diagRetry: t('diagRetry'),
              buildLabel: t('buildLabel'),
              start: t('start'),
              preTitle: t('preTitle'),
            }}
          />
        </section>

        <aside className="msr-aside">
          <h2>{t('asideTitle')}</h2>
          <ol>
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ol>
          <p className="msr-aside-note">{t('asideNote')}</p>
        </aside>
      </div>
    </PageShell>
  );
}
