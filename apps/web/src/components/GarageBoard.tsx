'use client';

import Link from 'next/link';
import {
  MAX_COMPARE_CARS,
  compareHref,
  parseCompareTray,
  toggleCompareTray,
  type CompareTrayEntry,
} from '@/lib/car-actions';
import { useCallback, useEffect, useRef, useState } from 'react';
import { announceSessionLost, onSessionLost } from './session-state';
import { useConfirmDialog } from './ConfirmDialog';
import { attemptFor, contentFingerprint, type ClientAttempt } from '@/lib/client-attempt';

export type GarageLabels = Record<string, string>;

type Vehicle = {
  id: string;
  vehicleConfigurationId: string;
  make: string;
  model: string;
  trim: string | null;
  year: number | null;
  nickname: string | null;
  colorName: string | null;
  notes: string | null;
  isPublic: boolean;
  updatedAt: string;
};

type Build = {
  id: string;
  vehicleConfigurationId?: string | null;
  name: string;
  visibility: string;
  updatedAt: string;
};

type Overview = {
  vehicles: Vehicle[];
  builds: Build[];
  counts: { vehicles: number; builds: number; favorites: number; communitySaves: number };
  activity: { kind: 'vehicle' | 'build'; label: string; at: string }[];
};

type Candidate = {
  id: string;
  make: string;
  model: string;
  trim: string | null;
  year: number | null;
};

type Favorite = {
  id: string;
  kind: 'generation' | 'product' | 'build';
  label: string | null;
  createdAt: string;
};

type SavedPost = {
  id: string;
  body: string | null;
  imageUrl: string | null;
  createdAt: string;
  savedAt: string;
};

type SavedList<T> = {
  items: T[];
  total: number;
  hasMore: boolean;
  loading: boolean;
  error: boolean;
  loaded: boolean;
};

type State = 'loading' | 'signed-out' | 'forbidden' | 'error' | 'ready';
type Tab = 'all' | 'cars' | 'builds' | 'saved';

const WRITE_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'XMLHttpRequest',
} as const;

function carName(v: { make: string; model: string; trim: string | null; year: number | null }) {
  return [v.make, v.model, v.trim, v.year ? String(v.year) : null].filter(Boolean).join(' ');
}

/**
 * My Garage, whole (branch-review surface; the page renders it only while
 * the garage flag is open, and the API refuses otherwise). Counters, tabs,
 * activity and builds are the caller's real rows; adding searches the API
 * catalogue because a garage row keys on a vehicle_configuration id, and
 * edit/remove write back through the same proxy. Loading, signed-out,
 * forbidden, error-with-retry and empty states are all shown, never a
 * placeholder car.
 */
export function GarageBoard({
  locale,
  labels: L,
  initialCandidateId = null,
  initialQuery = '',
  initialTab = 'all',
}: {
  locale: string;
  labels: GarageLabels;
  initialCandidateId?: string | null;
  initialQuery?: string;
  /** The mobile bottom nav's favorites item lands on the saved tab. */
  initialTab?: Tab;
}) {
  const [state, setState] = useState<State>('loading');
  const { requestConfirm, dialog: confirmDialog } = useConfirmDialog();
  const [data, setData] = useState<Overview | null>(null);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [searched, setSearched] = useState(false);
  const [chosen, setChosen] = useState<Candidate | null>(null);
  const [nickname, setNickname] = useState('');
  const [colorName, setColorName] = useState('');
  const [notes, setNotes] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  /* Busy is per action (`add`, `edit:<id>`, `remove:<id>`), with a ref
     mirror as the re-entry guard: one shared flag froze and mislabelled
     every other action (deleting a car made the add button read
     "adding"). Same pattern as the community feed. */
  const [busyKeys, setBusyKeys] = useState<ReadonlySet<string>>(new Set());
  const busyKeysRef = useRef<Set<string>>(new Set());
  const beginBusy = (key: string): boolean => {
    if (busyKeysRef.current.has(key)) return false;
    busyKeysRef.current.add(key);
    setBusyKeys(new Set(busyKeysRef.current));
    return true;
  };
  const endBusy = (key: string) => {
    busyKeysRef.current.delete(key);
    setBusyKeys(new Set(busyKeysRef.current));
  };
  const isBusy = (key: string) => busyKeys.has(key);
  /* Writes register their AbortController under their busy key, like
     the community feed: losing/switching the session and unmounting
     cancel them all, AbortError exits silently, and a stale finally
     cannot clear the next session's busy key (identity guard). */
  const writeControllers = useRef(new Map<string, AbortController>());
  const beginWrite = (key: string): AbortController => {
    const controller = new AbortController();
    writeControllers.current.set(key, controller);
    return controller;
  };
  const endWrite = (key: string, controller: AbortController): boolean => {
    if (writeControllers.current.get(key) !== controller) return false;
    writeControllers.current.delete(key);
    return true;
  };
  const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';
  useEffect(
    () => () => {
      for (const controller of writeControllers.current.values()) controller.abort();
      writeControllers.current.clear();
    },
    [],
  );
  /* Idempotent add: one clientId per content fingerprint; a retry
     reuses it, any field edit renews it, success clears it. */
  const addAttemptRef = useRef<ClientAttempt | null>(null);
  const emptyList = <T,>(): SavedList<T> => ({
    items: [],
    total: 0,
    hasMore: false,
    loading: false,
    error: false,
    loaded: false,
  });
  const [favorites, setFavorites] = useState<SavedList<Favorite>>(emptyList);
  const [savedPosts, setSavedPosts] = useState<SavedList<SavedPost>>(emptyList);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  /* Design 10 tray is one selection shared with the catalogue (same
     session-storage key): cars picked there show here and vice versa. */
  const [tray, setTray] = useState<CompareTrayEntry[]>([]);
  useEffect(() => {
    /* Re-read on mount, Back/forward restore (pageshow) and refocus: the
       tray is shared with the other surface, and a page restored with its
       old state must not write that stale selection over a newer one. */
    const readTray = () => {
      try {
        setTray(parseCompareTray(window.sessionStorage.getItem('vision:compare-tray')));
      } catch {
        /* storage unavailable: the tray still works for this page */
      }
    };
    readTray();
    window.addEventListener('pageshow', readTray);
    window.addEventListener('focus', readTray);
    return () => {
      window.removeEventListener('pageshow', readTray);
      window.removeEventListener('focus', readTray);
    };
  }, []);
  const updateTray = (updater: (current: CompareTrayEntry[]) => CompareTrayEntry[]) => {
    let current = tray;
    try {
      current = parseCompareTray(window.sessionStorage.getItem('vision:compare-tray'));
    } catch {
      /* storage unavailable: fall back to this page's state */
    }
    const next = updater(current);
    setTray(next);
    try {
      window.sessionStorage.setItem('vision:compare-tray', JSON.stringify(next));
    } catch {
      /* as above */
    }
  };
  const compareIds = tray.map((entry) => entry.id);
  const searchSeq = useRef(0);
  /* Bumped whenever the garage is cleared: a load/search/write already
     in flight then belongs to the old session and must not resurrect
     the personal overview or form fields after the clear. */
  const sessionGen = useRef(0);
  const initialSelectionDone = useRef(false);
  const exactCandidate = useRef<Candidate | null>(null);

  /* The garage is personal data: sign-out or a lost session drops the
     loaded overview and any half-written add/edit fields. */
  const clearPersonal = useCallback(() => {
    sessionGen.current++;
    for (const controller of writeControllers.current.values()) controller.abort();
    writeControllers.current.clear();
    searchSeq.current++;
    exactCandidate.current = null;
    busyKeysRef.current.clear();
    setBusyKeys(new Set());
    setSearching(false);
    setSearched(false);
    setSearchError(false);
    addAttemptRef.current = null;
    setFavorites({
      items: [],
      total: 0,
      hasMore: false,
      loading: false,
      error: false,
      loaded: false,
    });
    setSavedPosts({
      items: [],
      total: 0,
      hasMore: false,
      loading: false,
      error: false,
      loaded: false,
    });
    setData(null);
    setChosen(null);
    setCandidates([]);
    setNickname('');
    setColorName('');
    setNotes('');
    setIsPublic(false);
    setEditing(null);
    setNotice(null);
    setError(null);
    setState('signed-out');
  }, []);

  useEffect(() => onSessionLost(clearPersonal), [clearPersonal]);

  const load = useCallback(
    async (quiet = false) => {
      const gen = sessionGen.current;
      /* A reload after a write keeps the screen (and focus) it has: the
         full loading state is for the first load only, and a quiet
         failure keeps the shown data with an error beside it. */
      if (!quiet) setState('loading');
      try {
        const res = await fetch('/api/garage', { cache: 'no-store' });
        if (gen !== sessionGen.current) return;
        if (res.status === 401) return announceSessionLost();
        if (res.status === 403) return setState('forbidden');
        if (!res.ok) return quiet ? setError(L.loadError) : setState('error');
        const body = (await res.json()) as Overview;
        if (gen !== sessionGen.current) return;
        setData(body);
        setState('ready');
      } catch {
        if (gen === sessionGen.current) {
          if (quiet) setError(L.loadError);
          else setState('error');
        }
      }
    },
    [clearPersonal, L.loadError],
  );

  useEffect(() => {
    void load();
  }, [load]);

  /* Favorites + saved posts (the saved tab): paginated, owner-scoped
     lists from the garage API, loaded lazily on first opening the tab
     and appended page by page. Removal is idempotent on the API, so a
     retry after a lost response is safe. No add-to-favorites button
     exists anywhere yet (reviewer decision) — this tab only shows
     and removes what is already there. */
  const SAVED_PAGE = 30;
  async function loadSavedPage<T extends { id: string }>(
    kind: 'favorites' | 'saved-posts',
    setList: React.Dispatch<React.SetStateAction<SavedList<T>>>,
    offset: number,
  ) {
    const gen = sessionGen.current;
    setList((prev) => ({ ...prev, loading: true, error: false }));
    try {
      const res = await fetch(`/api/garage/${kind}?limit=${SAVED_PAGE}&offset=${offset}`, {
        cache: 'no-store',
      });
      if (gen !== sessionGen.current) return;
      if (res.status === 401) return announceSessionLost();
      if (!res.ok) throw new Error(kind);
      const body = (await res.json()) as { items?: T[]; total?: number; hasMore?: boolean };
      if (gen !== sessionGen.current) return;
      const items = body.items ?? [];
      setList((prev) => {
        const seen = new Set(prev.items.map((item) => item.id));
        return {
          items: offset === 0 ? items : [...prev.items, ...items.filter((i) => !seen.has(i.id))],
          total: body.total ?? items.length,
          hasMore: Boolean(body.hasMore),
          loading: false,
          error: false,
          loaded: true,
        };
      });
    } catch {
      if (gen === sessionGen.current)
        setList((prev) => ({ ...prev, loading: false, error: true, loaded: true }));
    }
  }
  const loadFavorites = (offset: number) => loadSavedPage('favorites', setFavorites, offset);
  const loadSavedPosts = (offset: number) => loadSavedPage('saved-posts', setSavedPosts, offset);

  useEffect(() => {
    if (tab !== 'saved' || state !== 'ready') return;
    if (!favorites.loaded && !favorites.loading) void loadFavorites(0);
    if (!savedPosts.loaded && !savedPosts.loading) void loadSavedPosts(0);
    // loadFavorites/loadSavedPosts read refs and setState only.
  }, [tab, state, favorites.loaded, favorites.loading, savedPosts.loaded, savedPosts.loading]);

  async function removeSaved<T extends { id: string }>(
    kind: 'favorites' | 'saved-posts',
    item: T,
    setList: React.Dispatch<React.SetStateAction<SavedList<T>>>,
    countKey: 'favorites' | 'communitySaves',
  ) {
    const key = `remove-${kind}:${item.id}`;
    if (!beginBusy(key)) return;
    const controller = beginWrite(key);
    const gen = sessionGen.current;
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/garage/${kind}/${item.id}`, {
        method: 'DELETE',
        headers: WRITE_HEADERS,
        signal: controller.signal,
      });
      if (gen !== sessionGen.current) return;
      if (res.status === 401) {
        announceSessionLost();
        return;
      }
      if (!res.ok) throw new Error('remove-saved');
      setList((prev) => ({
        ...prev,
        items: prev.items.filter((i) => i.id !== item.id),
        total: Math.max(0, prev.total - 1),
      }));
      setData((prev) =>
        prev
          ? {
              ...prev,
              counts: { ...prev.counts, [countKey]: Math.max(0, prev.counts[countKey] - 1) },
            }
          : prev,
      );
      setNotice(L.savedRemoved);
    } catch (error) {
      if (!isAbort(error) && gen === sessionGen.current) setError(L.saveError);
    } finally {
      if (endWrite(key, controller)) endBusy(key);
    }
  }

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      searchSeq.current++;
      setCandidates([]);
      setSearched(false);
      setSearching(false);
      setSearchError(false);
      return;
    }
    const seq = ++searchSeq.current;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/garage/search?q=${encodeURIComponent(q)}`, {
          cache: 'no-store',
        });
        if (seq !== searchSeq.current) return;
        if (res.status === 401) {
          announceSessionLost();
          throw new Error('search');
        }
        if (!res.ok) throw new Error('search');
        const body = (await res.json()) as { items?: Candidate[] };
        const items = body.items ?? [];
        const exact = exactCandidate.current;
        setCandidates(
          exact && q === initialQuery.trim() && !items.some((c) => c.id === exact.id)
            ? [exact, ...items]
            : items,
        );
        setSearchError(false);
      } catch {
        if (seq !== searchSeq.current) return;
        setCandidates([]);
        setSearchError(true);
      } finally {
        if (seq === searchSeq.current) {
          setSearching(false);
          setSearched(true);
        }
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, initialQuery]);

  /* A deep link from a car/compare page preselects that exact configuration.
     It is verified through the same gated garage search proxy (by id, so a
     same-model configuration cannot be substituted), and only preselected:
     saving still needs the user's own press on the add button. */
  useEffect(() => {
    if (!initialCandidateId || initialSelectionDone.current || state !== 'ready') return;
    initialSelectionDone.current = true;
    const gen = sessionGen.current;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/garage/search?id=${encodeURIComponent(initialCandidateId)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const body = (await res.json()) as { items?: Candidate[] };
        const exact = (body.items ?? []).find((c) => c.id === initialCandidateId);
        if (!cancelled && gen === sessionGen.current && exact) {
          exactCandidate.current = exact;
          setCandidates((prev) => (prev.some((c) => c.id === exact.id) ? prev : [exact, ...prev]));
          setChosen((prev) => prev ?? exact);
          setSearched(true);
        }
      } catch {
        /* The picker search text remains, so the user can still choose. */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialCandidateId, state]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!chosen) {
      setError(L.chooseCar);
      return;
    }
    if (!beginBusy('add')) return;
    const controller = beginWrite('add');
    const gen = sessionGen.current;
    setNotice(null);
    setError(null);
    /* One clientId for this exact content: a retry replays the car
       already added instead of duplicating it. */
    const attempt = attemptFor(
      addAttemptRef.current,
      contentFingerprint([
        chosen.id,
        nickname.trim() || null,
        colorName.trim() || null,
        notes.trim() || null,
        isPublic,
      ]),
    );
    addAttemptRef.current = attempt;
    try {
      const res = await fetch('/api/garage/vehicles', {
        method: 'POST',
        headers: WRITE_HEADERS,
        body: JSON.stringify({
          vehicleConfigurationId: chosen.id,
          clientId: attempt.clientId,
          nickname: nickname.trim() || null,
          colorName: colorName.trim() || null,
          notes: notes.trim() || null,
          isPublic,
        }),
        signal: controller.signal,
      });
      if (gen !== sessionGen.current) return;
      if (res.status === 401) {
        announceSessionLost();
        return;
      }
      if (!res.ok) throw new Error('add');
      /* Success spends the attempt: adding the same car again is a
         second car with a fresh clientId, not a replay. */
      addAttemptRef.current = null;
      setChosen(null);
      setQuery('');
      setNickname('');
      setColorName('');
      setNotes('');
      setIsPublic(false);
      setNotice(L.added);
      await load(true);
    } catch (error) {
      if (!isAbort(error) && gen === sessionGen.current) setError(L.addError);
    } finally {
      if (endWrite('add', controller)) endBusy('add');
    }
  }

  async function saveEdit(v: Vehicle, form: FormData) {
    if (!beginBusy(`edit:${v.id}`)) return;
    const controller = beginWrite(`edit:${v.id}`);
    const gen = sessionGen.current;
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/garage/vehicles/${v.id}`, {
        method: 'PATCH',
        headers: WRITE_HEADERS,
        body: JSON.stringify({
          nickname: String(form.get('nickname') ?? '').trim() || null,
          colorName: String(form.get('colorName') ?? '').trim() || null,
          notes: String(form.get('notes') ?? '').trim() || null,
          isPublic: form.get('isPublic') === 'on',
        }),
        signal: controller.signal,
      });
      if (gen !== sessionGen.current) return;
      if (res.status === 401) {
        announceSessionLost();
        return;
      }
      if (!res.ok) throw new Error('save');
      setEditing(null);
      await load(true);
    } catch (error) {
      if (!isAbort(error) && gen === sessionGen.current) setError(L.saveError);
    } finally {
      if (endWrite(`edit:${v.id}`, controller)) endBusy(`edit:${v.id}`);
    }
  }

  async function remove(v: Vehicle) {
    if (!(await requestConfirm(L.removeConfirm ?? ''))) return;
    if (!beginBusy(`remove:${v.id}`)) return;
    const controller = beginWrite(`remove:${v.id}`);
    const gen = sessionGen.current;
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/garage/vehicles/${v.id}`, {
        method: 'DELETE',
        headers: WRITE_HEADERS,
        signal: controller.signal,
      });
      if (gen !== sessionGen.current) return;
      if (res.status === 401) {
        announceSessionLost();
        return;
      }
      if (!res.ok) throw new Error('remove');
      setNotice(L.removed);
      await load(true);
    } catch (error) {
      if (!isAbort(error) && gen === sessionGen.current) setError(L.saveError);
    } finally {
      if (endWrite(`remove:${v.id}`, controller)) endBusy(`remove:${v.id}`);
    }
  }

  if (state === 'loading') {
    return (
      <p role="status" aria-busy="true">
        {L.loading}
      </p>
    );
  }
  if (state === 'signed-out') {
    return (
      <div className="gpanel">
        <p>{L.signInPrompt}</p>
        <p>
          <Link
            className="btn primary"
            href={`/${locale}/sign-in?next=${encodeURIComponent(
              initialCandidateId
                ? `/${locale}/garage?add=${initialCandidateId}&q=${encodeURIComponent(initialQuery)}`
                : `/${locale}/garage`,
            )}`}
          >
            {L.signIn}
          </Link>
        </p>
      </div>
    );
  }
  if (state === 'forbidden') {
    return (
      <p className="gpanel" role="alert">
        {L.forbidden}
      </p>
    );
  }
  if (state === 'error' || !data) {
    return (
      <p className="gpanel" role="alert">
        {L.loadError}{' '}
        <button type="button" className="btn ghost" onClick={() => void load()}>
          {L.retry}
        </button>
      </p>
    );
  }

  const stats: [string, number][] = [
    [L.statVehicles, data.counts.vehicles],
    [L.statBuilds, data.counts.builds],
    [L.statSaves, data.counts.communitySaves],
    [L.statFavorites, data.counts.favorites],
  ];
  const tabs: [Tab, string][] = [
    ['all', L.tabAll],
    ['cars', L.tabCars],
    ['builds', L.tabBuilds],
    ['saved', L.tabSaved],
  ];
  const visibility = (v: string) =>
    v === 'public'
      ? L.visibilityPublic
      : v === 'unlisted'
        ? L.visibilityUnlisted
        : L.visibilityPrivate;

  const compareCars = tray.slice(0, MAX_COMPARE_CARS);
  const compareFull = compareCars.length >= MAX_COMPARE_CARS;

  return (
    <div>
      <ul className="statrow">
        {stats.map(([label, value]) => (
          <li key={label}>
            <span className="stat-label">{label}</span>
            <b dir="ltr">{value}</b>
          </li>
        ))}
      </ul>

      <div className="gtabs" role="group" aria-label={L.tabAll}>
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            className={tab === key ? 'gtab on' : 'gtab'}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {notice ? (
        <p className="cm-notice" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}

      {tab === 'all' || tab === 'cars' ? (
        data.vehicles.length === 0 ? (
          <div className="gpanel">
            <h2>{L.emptyTitle}</h2>
            <p>{L.emptyBody}</p>
          </div>
        ) : (
          <ul className="garage-grid">
            {data.vehicles.map((v) => (
              <li key={v.id} className="garage-card">
                <h3 dir="auto">
                  <Link href={`/${locale}/cars/${v.vehicleConfigurationId}`}>
                    {v.nickname || carName(v)}
                  </Link>
                </h3>
                {v.nickname ? <p dir="auto">{carName(v)}</p> : null}
                {v.colorName ? <p>{v.colorName}</p> : null}
                {v.notes ? <p>{v.notes}</p> : null}
                <p>
                  <span className="garage-badge">
                    {v.isPublic ? L.publicBadge : L.privateBadge}
                  </span>
                </p>
                {editing === v.id ? (
                  <form
                    className="garage-edit"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveEdit(v, new FormData(e.currentTarget));
                    }}
                  >
                    <label className="auth-lab">
                      <span>{L.nickname}</span>
                      <input name="nickname" maxLength={80} defaultValue={v.nickname ?? ''} />
                    </label>
                    <label className="auth-lab">
                      <span>{L.colorName}</span>
                      <input name="colorName" maxLength={60} defaultValue={v.colorName ?? ''} />
                    </label>
                    <label className="auth-lab">
                      <span>{L.notes}</span>
                      <textarea
                        name="notes"
                        maxLength={2000}
                        rows={2}
                        defaultValue={v.notes ?? ''}
                      />
                    </label>
                    <label className="auth-remember">
                      <input name="isPublic" type="checkbox" defaultChecked={v.isPublic} />
                      <span>{L.isPublic}</span>
                    </label>
                    <p className="garage-actions">
                      <button
                        type="submit"
                        className="btn primary"
                        disabled={isBusy(`edit:${v.id}`)}
                      >
                        {isBusy(`edit:${v.id}`) ? L.saving : L.save}
                      </button>
                      <button type="button" className="btn ghost" onClick={() => setEditing(null)}>
                        {L.cancel}
                      </button>
                    </p>
                  </form>
                ) : (
                  <p className="garage-actions">
                    <button type="button" className="btn ghost" onClick={() => setEditing(v.id)}>
                      {L.edit}
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      disabled={isBusy(`remove:${v.id}`)}
                      onClick={() => void remove(v)}
                    >
                      {L.remove}
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      aria-pressed={compareIds.includes(v.vehicleConfigurationId)}
                      aria-describedby={
                        !compareIds.includes(v.vehicleConfigurationId) && compareFull
                          ? 'garage-compare-full'
                          : undefined
                      }
                      disabled={!compareIds.includes(v.vehicleConfigurationId) && compareFull}
                      onClick={() =>
                        updateTray((current) =>
                          toggleCompareTray(current, {
                            id: v.vehicleConfigurationId,
                            label: carName(v),
                          }),
                        )
                      }
                    >
                      {compareIds.includes(v.vehicleConfigurationId)
                        ? L.compareRemove
                        : L.compareAdd}
                    </button>
                    <Link className="btn ghost" href={`/${locale}/studio`}>
                      {L.toStudio}
                    </Link>
                  </p>
                )}
              </li>
            ))}
          </ul>
        )
      ) : null}

      {tab === 'all' || tab === 'builds' ? (
        <section className="gpanel" aria-labelledby="garage-builds-title">
          <h2 id="garage-builds-title">{L.buildsTitle}</h2>
          {data.builds.length === 0 ? (
            <p>
              {L.buildsEmpty} <Link href={`/${locale}/studio`}>{L.toStudio}</Link>
            </p>
          ) : (
            <ul className="garage-builds">
              {data.builds.map((b) => (
                <li key={b.id}>
                  {b.vehicleConfigurationId ? (
                    <Link dir="auto" href={`/${locale}/cars/${b.vehicleConfigurationId}`}>
                      <b>{b.name}</b>
                    </Link>
                  ) : (
                    <b dir="auto">{b.name}</b>
                  )}{' '}
                  <span className="garage-badge">{visibility(b.visibility)}</span>{' '}
                  <time dateTime={b.updatedAt}>
                    {new Date(b.updatedAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB')}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {tab === 'saved' ? (
        <>
          <section className="gpanel" aria-labelledby="garage-favorites-title">
            <h2 id="garage-favorites-title">{L.favoritesTitle}</h2>
            {favorites.loading && favorites.items.length === 0 ? (
              <p role="status" aria-busy="true">
                {L.loading}
              </p>
            ) : favorites.error && favorites.items.length === 0 ? (
              <p role="alert">
                {L.loadError}{' '}
                <button type="button" className="btn ghost" onClick={() => void loadFavorites(0)}>
                  {L.retry}
                </button>
              </p>
            ) : favorites.items.length === 0 ? (
              <p>{L.favoritesEmpty}</p>
            ) : (
              <>
                <ul className="garage-builds">
                  {favorites.items.map((f) => (
                    <li key={f.id}>
                      <b dir="auto">{f.label || L.favoriteUnnamed}</b>{' '}
                      <time dateTime={f.createdAt}>
                        {new Date(f.createdAt).toLocaleDateString(
                          locale === 'ar' ? 'ar-EG' : 'en-GB',
                        )}
                      </time>{' '}
                      <button
                        type="button"
                        className="btn ghost"
                        disabled={isBusy(`remove-favorites:${f.id}`)}
                        onClick={() => void removeSaved('favorites', f, setFavorites, 'favorites')}
                      >
                        {L.removeFavorite}
                      </button>
                    </li>
                  ))}
                </ul>
                {favorites.hasMore ? (
                  <button
                    type="button"
                    className="btn ghost"
                    disabled={favorites.loading}
                    onClick={() => void loadFavorites(favorites.items.length)}
                  >
                    {L.loadMore}
                  </button>
                ) : null}
              </>
            )}
          </section>

          <section className="gpanel" aria-labelledby="garage-saved-posts-title">
            <h2 id="garage-saved-posts-title">{L.savedPostsTitle}</h2>
            {savedPosts.loading && savedPosts.items.length === 0 ? (
              <p role="status" aria-busy="true">
                {L.loading}
              </p>
            ) : savedPosts.error && savedPosts.items.length === 0 ? (
              <p role="alert">
                {L.loadError}{' '}
                <button type="button" className="btn ghost" onClick={() => void loadSavedPosts(0)}>
                  {L.retry}
                </button>
              </p>
            ) : savedPosts.items.length === 0 ? (
              <p>{L.savedPostsEmpty}</p>
            ) : (
              <>
                <ul className="garage-builds">
                  {savedPosts.items.map((post) => (
                    <li key={post.id}>
                      <Link dir="auto" href={`/${locale}/community/${post.id}`}>
                        <b>{post.body?.trim() || L.savedPhotoPost}</b>
                      </Link>{' '}
                      <time dateTime={post.savedAt}>
                        {new Date(post.savedAt).toLocaleDateString(
                          locale === 'ar' ? 'ar-EG' : 'en-GB',
                        )}
                      </time>{' '}
                      <button
                        type="button"
                        className="btn ghost"
                        disabled={isBusy(`remove-saved-posts:${post.id}`)}
                        onClick={() =>
                          void removeSaved('saved-posts', post, setSavedPosts, 'communitySaves')
                        }
                      >
                        {L.removeSavedPost}
                      </button>
                    </li>
                  ))}
                </ul>
                {savedPosts.hasMore ? (
                  <button
                    type="button"
                    className="btn ghost"
                    disabled={savedPosts.loading}
                    onClick={() => void loadSavedPosts(savedPosts.items.length)}
                  >
                    {L.loadMore}
                  </button>
                ) : null}
              </>
            )}
          </section>
        </>
      ) : null}

      {/* Design 10: the tray is always present in the garage, with
          empty add-slots at zero selection like at 1-3 cars. */}
      {data && tab !== 'saved' ? (
        <section className="garage-compare-tray" aria-labelledby="garage-compare-title">
          <div>
            <h2 id="garage-compare-title">
              {L.compareTrayTitle}{' '}
              <span dir="ltr">
                ({compareCars.length}/{MAX_COMPARE_CARS})
              </span>
            </h2>
            <p className="sr-only" role="status">
              {L.compareTrayTitle} ({compareCars.length}/{MAX_COMPARE_CARS})
            </p>
            <ul className="catalogue-compare-chips">
              {compareCars.map((entry) => (
                <li key={entry.id}>
                  {entry.photo ? (
                    <img
                      className="catalogue-compare-thumb"
                      src={entry.photo}
                      alt=""
                      width={44}
                      height={28}
                      loading="lazy"
                    />
                  ) : null}
                  <span dir="auto">{entry.label}</span>
                  <button
                    type="button"
                    className="catalogue-compare-chip"
                    aria-label={`${L.compareRemove}: ${entry.label}`}
                    onClick={() => updateTray((current) => toggleCompareTray(current, entry))}
                  >
                    ×
                  </button>
                </li>
              ))}
              {Array.from({ length: MAX_COMPARE_CARS - compareCars.length }, (_, i) => (
                <li key={`empty-${i}`}>
                  <Link
                    className="catalogue-compare-chip"
                    href={`/${locale}/cars`}
                    aria-label={`${L.compareAddCar} (${compareCars.length + i + 1}/${MAX_COMPARE_CARS})`}
                  >
                    + {L.compareAddCar}
                  </Link>
                </li>
              ))}
            </ul>
            {compareCars.length === 0 ? <p id="garage-compare-hint">{L.compareTrayEmpty}</p> : null}
            {compareFull && L.compareFull ? <p id="garage-compare-full">{L.compareFull}</p> : null}
          </div>
          <div className="garage-actions">
            {compareCars.length ? (
              <button type="button" className="btn ghost" onClick={() => updateTray(() => [])}>
                {L.compareClear}
              </button>
            ) : null}
            <Link className="btn ghost" href={`/${locale}/cars`}>
              {L.compareAddCar}
            </Link>
            {compareCars.length >= 2 ? (
              <Link
                className="btn primary"
                href={compareHref(
                  locale,
                  compareCars.map((entry) => entry.id),
                )}
              >
                {L.compareNow}
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  className="btn primary"
                  disabled
                  aria-describedby="garage-compare-hint"
                >
                  {L.compareNow}
                </button>
                {compareCars.length === 1 ? (
                  <p id="garage-compare-hint">{L.compareNeedOne}</p>
                ) : null}
              </>
            )}
          </div>
        </section>
      ) : null}

      {tab !== 'saved' ? (
        <section className="gpanel" aria-labelledby="garage-add-title">
          <h2 id="garage-add-title">{L.addTitle}</h2>
          <form className="garage-add" onSubmit={add}>
            <label className="auth-lab">
              <span>{L.searchLabel}</span>
              <input
                type="search"
                value={query}
                placeholder={L.searchPlaceholder}
                onChange={(e) => {
                  addAttemptRef.current = null;
                  setQuery(e.target.value);
                  setChosen(null);
                }}
              />
              <small>{L.searchHint}</small>
            </label>
            {searching ? (
              <p role="status" aria-busy="true">
                {L.searching}
              </p>
            ) : searchError ? (
              <p role="alert">{L.searchError}</p>
            ) : searched && candidates.length === 0 ? (
              <p>{L.noResults}</p>
            ) : candidates.length ? (
              <ul className="garage-candidates">
                {candidates.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      aria-pressed={chosen?.id === c.id}
                      className={chosen?.id === c.id ? 'garage-candidate on' : 'garage-candidate'}
                      onClick={() => {
                        addAttemptRef.current = null;
                        setChosen(c);
                      }}
                    >
                      <span dir="auto">{carName(c)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="profile-grid">
              <label className="auth-lab">
                <span>{L.nickname}</span>
                <input
                  maxLength={80}
                  value={nickname}
                  onChange={(e) => {
                    addAttemptRef.current = null;
                    setNickname(e.target.value);
                  }}
                />
              </label>
              <label className="auth-lab">
                <span>{L.colorName}</span>
                <input
                  maxLength={60}
                  value={colorName}
                  onChange={(e) => {
                    addAttemptRef.current = null;
                    setColorName(e.target.value);
                  }}
                />
              </label>
              <label className="auth-lab profile-wide">
                <span>{L.notes}</span>
                <textarea
                  maxLength={2000}
                  rows={2}
                  value={notes}
                  onChange={(e) => {
                    addAttemptRef.current = null;
                    setNotes(e.target.value);
                  }}
                />
              </label>
            </div>
            <label className="auth-remember">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => {
                  addAttemptRef.current = null;
                  setIsPublic(e.target.checked);
                }}
              />
              <span>{L.isPublic}</span>
            </label>
            <button type="submit" className="btn primary" disabled={isBusy('add') || !chosen}>
              {isBusy('add') ? L.adding : L.addButton}
            </button>
            {!chosen ? <p className="garage-hint">{L.chooseCar}</p> : null}
          </form>
        </section>
      ) : null}

      {tab !== 'saved' ? (
        <section className="gpanel" aria-labelledby="garage-activity-title">
          <h2 id="garage-activity-title">{L.activityTitle}</h2>
          {data.activity.length === 0 ? (
            <p>{L.activityEmpty}</p>
          ) : (
            <ul className="garage-activity">
              {data.activity.map((a, i) => (
                <li key={`${a.at}-${i}`}>
                  <span>{a.kind === 'vehicle' ? L.activityVehicle : L.activityBuild}</span>{' '}
                  <b dir="auto">{a.label}</b>{' '}
                  <time dateTime={a.at}>
                    {new Date(a.at).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB')}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
      {confirmDialog}
    </div>
  );
}
