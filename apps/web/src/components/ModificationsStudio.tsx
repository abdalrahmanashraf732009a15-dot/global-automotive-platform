'use client';

import { useMemo, useState } from 'react';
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

  return (
    <>
      <div className="mods-stage">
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
        <span className="mods-strip-hint">
          {nameOf(part.name)} · {t('dragHint')}
        </span>
      </div>

      {part.options.length === 0 ? (
        <p className="mods-empty">{t('noOptions')}</p>
      ) : (
        <ul className="mods-strip">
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
