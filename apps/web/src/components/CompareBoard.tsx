'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { CatalogueItem } from '@/components/CarsBrowser';
import { VehiclePhoto } from '@/components/VehiclePhoto';
import { ASSET_VEHICLE_RENDERS } from '@/lib/image-display';
import { compareHref, MAX_COMPARE_CARS } from '@/lib/car-actions';
import { garageAddHref } from '@/lib/garage-link';

export type CompareKey =
  | 'year'
  | 'trim'
  | 'bodyStyle'
  | 'bodySubtype'
  | 'segment'
  | 'engineName'
  | 'powerHp'
  | 'powerKw'
  | 'torqueNm'
  | 'displacementCc'
  | 'cylinders'
  | 'fuelType'
  | 'electrification'
  | 'transmission'
  | 'transmissionGears'
  | 'drivetrain'
  | 'zeroToHundred'
  | 'topSpeedKmh'
  | 'seats'
  | 'doors'
  | 'lengthMm'
  | 'widthBodyMm'
  | 'widthWithMirrorsMm'
  | 'heightMm'
  | 'wheelbaseMm';

const SECTION_OF: Record<CompareKey, 'identity' | 'engine' | 'dimensions'> = {
  year: 'identity',
  trim: 'identity',
  bodyStyle: 'identity',
  bodySubtype: 'identity',
  segment: 'identity',
  engineName: 'engine',
  powerHp: 'engine',
  powerKw: 'engine',
  torqueNm: 'engine',
  displacementCc: 'engine',
  cylinders: 'engine',
  fuelType: 'engine',
  electrification: 'engine',
  transmission: 'engine',
  transmissionGears: 'engine',
  drivetrain: 'engine',
  zeroToHundred: 'engine',
  topSpeedKmh: 'engine',
  seats: 'dimensions',
  doors: 'dimensions',
  lengthMm: 'dimensions',
  widthBodyMm: 'dimensions',
  widthWithMirrorsMm: 'dimensions',
  heightMm: 'dimensions',
  wheelbaseMm: 'dimensions',
};

/* The rows where a bigger number is the better one. Only these can carry the
   design's "best" mark; a row like body style has no better and no worse. */
const HIGHER_IS_BETTER = new Set<CompareKey>([
  'powerHp',
  'powerKw',
  'torqueNm',
  'displacementCc',
  'topSpeedKmh',
  'wheelbaseMm',
]);

/* The one row where smaller wins: 0-100 seconds. Marking the largest time
   "best" would praise the slowest car. */
const LOWER_IS_BETTER = new Set<CompareKey>(['zeroToHundred']);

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
  needTwo: string;
  noDifferences: string;
  popular: string;
  share: string;
  print: string;
  copied: string;
  best: string;
  garage: string;
  financed: string;
  actionNote: string;
  financeNote: string;
  garageNote: string;
  garageOpenNote: string;
  highlightHint: string;
  byMaker: string;
  actions: string;
  sections: { identity: string; engine: string; dimensions: string };
  /* Field definitions travel as data, not as functions: this component runs in the
     browser and a server component cannot hand it a closure. */
  fields: { label: string; key: CompareKey }[];
  view: string;
  unavailable: string;
};

const MAX_CARS = MAX_COMPARE_CARS;

/** One catalogue row as the board needs it. The page strips every null field
 *  (and the card-only image/illustrative/widthMm) before the row crosses to
 *  the browser: the whole catalogue travels in this prop, so a key repeated
 *  with a null value on thousands of rows is payload for nothing. An absent
 *  field and a null field mean the same here — the record does not state it —
 *  and every read below already treats both as unstated. */
export type CompareItem = { id: string; make: string; model: string } & Partial<
  Omit<CatalogueItem, 'id' | 'make' | 'model' | 'image' | 'illustrative' | 'widthMm'>
>;

/** A popular pair is only a chip that picks two cars by id; the full rows are
 *  already in `items`, so the pair carries names and ids, not second copies. */
export type PopularPair = {
  a: { id: string; make: string; model: string };
  b: { id: string; make: string; model: string };
};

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
  popular = [],
  rendersDisplayed = false,
  initialPicked = [],
  garageOpen = false,
}: {
  locale: string;
  items: CompareItem[];
  labels: Labels;
  /** Cars the address asked for (`?ids=`), already checked against the
   *  catalogue by the page: the car page's compare button lands here. */
  initialPicked?: string[];
  /** Pairs the catalogue really carries, drawn by the page. An empty list draws no
   *  "popular comparisons" strip rather than an invented pair. */
  popular?: PopularPair[];
  /** Whether the record allows the studio renders (order 027). The page decides it
   *  from the database and hands the board the decision, never the record. */
  rendersDisplayed?: boolean;
  /** Whether the branch-review garage surface is open in this deployment.
   *  Decided on the server; production is hard-closed by the surface flag. */
  garageOpen?: boolean;
}) {
  /* Open on nothing. The page used to open on the first three cars in the catalogue
     order, which made the empty state unreachable: a visitor who had chosen nothing
     was shown three columns they never picked (META-015 v4, T09). The board now
     starts empty and the visitor adds what they want to compare. */
  const [picked, setPicked] = useState<string[]>(() =>
    [...new Set(initialPicked)]
      .filter((id) => items.some((item) => item.id === id))
      .slice(0, MAX_CARS),
  );
  /* A direct visit with no ?ids= must not wipe the catalogue/garage tray:
     seed from the stored tray once, and only write back after that. */
  const seededFromTray = useRef(false);
  useEffect(() => {
    if (seededFromTray.current) return;
    seededFromTray.current = true;
    if (initialPicked?.length) return;
    try {
      const stored = JSON.parse(window.sessionStorage.getItem('vision:compare-tray') ?? '[]');
      const ids = (Array.isArray(stored) ? stored : [])
        .map((entry) => (entry && typeof entry === 'object' ? entry.id : null))
        .filter((id): id is string => typeof id === 'string' && items.some((i) => i.id === id))
        .slice(0, MAX_CARS);
      if (ids.length) setPicked(ids);
    } catch {
      /* storage unavailable: board starts empty as before */
    }
  }, []);
  /* The address carries the selection, so reload, share and the copied link
     all reproduce the board the visitor built. replaceState, not a
     navigation: picking a car must not refetch the catalogue. */
  const traySeedPending = useRef(!initialPicked?.length);
  useEffect(() => {
    /* First write after a direct visit would erase the tray the seed
       effect just read; skip it, the seeded selection writes next. */
    if (traySeedPending.current) {
      traySeedPending.current = false;
      if (!picked.length) return;
    }
    window.history.replaceState(null, '', compareHref(locale, picked));
    /* The catalogue/garage tray (design 10) is the same selection: writing
       it here keeps a removal or addition on this board from leaving a
       stale tray behind on the catalogue. */
    try {
      const entries = picked
        .map((id) => items.find((item) => item.id === id))
        .filter(Boolean)
        .map((item) => ({
          id: item!.id,
          label: [item!.year, item!.make, item!.model, item!.trim].filter(Boolean).join(' '),
          /* Keep the tray thumbnail the catalogue stored: rewriting the
             tray here without it erased the photos on the way back. */
          ...(item!.photo?.src ? { photo: item!.photo.src } : {}),
        }));
      window.sessionStorage.setItem('vision:compare-tray', JSON.stringify(entries));
    } catch {
      /* storage unavailable: the board still works for this page */
    }
  }, [locale, picked, items]);
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  const cars = useMemo(
    () => picked.map((id) => items.find((i) => i.id === id)).filter(Boolean) as CompareItem[],
    [picked, items],
  );
  const rest = items.filter((i) => !picked.includes(i.id));

  /* A shown share link (or copied mark) describes the selection it was
     made from; any change retires it instead of offering a stale link. */
  const retireShare = () => {
    setShareUrl(null);
    setCopied(false);
  };

  const add = (id: string) => {
    if (!id) return;
    retireShare();
    setPicked((p) => (p.includes(id) || p.length >= MAX_CARS ? p : [...p, id]));
  };

  /* A popular pair fills as many of its two slots as there is room for, and never
     replaces a car the visitor already chose. */
  const addPair = (ids: string[]) => {
    retireShare();
    setPicked((p) => {
      const next = [...p];
      for (const id of ids) {
        if (next.length >= MAX_CARS) break;
        if (id && !next.includes(id) && items.some((i) => i.id === id)) next.push(id);
      }
      return next;
    });
  };
  const remove = (id: string) => {
    retireShare();
    setPicked((p) => p.filter((x) => x !== id));
  };

  /* The clear label travelled to this board and was never drawn, so emptying
     the board meant removing cars one by one. Clearing also drops the
     differences-only view and the copied mark: both described a selection
     that no longer exists. The address follows through the effect above. */
  const clear = () => {
    setPicked([]);
    setOnlyDiff(false);
    retireShare();
  };

  const share = async () => {
    const url = `${window.location.origin}${compareHref(locale, picked)}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareUrl(null);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      /* Clipboard refused: show the link itself instead of a dead button. */
      setCopied(false);
      setShareUrl(url);
    }
  };

  const rows = labels.fields
    .filter((f) => cars.some((c) => c[f.key] != null))
    .map((f) => {
      const values = cars.map((c) => c[f.key] ?? null);
      const differs = new Set(values.map((v) => String(v ?? ''))).size > 1;
      const numbers = values.filter((v): v is number => typeof v === 'number');
      const best =
        numbers.length >= 2 && HIGHER_IS_BETTER.has(f.key)
          ? Math.max(...numbers)
          : numbers.length >= 2 && LOWER_IS_BETTER.has(f.key)
            ? Math.min(...numbers)
            : null;
      return { ...f, values, differs, best };
    });

  /* A year and a cylinder count are identifiers, not quantities: they never take a
     thousands separator. */
  const plain = new Set<CompareKey>(['year', 'cylinders', 'transmissionGears', 'seats', 'doors']);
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
            disabled={cars.length < 2}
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
        {cars.length > 0 ? (
          <p className="cmp-count">{labels.selected.replace('{count}', String(cars.length))}</p>
        ) : null}
        <div className="cmp-actions">
          {cars.length > 0 ? <span className="cmp-hint">{labels.upTo}</span> : null}
          {cars.length > 0 ? (
            <button type="button" className="btn ghost" onClick={clear}>
              {labels.clear}
            </button>
          ) : null}
          <button type="button" className="btn ghost" onClick={share} disabled={cars.length === 0}>
            {copied ? labels.copied : labels.share}
          </button>
          {shareUrl ? (
            <input
              type="text"
              readOnly
              dir="ltr"
              value={shareUrl}
              aria-label={labels.share}
              onFocus={(event) => event.currentTarget.select()}
            />
          ) : null}
          <button
            type="button"
            className="btn ghost"
            onClick={() => window.print()}
            disabled={cars.length === 0}
          >
            {labels.print}
          </button>
        </div>
      </div>

      {cars.length === 0 ? <p className="cmp-start">{labels.upTo}</p> : null}

      <ul className="cmp-cards">
        {cars.map((c) => (
          <li className="cmp-card" key={c.id}>
            <Link className="cmp-card-media" href={`/${locale}/cars/${c.id}`}>
              <VehiclePhoto
                assetId={ASSET_VEHICLE_RENDERS}
                displayed={rendersDisplayed}
                photo={c.photo}
                alt={[c.year, c.make, c.model].filter(Boolean).join(' ')}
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
        ))}

        {Array.from({ length: Math.min(3, Math.max(0, MAX_CARS - cars.length)) }).map((_, slot) => (
          <li className="cmp-add" key={`slot-${slot}`}>
            <span className="cmp-add-mark" aria-hidden="true">
              +
            </span>
            <b>{labels.add}</b>
            {cars.length > 0 ? <small>{labels.addHint}</small> : null}
            {rest.length ? (
              <select
                aria-label={`${labels.add} ${slot + 1}`}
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
                    {v.trim ? ` ${v.trim}` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <Link className="btn ghost" href={`/${locale}/cars`}>
                {labels.view}
              </Link>
            )}
          </li>
        ))}
      </ul>

      {cars.length < 2 ? <p className="cmp-needtwo">{labels.needTwo}</p> : null}

      {cars.length === 0 && popular.length ? (
        <div className="cmp-popular">
          <p className="cmp-popular-title">{labels.popular}</p>
          <ul className="cmp-popular-list">
            {popular.map((p) => (
              <li key={`${p.a.id}-${p.b.id}`}>
                <button
                  type="button"
                  className="cmp-chip"
                  onClick={() => addPair([p.a.id, p.b.id])}
                >
                  <bdi>
                    {p.a.make} {p.a.model}
                  </bdi>{' '}
                  <span aria-hidden="true">+</span>{' '}
                  <bdi>
                    {p.b.make} {p.b.model}
                  </bdi>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {cars.length === 0 && rest.length === 0 ? (
        <p className="cmp-empty">{labels.empty}</p>
      ) : cars.length === 0 ? null : (
        <div className="cmp-tablewrap">
          {/* Differences-only over cars that agree on every shown row used to
              leave a table of section-less actions with no explanation. */}
          {onlyDiff && rows.length > 0 && !rows.some((r) => r.differs) ? (
            <p className="cmp-empty" role="status">
              {labels.noDifferences}
            </p>
          ) : null}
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
            {/* Identity first: the page always handed the board its label and
                its year/trim/body fields, and the section list never named
                it, so those rows were built and then dropped. */}
            {(['identity', 'engine', 'dimensions'] as const).map((section) => {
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
                        {section === 'identity' ? (
                          <path
                            d="M2.5 3.5h11v9h-11zM5 6.5h3M5 9.5h6"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ) : section === 'engine' ? (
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
                    {garageOpen ? (
                      <Link className="btn ghost" href={garageAddHref(locale, c)}>
                        {labels.garage}
                      </Link>
                    ) : null}
                    {/* Finance stays closed: no prices, rates or instalments
                        exist to compare until a verified source and a
                        separate decision open it. The reason is visible
                        text, not only a hover title. */}
                    <p className="cmp-action-note">
                      {garageOpen ? labels.garageOpenNote : labels.garageNote}
                    </p>
                    <p className="cmp-action-note">{labels.financeNote}</p>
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
