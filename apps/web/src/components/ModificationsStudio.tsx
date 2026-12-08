'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { PARTS, type PartId } from '@/lib/modifications';

/* The modifications page: five parts, each with its own options, and one preview.
 *
 * Choosing a part switches the strip; choosing an option marks it and writes the
 * choice into the preview's chip. State lives here and nowhere else, so the page
 * needs no backend to work. */
export interface StudioCredit {
  author: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
}

export default function ModificationsStudio({
  locale,
  credit,
}: {
  locale: string;
  credit?: StudioCredit;
}) {
  const t = useTranslations('mods');
  const [partId, setPartId] = useState<PartId>(PARTS[0].id);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const part = useMemo(() => PARTS.find((p) => p.id === partId) ?? PARTS[0], [partId]);
  const selected = part.options.find((o) => o.id === chosen[part.id]);
  const nameOf = (p: { ar: string; en: string }) => (locale === 'ar' ? p.ar : p.en);

  /* The strip scrolls sideways, and the arrows beside the hint move it one screen
   * at a time. They are the same two circles the reference design puts there; they
   * do something now instead of only looking like they would. An arrow goes quiet
   * when there is nothing further that way, so a click is never a no-op. */
  const stripRef = useRef<HTMLUListElement>(null);
  const rtl = locale === 'ar';
  const [edges, setEdges] = useState({ back: false, next: false });

  const measure = useCallback(() => {
    const el = stripRef.current;
    if (!el) return;
    const span = el.scrollWidth - el.clientWidth;
    if (span <= 1) {
      setEdges({ back: false, next: false });
      return;
    }
    /* In a right-to-left strip the browser reports scrollLeft as 0 at the start
     * edge and negative from there, so the distance travelled is its magnitude. */
    const at = rtl ? -el.scrollLeft : el.scrollLeft;
    setEdges({ back: at > 2, next: at < span - 2 });
  }, [rtl]);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure, partId]);

  const page = (way: 1 | -1) => {
    const el = stripRef.current;
    if (!el) return;
    const step = Math.max(220, Math.round(el.clientWidth * 0.8));
    el.scrollBy({ left: (rtl ? -1 : 1) * way * step, behavior: 'smooth' });
  };

  return (
    <>
      <div className="mods-stage">
        <span className="mods-stage-empty">{t('noPhotoYet')}</span>
        <span className="mods-sel">
          {nameOf(part.name)}
          {selected ? `: ${nameOf(selected.name)}` : ''}
        </span>
      </div>

      <div className="mods-tabs" role="tablist" aria-label={t('parts')}>
        {PARTS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={p.id === part.id}
            className="mods-tab"
            data-on={p.id === part.id ? 'true' : undefined}
            onClick={() => setPartId(p.id)}
          >
            {nameOf(p.name)}
          </button>
        ))}
      </div>

      <div className="mods-strip-head">
        <div className="mods-strip-arrows" dir="ltr">
          <button
            type="button"
            className="mods-strip-arrow"
            aria-label={t('prevOptions')}
            disabled={!edges.back}
            onClick={() => page(-1)}
          >
            {rtl ? '›' : '‹'}
          </button>
          <button
            type="button"
            className="mods-strip-arrow"
            aria-label={t('nextOptions')}
            disabled={!edges.next}
            onClick={() => page(1)}
          >
            {rtl ? '‹' : '›'}
          </button>
        </div>
        <span className="mods-strip-hint">
          {nameOf(part.name)} · {t('dragHint')}
        </span>
      </div>

      {part.options.length === 0 ? (
        <p className="mods-empty">{t('noOptions')}</p>
      ) : (
        <ul className="mods-strip" ref={stripRef} onScroll={measure}>
          {part.options.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="mods-tile"
                data-on={o.id === chosen[part.id] ? 'true' : undefined}
                onClick={() => setChosen((prev) => ({ ...prev, [part.id]: o.id }))}
              >
                {/* No wheel photograph exists in the repository, so the tile shows the
                    finish colour and the shape of the wheel in words. Two options can
                    be told apart without a picture standing in for one. */}
                <span
                  className="mods-tile-im"
                  style={o.swatch ? { background: o.swatch } : undefined}
                  data-empty={o.swatch ? undefined : 'true'}
                >
                  {o.swatch ? null : t('noPhotoYet')}
                </span>
                <b>{nameOf(o.name)}</b>
                <small>{nameOf(o.finish)}</small>
                {o.detail ? <span className="mods-tile-detail">{nameOf(o.detail)}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}

      {credit ? (
        <p className="mods-credit">
          {t('photoCredit', { author: credit.author, license: credit.license })}{' '}
          <a href={credit.licenseUrl} target="_blank" rel="noreferrer noopener">
            {credit.license}
          </a>{' '}
          <a href={credit.sourceUrl} target="_blank" rel="noreferrer noopener">
            {t('sourceLink')}
          </a>
        </p>
      ) : null}
      {/* The caption says what the picture is. It used to say the model was generic,
          which contradicted the catalogue car in the photograph. */}
      {part.id === 'wheels' ? <p className="mods-note">{t('noWheelPhoto')}</p> : null}
      <p className="mods-hint">{t('stageCaption')}</p>
    </>
  );
}
