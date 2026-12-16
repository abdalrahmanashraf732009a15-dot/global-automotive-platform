'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { CatalogueItem } from '@/components/CarsBrowser';
import { VehiclePhoto } from '@/components/VehiclePhoto';
import { vehiclePhoto } from '@/lib/vehicle-photos';
import { isDisplayed, NO_DISPLAY_STATE, type DisplayState } from '@/lib/image-display';

export type CompareKey =
  | 'year'
  | 'trim'
  | 'bodyStyle'
  | 'powerHp'
  | 'torqueNm'
  | 'displacementCc'
  | 'cylinders'
  | 'lengthMm'
  | 'widthMm'
  | 'heightMm'
  | 'wheelbaseMm';

const SECTION_OF: Record<CompareKey, 'identity' | 'engine' | 'dimensions'> = {
  year: 'identity',
  trim: 'identity',
  bodyStyle: 'identity',
  powerHp: 'engine',
  torqueNm: 'engine',
  displacementCc: 'engine',
  cylinders: 'engine',
  lengthMm: 'dimensions',
  widthMm: 'dimensions',
  heightMm: 'dimensions',
  wheelbaseMm: 'dimensions',
};

/* The rows where a bigger number is the better one. Only these can carry the
   design's "best" mark; a row like body style has no better and no worse. */
const HIGHER_IS_BETTER = new Set<CompareKey>([
  'powerHp',
  'torqueNm',
  'displacementCc',
  'wheelbaseMm',
]);

type Labels = {
  /* A template with {count} in it: a function cannot cross into the browser. */
  selected: string;
  highlight: string;
  clear: string;
  empty: string;
  add: string;
  addHint: string;
  remove: string;
  upTo: string;
  share: string;
  print: string;
  copied: string;
  best: string;
  price: string;
  priceUnavailable: string;
  garage: string;
  financed: string;
  actionNote: string;
  highlightHint: string;
  byMaker: string;
  priceOnRequest: string;
  actions: string;
  sections: { identity: string; engine: string; dimensions: string };
  /* Field definitions travel as data, not as functions: this component runs in the
     browser and a server component cannot hand it a closure. */
  fields: { label: string; key: CompareKey }[];
  view: string;
  unavailable: string;
};

const MAX_CARS = 4;

/** Compare board, laid out like the reference screen: a card per chosen car with an
 *  empty slot to add one, then one table under it.
 *
 *  "Highlight differences" marks the rows where the chosen cars disagree, and a
 *  numeric row carries the "best" mark on its highest value. A value the catalogue
 *  does not carry is printed as the unavailable text, never as a zero. */
export function CompareBoard({
  locale,
  items,
  labels,
  display = NO_DISPLAY_STATE,
}: {
  locale: string;
  items: CatalogueItem[];
  labels: Labels;
  /** The display state the page read from the database (order 027). */
  display?: DisplayState;
}) {
  /* Open on the cars that carry a published price: the catalogue's own order
     starts with rows that have none, and three "price unavailable" columns make
     the page look empty before a visitor has done anything. */
  const [picked, setPicked] = useState<string[]>(() => {
    const priced = items.filter((i) => i.price && !i.price.muted);
    const pool = priced.length >= 3 ? priced : items;
    return pool.slice(0, 3).map((i) => i.id);
  });
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [copied, setCopied] = useState(false);

  const cars = useMemo(
    () => picked.map((id) => items.find((i) => i.id === id)).filter(Boolean) as CatalogueItem[],
    [picked, items],
  );
  const rest = items.filter((i) => !picked.includes(i.id));

  const add = (id: string) => {
    if (!id) return;
    setPicked((p) => (p.includes(id) || p.length >= MAX_CARS ? p : [...p, id]));
  };
  const remove = (id: string) => setPicked((p) => p.filter((x) => x !== id));

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  const rows = labels.fields
    .filter((f) => cars.some((c) => c[f.key] != null))
    .map((f) => {
      const values = cars.map((c) => c[f.key] ?? null);
      const differs = new Set(values.map((v) => String(v ?? ''))).size > 1;
      const numbers = values.filter((v): v is number => typeof v === 'number');
      const best = HIGHER_IS_BETTER.has(f.key) && numbers.length >= 2 ? Math.max(...numbers) : null;
      return { ...f, values, differs, best };
    });

  /* A year and a cylinder count are identifiers, not quantities: they never take a
     thousands separator. */
  const plain = new Set<CompareKey>(['year', 'cylinders']);
  const format = (key: CompareKey, val: string | number | null | undefined) => {
    if (val === null || val === undefined || val === '') return null;
    return typeof val === 'number' && !plain.has(key) ? val.toLocaleString('en-US') : String(val);
  };

  return (
    <div className="cmp">
      <div className="cmp-bar">
        <label className="cmp-toggle">
          <input
            type="checkbox"
            checked={onlyDiff}
            onChange={(e) => setOnlyDiff(e.target.checked)}
          />
          <span>{labels.highlight}</span>
          <svg
            className="cmp-help"
            viewBox="0 0 16 16"
            width="16"
            height="16"
            aria-hidden="true"
            focusable="false"
          >
            <title>{labels.highlightHint}</title>
            <circle cx="8" cy="8" r="6.4" fill="none" stroke="currentColor" strokeWidth="1.2" />
            <path
              d="M6.3 6.1a1.8 1.8 0 1 1 2.2 1.75c-.35.1-.5.35-.5.7v.35"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <circle cx="8" cy="11.3" r="0.7" fill="currentColor" />
          </svg>
        </label>
        <p className="cmp-count">{labels.selected.replace('{count}', String(cars.length))}</p>
        <div className="cmp-actions">
          <span className="cmp-hint">{labels.upTo}</span>
          <button type="button" className="btn ghost" onClick={share}>
            {copied ? labels.copied : labels.share}
          </button>
          <button type="button" className="btn ghost" onClick={() => window.print()}>
            {labels.print}
          </button>
        </div>
      </div>

      <ul className="cmp-cards">
        {cars.map((c) => {
          const cmpPhoto = c.photo ?? vehiclePhoto(c, display);
          return (
            <li className="cmp-card" key={c.id}>
              <Link className="cmp-card-media" href={`/${locale}/cars/${c.id}`}>
                <VehiclePhoto
                  assetId={cmpPhoto?.assetId}
                  displayed={cmpPhoto ? isDisplayed(display, cmpPhoto.assetId) : false}
                  photo={cmpPhoto}
                  alt={`${c.year} ${c.make} ${c.model}`}
                  make={c.make}
                  model={c.model}
                  missingLabel={labels.unavailable}
                />
              </Link>
              {c.bodyStyle ? (
                <p className="vc-strip">
                  <svg
                    className="vc-strip-icon"
                    viewBox="0 0 16 16"
                    width="16"
                    height="16"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path
                      d="M2 10.5 4.4 5.6A2 2 0 0 1 6.2 4.4h3.6a2 2 0 0 1 1.8 1.2L14 10.5M2.6 10.4h10.8v2.2a.6.6 0 0 1-.6.6H3.2a.6.6 0 0 1-.6-.6zM4.4 13.2v1.2M11.6 13.2v1.2"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>{c.bodyStyle}</span>
                </p>
              ) : null}
              <div className="cmp-card-body">
                <h2>
                  <Link href={`/${locale}/cars/${c.id}`}>
                    <bdi>
                      {c.make} {c.model}
                    </bdi>
                  </Link>
                </h2>
                <p className="cmp-card-trim">
                  <bdi>
                    {c.year
                      ? `${labels.byMaker.replace('{make}', c.make)} ${c.year}`
                      : labels.byMaker.replace('{make}', c.make).replace(/,\s*$/, '')}
                  </bdi>
                </p>
                <p className="cmp-card-price">
                  <b>
                    {c.price == null
                      ? labels.priceUnavailable
                      : c.price.muted
                        ? labels.priceOnRequest
                        : c.price.text}
                  </b>
                </p>
                <Link className="btn primary cmp-card-cta" href={`/${locale}/cars/${c.id}`}>
                  {labels.view}
                </Link>
                <button
                  type="button"
                  className="cmp-card-remove"
                  onClick={() => remove(c.id)}
                  aria-label={`${labels.remove} ${c.make} ${c.model}`}
                >
                  {labels.remove}
                </button>
              </div>
            </li>
          );
        })}

        {cars.length < MAX_CARS ? (
          <li className="cmp-add">
            <span className="cmp-add-mark" aria-hidden="true">
              +
            </span>
            <b>{labels.add}</b>
            <small>{labels.addHint}</small>
            {rest.length ? (
              <select
                aria-label={labels.add}
                value=""
                onChange={(e) => {
                  add(e.target.value);
                  e.target.value = '';
                }}
              >
                <option value="">{labels.add}</option>
                {rest.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.year} {v.make} {v.model}
                  </option>
                ))}
              </select>
            ) : (
              <Link className="btn ghost" href={`/${locale}/cars`}>
                {labels.view}
              </Link>
            )}
          </li>
        ) : null}
      </ul>

      {cars.length === 0 ? (
        <p className="cmp-empty">{labels.empty}</p>
      ) : (
        <div className="cmp-tablewrap">
          <table className="cmp-table">
            <colgroup>
              <col className="cmp-col-label" />
              {cars.map((c) => (
                <col key={c.id} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th scope="col" />
                {cars.map((c) => (
                  <th scope="col" key={c.id}>
                    <b>
                      <bdi>
                        {c.make} {c.model}
                      </bdi>
                    </b>
                    <Link href={`/${locale}/cars/${c.id}`}>{labels.view}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            {(['engine', 'dimensions'] as const).map((section) => {
              const sectionRows = rows.filter((r) => SECTION_OF[r.key] === section);
              const shown = onlyDiff ? sectionRows.filter((r) => r.differs) : sectionRows;
              if (shown.length === 0) return null;
              return (
                <tbody key={section}>
                  <tr className="cmp-section">
                    <td colSpan={cars.length + 1}>
                      <svg
                        className="cmp-section-icon"
                        viewBox="0 0 16 16"
                        width="16"
                        height="16"
                        aria-hidden="true"
                        focusable="false"
                      >
                        {section === 'engine' ? (
                          <path
                            d="M8.8 1.5 3.4 9h3.3l-.9 5.5L11.6 7H8.3z"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.2"
                            strokeLinejoin="round"
                          />
                        ) : (
                          <path
                            d="M2 5.2h12v2.1H2zM2 10.4h12v2.1H2zM5.2 2v2.6M10.8 2v2.6M5.2 12.6V15M10.8 12.6V15"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.2"
                            strokeLinecap="round"
                          />
                        )}
                      </svg>
                      {labels.sections[section]}
                    </td>
                  </tr>
                  {shown.map((r) => (
                    <tr key={r.key} className={r.differs ? 'differs' : undefined}>
                      <th scope="row">{r.label}</th>
                      {r.values.map((val, i) => {
                        const text = format(r.key, val);
                        return (
                          <td key={i}>
                            {text === null ? (
                              <span className="cmp-na">{labels.unavailable}</span>
                            ) : (
                              <span className="cmp-val" dir="ltr">
                                {text}
                                {r.best !== null && val === r.best ? (
                                  <em className="cmp-best">{labels.best}</em>
                                ) : null}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              );
            })}
            <tfoot>
              <tr>
                <th scope="row">{labels.actions}</th>
                {cars.map((c) => (
                  <td key={c.id}>
                    <button type="button" className="btn ghost" disabled title={labels.actionNote}>
                      {labels.garage}
                    </button>
                    <button type="button" className="btn ghost" disabled title={labels.actionNote}>
                      {labels.financed}
                    </button>
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
