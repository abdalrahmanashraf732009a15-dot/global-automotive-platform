'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { CatalogueItem } from '@/components/CarsBrowser';
import { VehiclePhoto } from '@/components/VehiclePhoto';
import { vehiclePhoto } from '@/lib/vehicle-photos';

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
}: {
  locale: string;
  items: CatalogueItem[];
  labels: Labels;
}) {
  const [picked, setPicked] = useState<string[]>(items.slice(0, 2).map((i) => i.id));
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

  const rows = labels.fields.map((f) => {
    const values = cars.map((c) => c[f.key] ?? null);
    const differs = new Set(values.map((v) => String(v ?? ''))).size > 1;
    const numbers = values.filter((v): v is number => typeof v === 'number');
    const best =
      HIGHER_IS_BETTER.has(f.key) && numbers.length >= 2 ? Math.max(...numbers) : null;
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
          {cars.length ? (
            <button type="button" className="btn ghost" onClick={() => setPicked([])}>
              {labels.clear}
            </button>
          ) : null}
        </div>
      </div>

      <ul className="cmp-cards">
        {cars.map((c) => (
          <li className="cmp-card" key={c.id}>
            <Link className="cmp-card-media" href={`/${locale}/cars/${c.id}`}>
              <VehiclePhoto
                photo={vehiclePhoto(c.id)}
                alt={`${c.year} ${c.make} ${c.model}`}
                make={c.make}
                model={c.model}
                missingLabel={labels.unavailable}
              />
            </Link>
            <div className="cmp-card-body">
              <p className="cmp-card-badges">
                <span dir="ltr">{c.year}</span>
                {c.bodyStyle ? <span>{c.bodyStyle}</span> : null}
              </p>
              <h2>
                <Link href={`/${locale}/cars/${c.id}`}>
                  <bdi>
                    {c.make} {c.model}
                  </bdi>
                </Link>
              </h2>
              <p className="cmp-card-trim">
                <bdi>{c.trim}</bdi>
              </p>
              <p className="cmp-card-price">
                <small>{labels.price}</small>
                <b>{labels.priceUnavailable}</b>
              </p>
            </div>
            <button
              type="button"
              className="cmp-card-remove"
              onClick={() => remove(c.id)}
              aria-label={`${labels.remove} ${c.make} ${c.model}`}
            >
              <span aria-hidden="true">×</span>
            </button>
          </li>
        ))}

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
            {(['engine', 'dimensions', 'identity'] as const).map((section) => {
              const sectionRows = rows.filter((r) => SECTION_OF[r.key] === section);
              const shown = onlyDiff ? sectionRows.filter((r) => r.differs) : sectionRows;
              if (shown.length === 0) return null;
              return (
                <tbody key={section}>
                  <tr className="cmp-section">
                    <th scope="rowgroup" colSpan={cars.length + 1}>
                      {labels.sections[section]}
                    </th>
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
                    <Link className="btn ghost" href={`/${locale}/cars/${c.id}`}>
                      {labels.garage}
                    </Link>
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
