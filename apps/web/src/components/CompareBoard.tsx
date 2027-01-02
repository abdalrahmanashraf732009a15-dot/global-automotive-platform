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
  detailsLoading: string;
  detailsError: string;
  detailsRetry: string;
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
  summary: string;
  summaryBody: string;
  summaryOne: string;
  addSearch: string;
  addNoMatch: string;
  sharePrintNote: string;
  viewCatalogue: string;
};

const MAX_CARS = MAX_COMPARE_CARS;

/** One picked car's details as the board needs them: built on the server by
 *  lib/compare-item (the page for its initial selection, the details
 *  endpoint for a later pick) with null fields and the card-only
 *  image/illustrative/widthMm stripped. An absent field and a null field mean
 *  the same here — the record does not state it. */
export type CompareItem = { id: string; make: string; model: string } & Partial<
  Omit<CatalogueItem, 'id' | 'make' | 'model' | 'image' | 'illustrative' | 'widthMm'>
>;

/** One picker row: all the board needs to offer a car. The full figures are
 *  fetched on pick, so the whole catalogue no longer crosses to the browser.
 *  bodyStyle/engineName ride along only on rows whose year/make/model/trim
 *  read identically to another row, to tell those options apart. */
export type ComparePickerItem = {
  id: string;
  year: number | null;
  make: string;
  model: string;
  trim: string | null;
  bodyStyle?: string;
  engineName?: string;
};

/** A popular pair is only a chip that picks two cars by id; each car's
 *  details are fetched when the pair is picked. */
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
/** One empty slot: a search over the picker rows the board already holds,
 *  so adding the fourth car is typing its name, not scrolling a catalogue-
 *  long select. Choosing a row is the only action; no match says so. */
function AddSlot({
  slot,
  rest,
  pickerLabels,
  labels,
  showHint,
  locale,
  onAdd,
}: {
  slot: number;
  rest: ComparePickerItem[];
  pickerLabels: Map<string, string>;
  labels: Labels;
  showHint: boolean;
  locale: string;
  onAdd: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? rest
        .filter((item) => (pickerLabels.get(item.id) ?? '').toLowerCase().includes(needle))
        .slice(0, 8)
    : [];
  return (
    <li className="cmp-add">
      <span className="cmp-add-mark" aria-hidden="true">
        +
      </span>
      <b>{labels.add}</b>
      {showHint ? <small>{labels.addHint}</small> : null}
      {rest.length ? (
        <>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={labels.addSearch}
            aria-label={`${labels.add} ${slot + 1}: ${labels.addSearch}`}
            dir="auto"
          />
          {needle ? (
            matches.length ? (
              <ul className="cmp-add-results">
                {matches.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => onAdd(item.id)}>
                      <bdi>{pickerLabels.get(item.id)}</bdi>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cmp-add-nomatch" role="status">
                {labels.addNoMatch}
              </p>
            )
          ) : null}
        </>
      ) : (
        <Link className="btn ghost" href={`/${locale}/cars`}>
          {labels.viewCatalogue}
        </Link>
      )}
    </li>
  );
}

export function CompareBoard({
  locale,
  picker,
  initialItems = [],
  labels,
  popular = [],
  rendersDisplayed = false,
  initialPicked = [],
  hasInitialIds = false,
  garageOpen = false,
}: {
  locale: string;
  picker: ComparePickerItem[];
  /** Details the page already rendered for the address's cars, seeding the
   *  board's details map so those slots never refetch. */
  initialItems?: CompareItem[];
  labels: Labels;
  /** Cars the address asked for (`?ids=`), already checked against the
   *  catalogue by the page: the car page's compare button lands here. */
  initialPicked?: string[];
  /** Whether the address carried `?ids=` at all, even if every id was dead:
   *  that selection — including an empty one — is the visitor's, and the
   *  stored tray must not seed over it. */
  hasInitialIds?: boolean;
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
  const pickerById = useMemo(() => new Map(picker.map((item) => [item.id, item])), [picker]);
  /* Open on nothing. The page used to open on the first three cars in the catalogue
     order, which made the empty state unreachable: a visitor who had chosen nothing
     was shown three columns they never picked (META-015 v4, T09). The board now
     starts empty and the visitor adds what they want to compare. */
  const [picked, setPicked] = useState<string[]>(() =>
    [...new Set(initialPicked)].filter((id) => pickerById.has(id)).slice(0, MAX_CARS),
  );
  /* Details by id, seeded with what the page rendered and kept for the whole
     session (also in session storage, so leaving and returning does not
     refetch): removing and re-adding a car is instant, and only a car whose
     details are truly absent is ever requested. */
  const [details, setDetails] = useState<Record<string, CompareItem>>(() =>
    Object.fromEntries(initialItems.map((item) => [item.id, item])),
  );
  const [loadingIds, setLoadingIds] = useState<ReadonlySet<string>>(new Set());
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(new Set());
  const detailsRef = useRef(details);
  detailsRef.current = details;
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  /* One generation per id, bumped when its slot is removed or re-picked: a
     response that arrives for an older generation is ignored, so a slow
     answer cannot resurrect a car the visitor already took off the board
     or overwrite a newer pick of the same slot. */
  const generationRef = useRef(new Map<string, number>());
  const inFlightRef = useRef(new Map<string, number>());

  const cacheKey = (id: string) => `vision:compare-details:${locale}:${id}`;
  const readSessionCache = (id: string): CompareItem | null => {
    try {
      const raw = window.sessionStorage.getItem(cacheKey(id));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CompareItem;
      return parsed && parsed.id === id && typeof parsed.make === 'string' ? parsed : null;
    } catch {
      return null;
    }
  };

  /* Fetch only the picked cars whose details are missing — one request for
     the batch, never a refetch of a car already on the board. */
  const fetchMissing = (ids: string[]) => {
    const wanted = ids.filter((id) => !detailsRef.current[id] && !inFlightRef.current.has(id));
    if (!wanted.length) return;
    const generations = new Map(wanted.map((id) => [id, generationRef.current.get(id) ?? 0]));
    for (const id of wanted) inFlightRef.current.set(id, generations.get(id)!);
    setLoadingIds((prev) => new Set([...prev, ...wanted]));
    setFailedIds((prev) => {
      const next = new Set(prev);
      for (const id of wanted) next.delete(id);
      return next;
    });
    const stillWanted = (id: string) =>
      (generationRef.current.get(id) ?? 0) === generations.get(id) &&
      pickedRef.current.includes(id);
    const settle = (apply: (id: string) => void) => {
      for (const id of wanted) {
        if (inFlightRef.current.get(id) === generations.get(id)) inFlightRef.current.delete(id);
        if (stillWanted(id)) apply(id);
      }
      setLoadingIds((prev) => {
        const next = new Set(prev);
        for (const id of wanted) {
          if ((generationRef.current.get(id) ?? 0) === generations.get(id)) next.delete(id);
        }
        return next;
      });
    };
    fetch(
      `/api/compare/details?locale=${encodeURIComponent(locale === 'ar' ? 'ar' : 'en')}&ids=${wanted
        .map(encodeURIComponent)
        .join(',')}`,
    )
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        return (await res.json()) as { items?: CompareItem[]; missing?: string[] };
      })
      .then((body) => {
        const byId = new Map((body.items ?? []).map((item) => [item.id, item]));
        const arrived: Record<string, CompareItem> = {};
        settle((id) => {
          const item = byId.get(id);
          if (item) {
            arrived[id] = item;
            try {
              window.sessionStorage.setItem(cacheKey(id), JSON.stringify(item));
            } catch {
              /* storage unavailable: the in-memory map still caches it */
            }
          } else {
            /* Named missing, or absent from the answer: the slot says so
               and offers a retry instead of spinning forever. */
            setFailedIds((prev) => new Set(prev).add(id));
          }
        });
        if (Object.keys(arrived).length) {
          setDetails((prev) => ({ ...prev, ...arrived }));
        }
      })
      .catch(() => {
        /* Upstream failure is not a missing car: every wanted slot shows
           the error and its own retry. */
        settle((id) => setFailedIds((prev) => new Set(prev).add(id)));
      });
  };

  /* The page-rendered details join the session cache too, so returning to
     the board in this session does not refetch them. */
  useEffect(() => {
    for (const item of initialItems) {
      try {
        window.sessionStorage.setItem(cacheKey(item.id), JSON.stringify(item));
      } catch {
        /* storage unavailable: the in-memory map still holds them */
      }
    }
  }, []);

  /* Any pick — the picker, a popular pair, the stored tray — lands in
     `picked`; this is the one place that turns a pick into a details
     request, for the missing cars only. Session-cached details fill in
     without a request. Failed slots wait for their retry button. */
  useEffect(() => {
    const missing = picked.filter(
      (id) => !detailsRef.current[id] && !failedIds.has(id) && !inFlightRef.current.has(id),
    );
    if (!missing.length) return;
    const cached: Record<string, CompareItem> = {};
    const toFetch: string[] = [];
    for (const id of missing) {
      const hit = readSessionCache(id);
      if (hit) cached[id] = hit;
      else toFetch.push(id);
    }
    if (Object.keys(cached).length) setDetails((prev) => ({ ...prev, ...cached }));
    if (toFetch.length) fetchMissing(toFetch);
  }, [picked, failedIds]);

  const retryDetails = (id: string) => {
    setFailedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    fetchMissing([id]);
  };

  /* A direct visit with no ?ids= must not wipe the catalogue/garage tray:
     seed from the stored tray once, and only write back after that. An
     address that carried ?ids= — even if every id was dead and the board
     opens empty — is the visitor's own selection and never seeds. */
  const traySeed = useRef<'pending' | 'seeded' | 'empty' | 'initial'>(
    hasInitialIds ? 'initial' : 'pending',
  );
  useEffect(() => {
    if (traySeed.current !== 'pending') return;
    let ids: string[] = [];
    try {
      const stored = JSON.parse(window.sessionStorage.getItem('vision:compare-tray') ?? '[]');
      ids = [
        ...new Set(
          (Array.isArray(stored) ? stored : [])
            .map((entry) => (entry && typeof entry === 'object' ? entry.id : null))
            /* A tray car past the picker cap is still the visitor's pick:
               seed it by id and let the details fetch name it, instead of
               silently dropping it on a bare compare visit. */
            .filter(
              (id): id is string =>
                typeof id === 'string' &&
                (pickerById.has(id) ||
                  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)),
            ),
        ),
      ].slice(0, MAX_CARS);
    } catch {
      /* storage unavailable: board starts empty as before */
    }
    traySeed.current = ids.length ? 'seeded' : 'empty';
    if (ids.length) setPicked(ids);
  }, []);
  /* The address carries the selection, so reload, share and the copied link
     all reproduce the board the visitor built. replaceState, not a
     navigation: picking a car must not refetch the catalogue. */
  const trayWriteArmed = useRef(hasInitialIds);
  useEffect(() => {
    if (traySeed.current === 'pending') return;
    /* The commit that seeds the tray still renders the empty board; writing
       then would erase the tray the seed just read. The seeded selection
       writes on its own commit. An empty seed — every stored id dead —
       falls through and clears the storage instead of leaving the dead
       tray behind. */
    if (!trayWriteArmed.current) {
      trayWriteArmed.current = true;
      if (traySeed.current === 'seeded' && !picked.length) return;
    }
    window.history.replaceState(null, '', compareHref(locale, picked));
    /* The catalogue/garage tray (design 10) is the same selection: writing
       it here keeps a removal or addition on this board from leaving a
       stale tray behind on the catalogue. */
    try {
      if (!picked.length) {
        window.sessionStorage.removeItem('vision:compare-tray');
        return;
      }
      /* Keep the tray thumbnail the catalogue stored when this board has
         not loaded that car's details yet: rewriting the tray without it
         erased the photos on the way back. */
      const storedPhotos = new Map<string, string>();
      const storedEntries = new Map<string, { id: string; label?: string; photo?: string }>();
      try {
        const stored = JSON.parse(window.sessionStorage.getItem('vision:compare-tray') ?? '[]');
        if (Array.isArray(stored)) {
          for (const entry of stored) {
            if (entry && typeof entry.id === 'string') {
              storedEntries.set(entry.id, entry);
              if (typeof entry.photo === 'string') storedPhotos.set(entry.id, entry.photo);
            }
          }
        }
      } catch {
        /* a tray we cannot read carries no photos to keep */
      }
      const entries = picked.map((id) => {
        const item = pickerById.get(id) ?? details[id];
        const photo = details[id]?.photo?.src ?? storedPhotos.get(id);
        const label = item
          ? [item.year, item.make, item.model, item.trim].filter(Boolean).join(' ')
          : storedEntries.get(id)?.label;
        return { id, ...(label ? { label } : {}), ...(photo ? { photo } : {}) };
      });
      window.sessionStorage.setItem('vision:compare-tray', JSON.stringify(entries));
    } catch {
      /* storage unavailable: the board still works for this page */
    }
  }, [locale, picked, pickerById, details]);
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  /* Loaded cars in pick order: the table and cards follow `picked`, never
     the order answers happened to arrive in. */
  const cars = useMemo(
    () => picked.map((id) => details[id]).filter(Boolean) as CompareItem[],
    [picked, details],
  );
  const rest = useMemo(() => picker.filter((i) => !picked.includes(i.id)), [picker, picked]);
  /* Picker options that would read identically get their body/engine
     appended — only those; every other option keeps the plain label. */
  const pickerLabels = useMemo(() => {
    const keyOf = (i: ComparePickerItem) => [i.year ?? '', i.make, i.model, i.trim ?? ''].join('|');
    const counts = new Map<string, number>();
    for (const item of picker) counts.set(keyOf(item), (counts.get(keyOf(item)) ?? 0) + 1);
    return new Map(
      picker.map((item) => {
        const base = [item.year, item.make, item.model, item.trim].filter(Boolean).join(' ');
        const distinguishing =
          (counts.get(keyOf(item)) ?? 0) > 1
            ? [item.bodyStyle, item.engineName].filter(Boolean).join(' · ')
            : '';
        return [item.id, distinguishing ? `${base} · ${distinguishing}` : base] as const;
      }),
    );
  }, [picker]);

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
        if (id && !next.includes(id) && pickerById.has(id)) next.push(id);
      }
      return next;
    });
  };
  const remove = (id: string) => {
    retireShare();
    /* A details answer still in flight for this slot is now stale: bump its
       generation so the response is ignored when it lands. */
    generationRef.current.set(id, (generationRef.current.get(id) ?? 0) + 1);
    inFlightRef.current.delete(id);
    setLoadingIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setFailedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setPicked((p) => p.filter((x) => x !== id));
  };

  /* The clear label travelled to this board and was never drawn, so emptying
     the board meant removing cars one by one. Clearing also drops the
     differences-only view and the copied mark: both described a selection
     that no longer exists. The address follows through the effect above. */
  const clear = () => {
    for (const id of pickedRef.current) {
      generationRef.current.set(id, (generationRef.current.get(id) ?? 0) + 1);
      inFlightRef.current.delete(id);
    }
    setLoadingIds(new Set());
    setFailedIds(new Set());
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
            className="ico"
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
        {picked.length > 0 ? (
          <p className="cmp-count">{labels.selected.replace('{count}', String(picked.length))}</p>
        ) : null}
        <div className="cmp-actions">
          {picked.length > 0 ? <span className="cmp-hint">{labels.upTo}</span> : null}
          {picked.length > 0 ? (
            <button type="button" className="btn ghost" onClick={clear}>
              {labels.clear}
            </button>
          ) : null}
          <button
            type="button"
            className="btn ghost"
            onClick={share}
            disabled={picked.length === 0}
          >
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
            disabled={picked.length === 0}
          >
            {labels.print}
          </button>
        </div>
      </div>
      {picked.length === 0 ? (
        <p className="cmp-share-note" role="status">
          {labels.sharePrintNote}
        </p>
      ) : null}

      {picked.length === 0 ? <p className="cmp-start">{labels.upTo}</p> : null}

      <ul className="cmp-cards">
        {picked.map((id) => {
          const c = details[id];
          const pick = pickerById.get(id);
          if (!c) {
            return (
              <li className="cmp-card cmp-card-pending" key={id} aria-busy={loadingIds.has(id)}>
                <div className="cmp-card-body">
                  <h2>
                    <bdi>{pick ? pickerLabels.get(id) : id}</bdi>
                  </h2>
                  {failedIds.has(id) ? (
                    <>
                      <p className="cmp-card-error" role="alert">
                        {labels.detailsError}
                      </p>
                      <button
                        type="button"
                        className="btn primary cmp-card-cta"
                        onClick={() => retryDetails(id)}
                      >
                        {labels.detailsRetry}
                      </button>
                    </>
                  ) : (
                    <p className="cmp-card-loading" role="status">
                      {labels.detailsLoading}
                    </p>
                  )}
                  <button
                    type="button"
                    className="cmp-card-remove"
                    onClick={() => remove(id)}
                    aria-label={`${labels.remove} ${pick ? `${pick.make} ${pick.model}` : ''}`}
                  >
                    {labels.remove}
                  </button>
                </div>
              </li>
            );
          }
          return (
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
                    className="ico"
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
          );
        })}

        {Array.from({ length: Math.max(0, MAX_CARS - picked.length) }).map((_, slot) => (
          <AddSlot
            key={`slot-${slot}`}
            slot={slot}
            rest={rest}
            pickerLabels={pickerLabels}
            labels={labels}
            showHint={picked.length > 0}
            locale={locale}
            onAdd={add}
          />
        ))}
      </ul>

      {picked.length < 2 ? <p className="cmp-needtwo">{labels.needTwo}</p> : null}

      {picked.length === 0 && popular.length ? (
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

      {picked.length === 0 && rest.length === 0 ? (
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
                        className="ico"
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

      {picked.length > 0 ? (
        <section className="cmp-summary" aria-labelledby="cmp-summary-title">
          <span className="cmp-summary-icon" aria-hidden="true">
            <svg
              className="ico"
              viewBox="0 0 24 24"
              width="22"
              height="22"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              focusable="false"
            >
              <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 5H5a3 3 0 0 0 3 4M16 5h3a3 3 0 0 1-3 4M12 13v4M8 21h8M10 17h4l.7 4H9.3z" />
            </svg>
          </span>
          <div>
            <h2 id="cmp-summary-title">{labels.summary}</h2>
            <p>
              {(picked.length === 1 ? labels.summaryOne : labels.summaryBody)
                .replace('{count}', String(picked.length))
                .replace(
                  '{names}',
                  picked
                    .map((id) => {
                      const item = details[id] ?? pickerById.get(id);
                      return item ? `${item.make} ${item.model}`.trim() : id;
                    })
                    .join(' · '),
                )}
            </p>
          </div>
          <Link className="btn cmp-summary-cta" href={`/${locale}/cars`}>
            {labels.viewCatalogue}
          </Link>
        </section>
      ) : null}
    </div>
  );
}
