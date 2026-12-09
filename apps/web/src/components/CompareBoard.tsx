'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { CatalogueItem } from '@/components/CarsBrowser';

export type CompareKey =
  | 'year'
  | 'trim'
  | 'bodyStyle'
  | 'powerHp'
  | 'torqueNm'
  | 'displacementCc'
  | 'lengthMm'
  | 'widthMm'
  | 'heightMm';

const SECTION_OF: Record<CompareKey, 'identity' | 'engine' | 'dimensions'> = {
  year: 'identity',
  trim: 'identity',
  bodyStyle: 'identity',
  powerHp: 'engine',
  torqueNm: 'engine',
  displacementCc: 'engine',
  lengthMm: 'dimensions',
  widthMm: 'dimensions',
  heightMm: 'dimensions',
};

type Labels = {
  pick: string;
  /* A template with {count} in it: a function cannot cross into the browser. */
  selected: string;
  highlight: string;
  clear: string;
  empty: string;
  sections: { identity: string; engine: string; dimensions: string };
  /* Field definitions travel as data, not as functions: this component runs in the
     browser and a server component cannot hand it a closure. */
  fields: { label: string; key: CompareKey }[];
  view: string;
  unavailable: string;
};

/** Compare board: pick cars from the catalogue, then read one table.
 *
 *  "Highlight differences" marks the rows where the selected cars disagree, which is
 *  what the reference design's compare screen does. A value the catalogue does not
 *  carry is printed as the unavailable text, never as a zero. */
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

  const cars = useMemo(
    () => picked.map((id) => items.find((i) => i.id === id)).filter(Boolean) as CatalogueItem[],
    [picked, items],
  );

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 4 ? p : [...p, id]));

  const rows = labels.fields.map((f) => {
    const values = cars.map((c) => c[f.key] ?? null);
    const differs = new Set(values.map((v) => String(v ?? ''))).size > 1;
    return { ...f, values, differs };
  });

  return (
    <div className="cmp">
      <section aria-labelledby="cmp-pick">
        <h2 id="cmp-pick">{labels.pick}</h2>
        <ul className="cmp-pick">
          {items.map((v) => (
            <li key={v.id}>
              <label className={picked.includes(v.id) ? 'on' : ''}>
                <input
                  type="checkbox"
                  checked={picked.includes(v.id)}
                  onChange={() => toggle(v.id)}
                />
                <span>
                  <b>
                    <bdi>
                      {v.make} {v.model}
                    </bdi>
                  </b>
                  <small dir="ltr">{v.year}</small>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      <div className="cmp-bar">
        <p>{labels.selected.replace('{count}', String(cars.length))}</p>
        <label className="cmp-toggle">
          <input
            type="checkbox"
            checked={onlyDiff}
            onChange={(e) => setOnlyDiff(e.target.checked)}
          />
          <span>{labels.highlight}</span>
        </label>
        <button type="button" className="btn ghost" onClick={() => setPicked([])}>
          {labels.clear}
        </button>
      </div>

      {cars.length === 0 ? (
        <p className="cmp-empty">{labels.empty}</p>
      ) : (
        <div className="cmp-tablewrap">
          <table className="cmp-table">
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
            {(['identity', 'engine', 'dimensions'] as const).map((section) => {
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
                      {r.values.map((val, i) => (
                        <td key={i} dir="ltr">
                          {val === null || val === undefined || val === ''
                            ? labels.unavailable
                            : String(val)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              );
            })}
          </table>
        </div>
      )}
    </div>
  );
}
