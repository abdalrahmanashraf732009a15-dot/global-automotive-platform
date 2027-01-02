'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { StudioViewerLabels } from './StudioViewer';
import { foldSearchText } from '@/lib/search-fold';
import {
  STUDIO_CATEGORIES,
  STUDIO_DEFAULTS,
  type StudioCategory,
  type StudioOption,
} from '@/lib/3d/studio-approved-catalog';
import {
  CUSTOM_COLOUR_CATEGORIES,
  decodeDesign,
  emptyDesign,
  encodeDesign,
  parseSavedDesigns,
  removeSavedDesign,
  sanitizeDesign,
  type SavedDesign,
  type StudioDesignState,
} from '@/lib/3d/studio-design-state';
import {
  PAINT_FINISHES,
  optionSwatchBackground,
  stageFromDesign,
  unavailableCategories,
  type StudioModelKey,
} from '@/lib/3d/studio-stage';
import {
  DIALOG_FOCUSABLE_SELECTOR,
  MAX_SAVED_DESIGNS,
  MAX_SAVED_RAW_CHARS,
  MAX_SNAPSHOT_EDGE,
  isSnapshotDataUrlWithinCap,
  isSnapshotSizeWithinCap,
  nextDockIndex,
  nextTrapIndex,
  planSavedDesigns,
} from '@/lib/3d/studio-limits';

/* Specific save/snapshot notices (batch7): each refusal names its own
   cause and what did not happen, instead of one generic failure. The
   generic label stays as the fallback until the new vision keys are
   wired into the page's label list, so a notice is never blank. */
function saveLimitNotice(L: StudioLabels): string {
  return (L.studioSaveLimitReached ?? L.studioSaveFailed).replace(
    '{limit}',
    String(MAX_SAVED_DESIGNS),
  );
}
function snapshotTooLargeNotice(L: StudioLabels): string {
  return (L.studioSnapshotTooLarge ?? L.studioSnapshotFailed).replace(
    '{limit}',
    String(MAX_SNAPSHOT_EDGE),
  );
}

const SAVE_KEY = 'vision.studio.designs.v2';
const FAVOURITE_KEY = 'vision.studio.favourite.v1';

const StudioViewer = dynamic(() => import('./StudioViewer'), {
  ssr: false,
  loading: () => <div className="studio-approved-loading" aria-hidden="true" />,
});

export type StudioLabels = Record<string, string>;

/** Category title and option names for one locale, from studio.approvedCatalog. */
export interface StudioCategoryLabels {
  title: string;
  options: Record<string, string>;
}
export type StudioCatalogLabels = Record<string, StudioCategoryLabels>;

function optionOf(cat: StudioCategory, id: string | undefined): StudioOption {
  return cat.options.find((o) => o.id === id) ?? cat.options[0];
}

/**
 * Modal-dialog behaviour for the studio's summary/compare dialogs, which
 * declare aria-modal: on open, focus moves to the first focusable element
 * (the close button) or the dialog itself; Tab/Shift+Tab cycle inside the
 * dialog only, re-entering if focus was lost (e.g. the focused saved
 * design was deleted); Escape closes; on close, focus returns to the
 * element that opened the dialog. The opener is whatever held focus when
 * the dialog opened, so every open button gets restoration for free.
 */
function useStudioDialog(
  open: boolean,
  dialogRef: RefObject<HTMLDivElement | null>,
  onClose: () => void,
) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusables = () =>
      Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(DIALOG_FOCUSABLE_SELECTOR) ?? [],
      ).filter((el) => el.getClientRects().length > 0);
    (focusables()[0] ?? dialogRef.current)?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusables();
      const current = items.indexOf(document.activeElement as HTMLElement);
      const next = nextTrapIndex(current, items.length, e.shiftKey);
      e.preventDefault();
      (next === null ? dialogRef.current : items[next])?.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
    /* Open/close only: re-running while open would recapture the opener
       from inside the dialog and lose the real one. */
  }, [open, dialogRef]);
}

/** Licence facts from docs/licenses/3d-models.json, shown beside the model. */
const MODEL_CREDIT: Record<StudioModelKey, { author: string; licence: string; url: string }> = {
  'mazda-3-hatchback': {
    author: 'Antonis_zks',
    licence: 'CC-BY-4.0',
    url: 'https://creativecommons.org/licenses/by/4.0/',
  },
  coupe: {
    author: 'mk2design',
    licence: 'CC-BY-4.0',
    url: 'https://creativecommons.org/licenses/by/4.0/',
  },
  suv: {
    author: 'Comrade1280',
    licence: 'CC-BY-4.0',
    url: 'https://creativecommons.org/licenses/by/4.0/',
  },
};

/** Skyline silhouettes (x, width, height in a 1000x220 box), shared by
 *  the on-screen backdrop and the download composite. */
const CITY_BUILDINGS = [
  [0, 46, 90],
  [52, 34, 130],
  [92, 58, 78],
  [156, 40, 150],
  [202, 66, 104],
  [274, 38, 168],
  [318, 54, 92],
  [378, 44, 138],
  [428, 70, 84],
  [504, 40, 156],
  [550, 58, 108],
  [614, 36, 176],
  [656, 62, 96],
  [724, 44, 142],
  [774, 56, 88],
  [836, 40, 160],
  [882, 64, 102],
  [952, 48, 128],
] as const;

/**
 * Approved 3D Studio, design-match build (2027-01-01): dark luxury studio
 * with a generated night-city backdrop, VISION header, the selected
 * category's options in a panel on the physical left (exterior colour +
 * finish first), model name / quick look / 360 views / section list on the
 * right, modification categories in a bottom dock, and working actions
 * (details, save, compare, favourite, download, share). The stage is the
 * real GLB model: every option changes the model itself, and a category
 * the model has no part for says so instead of pretending. No catalogue
 * specs are claimed from the model; the right panel shows model facts
 * (triangles, file size, licence) only.
 */
export function StudioApproved({
  locale,
  labels: L,
  catalogLabels,
  car,
  viewerLabels,
}: {
  locale: string;
  labels: StudioLabels;
  /** Both locales: the page shows one and option search matches either. */
  catalogLabels: Record<'ar' | 'en', StudioCatalogLabels>;
  car: string | null;
  viewerLabels: StudioViewerLabels;
}) {
  const ar = locale === 'ar';
  const catalog = catalogLabels[ar ? 'ar' : 'en'];
  const catTitle = (c: StudioCategory) => catalog[c.id]?.title ?? c.id;
  const modelName = (id: string | null) =>
    id === 'suv' ? L.studioSuv : id === 'mazda-3-hatchback' ? L.studioMazda3 : L.studioCoupe;
  const optionLabel = (c: StudioCategory, o: StudioOption) => catalog[c.id]?.options[o.id] ?? o.id;
  const finishLabel = (id: string) => L[`studioFinish${id[0].toUpperCase()}${id.slice(1)}`] ?? id;
  /* Arabic-folded like community/market search: «الكانتارا» finds
     «ألكانتارا», and ة/ه or ى/ي spellings match either way. */
  const matchesQuery = (c: StudioCategory, o: StudioOption, q: string) =>
    !q ||
    foldSearchText(catalogLabels.ar[c.id]?.options[o.id] ?? '').includes(q) ||
    foldSearchText(catalogLabels.en[c.id]?.options[o.id] ?? '').includes(q);
  const [model, setModel] = useState<string | null>(car);
  const [viewer, setViewer] = useState(false);
  const [activeCat, setActiveCat] = useState<string | null>('paint');
  const [panelOpen, setPanelOpen] = useState(true);
  const [infoOpen, setInfoOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [design, setDesign] = useState<StudioDesignState>(emptyDesign);
  const selections = design.selections;
  const customColors = design.customColors;
  const [past, setPast] = useState<StudioDesignState[]>([]);
  const [future, setFuture] = useState<StudioDesignState[]>([]);
  const [saved, setSaved] = useState<SavedDesign[]>([]);
  const [favourite, setFavourite] = useState<string | null>(null);
  const [modelStats, setModelStats] = useState<{ triangles: number; bytes: number } | null>(null);
  const [glUnavailable, setGlUnavailable] = useState(false);
  /* Requested (`model`) vs displayed: the viewer keeps the previous car
     on screen until the requested one loads completely, and reports
     what is actually displayed. Title, credit, stats, unavailable
     categories and the download name follow the displayed car only. */
  const [displayedModel, setDisplayedModel] = useState<string | null>(null);
  const [modelLoading, setModelLoading] = useState(true);
  const [modelLoadError, setModelLoadError] = useState(false);
  /* Change-car chooser as an overlay over the live studio: unmounting
     to the chooser (the old setModel(null)) threw the displayed car
     away before its replacement was even chosen. */
  const [chooserOpen, setChooserOpen] = useState(false);
  /* Secondary tools (undo/redo/reset/summary/info/viewer/change-car)
     live in one menu so the top bar stays the approved dark neon strip:
     exit, wordmark, model name, tools. */
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsButtonRef = useRef<HTMLButtonElement>(null);
  const dockTrackRef = useRef<HTMLElement>(null);
  const chooserRef = useRef<HTMLDivElement>(null);
  /* Roving tabindex for the dock: one Tab stop, arrows move within. */
  const [dockIndex, setDockIndex] = useState(0);
  /* Explicit focus target for the panel: the selected option's id, or
     null for the panel's first focusable element. */
  const panelFocusPending = useRef<string | null | false>(false);
  const modelInfoRef = useRef<HTMLHeadingElement>(null);
  const summaryDialogRef = useRef<HTMLDivElement>(null);
  const compareDialogRef = useRef<HTMLDivElement>(null);
  const snapshotInFlight = useRef(false);
  useStudioDialog(summaryOpen, summaryDialogRef, () => setSummaryOpen(false));
  useStudioDialog(compareOpen, compareDialogRef, () => setCompareOpen(false));
  useStudioDialog(chooserOpen, chooserRef, () => setChooserOpen(false));

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setViewer(params.get('viewer') === '1');
    const token = params.get('d');
    if (token) {
      const shared = decodeDesign(token);
      if (shared) {
        setDesign(shared);
        if (!car) setModel('coupe');
      } else {
        /* A malformed design link is said out loud, not silently swapped
           for the defaults as if it had opened. */
        setNotice(L.studioDesignLinkInvalid);
      }
    }
    try {
      setSaved(parseSavedDesigns(localStorage.getItem(SAVE_KEY)));
      setFavourite(localStorage.getItem(FAVOURITE_KEY));
    } catch {
      /* storage unavailable: the saved list simply starts empty */
    }
    /* Mount only: the shared-design link and the saved list are read once,
       when the studio opens, not re-read over the visitor's edits. */
  }, []);

  /* Closing the panel returns focus to its dock button: the focused
     control inside unmounts, and without this Tab restarted from the
     top of the page. */
  const closePanel = () => {
    setPanelOpen(false);
    const index = STUDIO_CATEGORIES.findIndex((c) => c.id === activeCat);
    if (index >= 0) setDockIndex(index);
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-cat="${activeCat}"]`)?.focus();
    });
  };

  /* Opening the panel from the dock moves focus into it (first
     focusable element); closing returns focus to the dock button
     (closePanel above), so keyboard users are never dropped to the
     page body or left tabbing through a panel they cannot see. */
  useEffect(() => {
    if (!panelOpen || panelFocusPending.current === false) return;
    const target = panelFocusPending.current;
    panelFocusPending.current = false;
    requestAnimationFrame(() => {
      const panel = document.getElementById('studio-panel');
      const chosenOption = target
        ? panel?.querySelector<HTMLElement>(`[data-option="${target}"]`)
        : null;
      const first = Array.from(
        panel?.querySelectorAll<HTMLElement>(DIALOG_FOCUSABLE_SELECTOR) ?? [],
      ).find((el) => el.getClientRects().length > 0);
      (chosenOption ?? first)?.focus({ preventScroll: true });
    });
  }, [panelOpen, activeCat]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      /* One Escape, one layer: the tools menu first, then a typed search
         query (clearing it must not also close the panel under it), then
         the panel — and never the panel behind a modal dialog. */
      if (toolsOpen) {
        setToolsOpen(false);
        toolsButtonRef.current?.focus({ preventScroll: true });
        return;
      }
      if (summaryOpen || compareOpen || chooserOpen || !panelOpen) return;
      const active = document.activeElement;
      if (query && active instanceof HTMLInputElement && active.type === 'search') {
        setQuery('');
        return;
      }
      closePanel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toolsOpen, summaryOpen, compareOpen, chooserOpen, panelOpen, activeCat, query]);

  /* Escape, focus trap and focus restoration for the two modal dialogs
     live in useStudioDialog above. */

  /* Model stats are not cleared on a car switch: they describe the
     displayed car and are replaced only by the viewer's swap callback,
     so a failed switch keeps the displayed car's real numbers. */

  const cat = STUDIO_CATEGORIES.find((c) => c.id === activeCat) ?? null;
  const chosen = useMemo(() => {
    const map: Record<string, StudioOption> = {};
    for (const c of STUDIO_CATEGORIES) map[c.id] = optionOf(c, selections[c.id]);
    return map;
  }, [selections]);
  const stage = useMemo(() => stageFromDesign(design), [design]);
  const requestedKey = (
    model === 'suv' || model === 'mazda-3-hatchback' ? model : 'coupe'
  ) as StudioModelKey;
  const displayedKey = (
    displayedModel === 'suv' || displayedModel === 'mazda-3-hatchback' || displayedModel === 'coupe'
      ? displayedModel
      : null
  ) as StudioModelKey | null;
  /* Categories gate on the car on screen; before the first load lands
     there is no displayed car, so the requested one is the only claim. */
  const unavailable = unavailableCategories(displayedKey ?? requestedKey);

  const lastCustomColour = useRef<{ catId: string; at: number } | null>(null);

  function apply(next: StudioDesignState, coalesce = false) {
    if (!coalesce) setPast((p) => [...p.slice(-49), design]);
    setFuture([]);
    setDesign(next);
    /* A stale «saved»/copied notice must not claim the edited design
       is the saved one. */
    setNotice(null);
  }

  function pick(catId: string, optionId: string) {
    lastCustomColour.current = null;
    const nextCustom = { ...customColors };
    delete nextCustom[catId];
    /* A paint whose name promises a finish (metallic/pearl/gloss/matte)
       sets that finish in the same apply — one undo step restores both
       colour and finish, and the car never renders «Matte Blue» gloss. */
    const option = STUDIO_CATEGORIES.find((c) => c.id === catId)?.options.find(
      (o) => o.id === optionId,
    );
    apply({
      ...design,
      selections: { ...selections, [catId]: optionId },
      customColors: nextCustom,
      ...(catId === 'paint' && option?.finish ? { finish: option.finish } : {}),
    });
  }

  function resetSection(catId: string) {
    lastCustomColour.current = null;
    const nextCustom = { ...customColors };
    delete nextCustom[catId];
    apply({
      ...design,
      /* The category default, not its first option: environment opens
         on env-8 (city night), so resetting it to options[0] (white
         studio) was a change dressed as a reset. Paint reset also
         returns the finish to gloss. */
      selections: { ...selections, [catId]: STUDIO_DEFAULTS[catId] },
      customColors: nextCustom,
      ...(catId === 'paint' ? { finish: 'gloss' } : {}),
    });
  }

  function pickFinish(finish: string) {
    apply({ ...design, finish });
  }

  function pickCustomColour(catId: string, colour: string) {
    /* Dragging the colour picker fires onChange continuously; one drag is
       one undo step, not fifty shades evicting real edits from history. */
    const now = Date.now();
    const last = lastCustomColour.current;
    const coalesce = Boolean(last && last.catId === catId && now - last.at < 1000);
    lastCustomColour.current = { catId, at: now };
    apply({ ...design, customColors: { ...customColors, [catId]: colour } }, coalesce);
  }

  function undo() {
    lastCustomColour.current = null;
    const prev = past[past.length - 1];
    if (!prev) return;
    setFuture((f) => [design, ...f]);
    setPast(past.slice(0, -1));
    setDesign(prev);
    setNotice(null);
  }
  function redo() {
    lastCustomColour.current = null;
    const next = future[0];
    if (!next) return;
    setPast((p) => [...p, design]);
    setFuture(future.slice(1));
    setDesign(next);
    setNotice(null);
  }

  async function share() {
    /* The link names the car on screen, never a requested car that is
       still loading or failed to load. */
    if (!displayedKey) return;
    const token = encodeDesign(design);
    const url = `${window.location.origin}/${locale}/studio?car=${displayedKey}&d=${token}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'VISION 3D Studio', url });
        return;
      }
      throw new Error('no-share');
    } catch (error) {
      /* Cancelling the system share sheet is a decision, not a failure:
         do not force a clipboard copy the visitor just declined. */
      if (error instanceof Error && error.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(url);
        setNotice(L.studioCopied);
      } catch {
        setNotice(url);
      }
    }
  }

  function save() {
    try {
      /* Re-read storage so the cap is enforced against what is actually
         saved (another tab included), not just this tab's state. A raw
         value past the parse ceiling is refused, never overwritten. */
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw && raw.length > MAX_SAVED_RAW_CHARS) {
        /* The stored list itself is past the readable ceiling: refuse
           without overwriting it, and say that is why nothing saved. */
        setNotice(L.studioSaveListTooLarge ?? L.studioSaveFailed);
        return;
      }
      const entry: SavedDesign = { model: displayedKey, savedAt: Date.now(), design };
      const plan = planSavedDesigns(parseSavedDesigns(raw), entry);
      if (!plan.ok) {
        /* At the count/size cap: refuse and say which cap stopped the
           save; older designs are never evicted silently to make room.
           The visitor deletes one from the summary, then saves again. */
        setNotice(
          plan.reason === 'count'
            ? saveLimitNotice(L)
            : (L.studioSaveListTooLarge ?? L.studioSaveFailed),
        );
        return;
      }
      localStorage.setItem(SAVE_KEY, plan.serialized);
      setSaved(plan.list);
      setNotice(L.studioSaved);
    } catch {
      /* The browser refused the write (storage unavailable or full):
         this build was not saved, and the notice says so instead of
         reading as a saved design. */
      setNotice(L.studioBuildSaveFailed ?? L.studioSaveFailed);
    }
  }

  function loadSaved(entry: SavedDesign) {
    if (entry.model) setModel(entry.model);
    apply(sanitizeDesign(entry.design));
    setSummaryOpen(false);
    setNotice(L.studioSavedLoaded);
  }

  function deleteSaved(entry: SavedDesign, index: number) {
    try {
      /* Re-read like save() does: this tab's list may predate another
         tab's saves/deletes, and writing it back wholesale would drop
         the new and resurrect the deleted. An unreadable stored list is
         refused, never overwritten. */
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw && raw.length > MAX_SAVED_RAW_CHARS) {
        setNotice(L.studioSaveListTooLarge ?? L.studioSaveFailed);
        return;
      }
      const list = removeSavedDesign(parseSavedDesigns(raw), entry);
      localStorage.setItem(SAVE_KEY, JSON.stringify(list));
      setSaved(list);
      /* The pressed delete button unmounts with its row; focus moves to
         the next saved design's delete button (or the previous one when
         the last row went, or the dialog close when none remain) instead
         of dropping to the page body. */
      requestAnimationFrame(() => {
        const dialog = summaryDialogRef.current;
        const deletes = Array.from(
          dialog?.querySelectorAll<HTMLElement>('[data-delete-saved]') ?? [],
        );
        const target =
          deletes[Math.min(index, deletes.length - 1)] ??
          dialog?.querySelector<HTMLElement>('.studio-panel-close');
        target?.focus();
      });
    } catch {
      setNotice(L.studioSaveFailed);
    }
  }

  const favouriteToken = displayedKey ? `${displayedKey}:${encodeDesign(design)}` : '';
  const isFavourite = favourite === favouriteToken;
  function toggleFavourite() {
    if (!displayedKey) return;
    try {
      if (isFavourite) {
        localStorage.removeItem(FAVOURITE_KEY);
        setFavourite(null);
      } else {
        localStorage.setItem(FAVOURITE_KEY, favouriteToken);
        setFavourite(favouriteToken);
      }
    } catch {
      setNotice(L.studioSaveFailed);
    }
  }

  /* A replacement-wheel GLB failed: previous wheels stayed on the car, so
     revert the wheels selection to that design, keeping rim colour/finish
     (24 options = 3 designs x colour/finish blocks of 3). */
  function onWheelDesignFailed(previous: 'original' | 'aero' | 'spoke') {
    const wheelsCat = STUDIO_CATEGORIES.find((c) => c.id === 'wheels');
    const current = wheelsCat?.options.find((o) => o.id === selections.wheels);
    if (!wheelsCat || !current) return;
    const block = Math.floor((current.variant ?? 0) / 3) * 3;
    const designIndex = ['original', 'aero', 'spoke'].indexOf(previous);
    const target = wheelsCat.options[block + designIndex];
    if (target && target.id !== selections.wheels) {
      setDesign({ ...design, selections: { ...selections, wheels: target.id } });
    }
  }

  function camera(code: string) {
    window.dispatchEvent(new CustomEvent('gap:set-design', { detail: { camera: code } }));
  }

  /* Download is closed while a switch is loading or has failed, and
     until a car is displayed at all: the picture and its file name
     must be the displayed car under the current design, never the
     previous car exported as the requested one. */
  const downloadDisabled =
    glUnavailable ||
    modelLoading ||
    modelLoadError ||
    !displayedKey ||
    requestedKey !== displayedKey;

  function download() {
    if (downloadDisabled || !displayedKey) return;
    const downloadModel = displayedKey;
    /* One snapshot at a time: a second click while the first is rendering
       would stack listeners and download twice from one result. */
    if (snapshotInFlight.current) return;
    snapshotInFlight.current = true;
    const onResult = (e: Event) => {
      window.removeEventListener('gap:snapshot:result', onResult);
      snapshotInFlight.current = false;
      const detail = (e as CustomEvent<{ dataUrl: string; error: string }>).detail;
      if (!detail?.dataUrl || !isSnapshotDataUrlWithinCap(detail.dataUrl)) {
        /* Past the snapshot size cap (studio-limits) is its own message —
           the picture rendered but was too large to hand over — while a
           missing/failed render keeps the generic one. Either way the
           refusal is out loud and nothing is downloaded. */
        setNotice(
          detail?.error === 'snapshot-too-large' ||
            (detail?.dataUrl && !isSnapshotDataUrlWithinCap(detail.dataUrl))
            ? snapshotTooLargeNotice(L)
            : L.studioSnapshotFailed,
        );
        return;
      }
      /* The canvas is transparent over the generated backdrop, so the
         download composites the same gradient + credit under the car. */
      const img = new Image();
      img.onload = () => {
        if (!isSnapshotSizeWithinCap(img.width, img.height)) {
          setNotice(snapshotTooLargeNotice(L));
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setNotice(L.studioSnapshotFailed);
          return;
        }
        const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
        grad.addColorStop(0, stage.env.sky[0]);
        grad.addColorStop(1, stage.env.sky[1]);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        /* City themes show a skyline behind the car on screen; the
           download composites the same silhouettes instead of quietly
           dropping them to a bare gradient. */
        if (stage.env.city) {
          const sx = canvas.width / 1000;
          const sy = (canvas.height * 0.48) / 220;
          const base = canvas.height;
          ctx.fillStyle = stage.env.glow;
          ctx.globalAlpha = 0.22;
          ctx.beginPath();
          ctx.ellipse(canvas.width / 2, base, canvas.width * 0.52, 60 * sy, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          for (const [x, w, h] of CITY_BUILDINGS) {
            ctx.fillStyle = 'rgba(7,13,29,0.88)';
            ctx.fillRect(x * sx, base - h * sy, w * sx, h * sy);
            ctx.fillStyle = 'rgba(255,217,160,0.75)';
            for (let r = 0; r < Math.floor(h / 22); r++) {
              for (let cIdx = 0; cIdx < Math.max(1, Math.floor(w / 16)); cIdx++) {
                if ((x + r * 3 + cIdx * 5) % 3 === 0) {
                  ctx.fillRect(
                    (x + 6 + cIdx * 16) * sx,
                    base - (h - 10 - r * 22) * sy,
                    6 * sx,
                    8 * sy,
                  );
                }
              }
            }
          }
        }
        ctx.drawImage(img, 0, 0);
        const credit = MODEL_CREDIT[downloadModel];
        const creditText = `VISION 3D Studio · ${modelName(downloadModel)} · ${credit.author} · ${credit.licence}`;
        const fontSize = Math.max(14, canvas.width / 60);
        ctx.font = `${fontSize}px sans-serif`;
        /* Readable on every backdrop: white credit text on the light
           environment gradients was near-invisible, so the line sits
           on a dark backing pill in the composite. */
        const textWidth = ctx.measureText(creditText).width;
        ctx.fillStyle = 'rgba(5,9,20,0.78)';
        const pillY = canvas.height - fontSize - 24;
        if (typeof ctx.roundRect === 'function') {
          ctx.beginPath();
          ctx.roundRect(8, pillY, textWidth + 20, fontSize + 16, 10);
          ctx.fill();
        } else {
          ctx.fillRect(8, pillY, textWidth + 20, fontSize + 16);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.fillText(creditText, 18, canvas.height - 18);
        const href = canvas.toDataURL('image/png');
        if (!isSnapshotDataUrlWithinCap(href)) {
          setNotice(snapshotTooLargeNotice(L));
          return;
        }
        const a = document.createElement('a');
        a.href = href;
        a.download = `vision-studio-${downloadModel}.png`;
        a.click();
      };
      img.onerror = () => setNotice(L.studioSnapshotFailed);
      img.src = detail.dataUrl;
    };
    window.addEventListener('gap:snapshot:result', onResult);
    window.dispatchEvent(new CustomEvent('gap:snapshot'));
    /* The viewer chunk may not be listening yet (or may never answer):
       without a timeout the in-flight flag stayed set and every later
       click was swallowed for the rest of the page's life. */
    window.setTimeout(() => {
      if (!snapshotInFlight.current) return;
      snapshotInFlight.current = false;
      window.removeEventListener('gap:snapshot:result', onResult);
      setNotice(L.studioSnapshotFailed);
    }, 5000);
  }

  /* «Dimensions & info» is the model-info section of this panel, not the
     Environment category: bring that section into view and focus it. No
     catalogue dimensions are claimed for the model. */
  function openModelInfo() {
    setInfoOpen(true);
    requestAnimationFrame(() => {
      modelInfoRef.current?.scrollIntoView({ block: 'start' });
      modelInfoRef.current?.focus({ preventScroll: true });
    });
  }

  function openCategory(id: string) {
    setActiveCat(id);
    setPanelOpen(true);
    setQuery('');
    setInfoOpen(false);
  }

  const onModelStateChange = (state: {
    requestedModel: string;
    displayedModel: string | null;
    loading: boolean;
    loadError: boolean;
  }) => {
    setDisplayedModel(state.displayedModel);
    setModelLoading(state.loading);
    setModelLoadError(state.loadError);
    /* The viewer's own model select (viewer mode) is a car switch too:
       keep the requested model in step with it. */
    if (state.requestedModel !== model) setModel(state.requestedModel);
  };

  /* ---- Car selection (entry from home / header, and change-car) ---- */
  /* One chooser, two mounts: as the entry page before any car exists,
     and as a dialog overlay over the live studio when changing car —
     the overlay keeps the viewer (and the displayed car) mounted
     underneath, so cancelling or a failed load of the new car leaves
     the previous car exactly as it was. */
  const renderChooser = (overlay: boolean) => (
    <div
      ref={overlay ? chooserRef : undefined}
      tabIndex={overlay ? -1 : undefined}
      role={overlay ? 'dialog' : undefined}
      aria-modal={overlay ? true : undefined}
      aria-label={overlay ? L.studioChooseTitle : undefined}
      className={`studio-approved studio-chooser${overlay ? ' studio-chooser-overlay' : ''}`}
    >
      <div className="studio-chooser-bar">
        <b className="studio-wordmark">
          VISION <span>3D Studio</span>
        </b>
        {overlay ? (
          <button type="button" className="studio-bar-btn" onClick={() => setChooserOpen(false)}>
            {L.studioClose}
          </button>
        ) : (
          <Link className="btn ghost" href={`/${locale}`}>
            {L.studioExit}
          </Link>
        )}
      </div>
      <div className="wrap studio-chooser-body">
        <h1>{L.studioChooseTitle}</h1>
        <p className="lead">{L.studioChooseLead}</p>
        <div className="studio-chooser-grid">
          {[
            { id: 'mazda-3-hatchback', name: L.studioMazda3 },
            { id: 'coupe', name: L.studioCoupe },
            { id: 'suv', name: L.studioSuv },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              className="studio-chooser-card"
              onClick={() => {
                setModel(m.id);
                setChooserOpen(false);
              }}
            >
              <span className="home-studio-badge studio-chooser-badge">
                <bdi>3D</bdi>
              </span>
              <span className="studio-chooser-art" aria-hidden="true">
                <span className="studio-chooser-v" />
                <CarArt model={m.id} chosen={chosen} customColors={customColors} />
                <span className="studio-chooser-ring" />
              </span>
              <b>{m.name}</b>
              <span>{L.studioReady}</span>
              <span className="studio-chooser-meta">{L.studioChooserMeta}</span>
              <span className="studio-chooser-credit" dir="ltr">
                {MODEL_CREDIT[m.id as StudioModelKey].author} ·{' '}
                {MODEL_CREDIT[m.id as StudioModelKey].licence}
              </span>
            </button>
          ))}
        </div>
        {notice ? (
          <p className="studio-approved-notice" role="status">
            {notice}
          </p>
        ) : null}
        <p className="studio-chooser-note">{L.studioCatalogNote}</p>
        <Link className="btn ghost" href={`/${locale}/cars`}>
          {L.studioBrowseCatalog}
        </Link>
      </div>
    </div>
  );
  if (!model && !viewer) return renderChooser(false);

  const paint = customColors.paint ?? chosen.paint.color ?? '#266ae9';
  /* Categories this model has no part for keep their stored selection
     (it returns when switching back) but never count or list as a change
     on a car that cannot show it. */
  const changed = STUDIO_CATEGORIES.filter(
    (c) => !unavailable.has(c.id) && selections[c.id] !== STUDIO_DEFAULTS[c.id],
  );
  const changedCustom = Object.keys(customColors).filter((id) => !unavailable.has(id));
  /* A category with both a non-default selection and a custom colour is
     one changed category, not two. */
  const changedCount = new Set([
    ...changed.map((c) => c.id),
    ...changedCustom,
    ...(design.finish !== 'gloss' ? ['finish'] : []),
  ]).size;
  const credit = displayedKey ? MODEL_CREDIT[displayedKey] : null;
  const catUnavailable = cat ? unavailable.has(cat.id) : false;

  const actions = (
    <>
      <button type="button" className="studio-action" onClick={() => setSummaryOpen(true)}>
        {L.studioViewDetails}
      </button>
      <button
        type="button"
        className="studio-action is-primary"
        disabled={!displayedKey}
        onClick={save}
      >
        {L.studioSave}
      </button>
      <button type="button" className="studio-action" onClick={() => setCompareOpen(true)}>
        {L.studioCompare}
      </button>
      <button
        type="button"
        className="studio-action"
        aria-pressed={isFavourite}
        disabled={!displayedKey}
        onClick={toggleFavourite}
      >
        {isFavourite ? '♥ ' : '♡ '}
        {isFavourite ? L.studioFavourited : L.studioFavourite}
      </button>
      <button
        type="button"
        className="studio-action"
        disabled={downloadDisabled}
        onClick={download}
      >
        {L.studioDownload}
      </button>
      <button
        type="button"
        className="studio-action"
        disabled={!displayedKey}
        onClick={() => void share()}
      >
        {L.studioShare}
      </button>
    </>
  );

  return (
    <div className="studio-approved">
      <div className="studio-approved-bar">
        <Link className="studio-bar-btn" href={`/${locale}`}>
          {ar ? '→' : '←'} {L.studioExit}
        </Link>
        <b className="studio-wordmark">
          VISION <span>3D Studio</span>
        </b>
        <div className="studio-approved-title">
          {/* The title names the displayed car; while the first car is
              still loading it says so instead of naming a car that is
              not on screen (or that failed to load). */}
          <b>{displayedKey ? modelName(displayedKey) : viewerLabels.loading}</b>
        </div>
        <div className="studio-approved-tools">
          <button
            ref={toolsButtonRef}
            type="button"
            className="studio-bar-btn"
            aria-expanded={toolsOpen}
            aria-haspopup="menu"
            onClick={() => setToolsOpen((o) => !o)}
          >
            {L.studioTools ?? L.studioSummary} ▾
          </button>
          {toolsOpen ? (
            <div className="studio-tools-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setToolsOpen(false);
                  /* Explicit focus target: the dialog captures the tools
                     button as its opener, so closing returns there instead
                     of to the unmounted menu item. */
                  toolsButtonRef.current?.focus({ preventScroll: true });
                  setChooserOpen(true);
                }}
              >
                {L.studioChangeCar}
              </button>
              {viewer ? null : (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!past.length}
                    onClick={() => {
                      undo();
                      setToolsOpen(false);
                    }}
                  >
                    {L.studioUndo}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!future.length}
                    onClick={() => {
                      redo();
                      setToolsOpen(false);
                    }}
                  >
                    {L.studioRedo}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      apply(emptyDesign());
                      setToolsOpen(false);
                    }}
                  >
                    {L.studioReset}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setToolsOpen(false);
                      toolsButtonRef.current?.focus({ preventScroll: true });
                      setSummaryOpen(true);
                    }}
                  >
                    {L.studioSummary}
                    {changedCount ? <span dir="ltr"> ({changedCount})</span> : null}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    aria-expanded={infoOpen}
                    onClick={() => {
                      setToolsOpen(false);
                      openModelInfo();
                    }}
                  >
                    {L.studioInfoToggle}
                  </button>
                </>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setToolsOpen(false);
                  const next = !viewer;
                  setViewer(next);
                  const carKey = displayedKey ?? model ?? 'coupe';
                  const url = next
                    ? `/${locale}/studio?car=${carKey}&viewer=1&d=${encodeDesign(design)}`
                    : `/${locale}/studio?car=${carKey}&d=${encodeDesign(design)}`;
                  window.history.replaceState(null, '', url);
                }}
              >
                {viewer ? L.studioBackToDesign : L.studioViewer3d}
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {notice ? (
        <p className="studio-approved-notice" role="status">
          {notice}
        </p>
      ) : null}

      <div
        className={`studio-approved-stage${!viewer && panelOpen ? ' is-panel-open' : ''}`}
        style={{
          background: `linear-gradient(180deg, ${stage.env.sky[0]} 0%, ${stage.env.sky[1]} 78%)`,
        }}
      >
        {stage.env.city ? <CityBackdrop glow={stage.env.glow} /> : null}
        <HallBackdrop />
        {viewer ? (
          <div data-studio-viewer="1" className="studio-approved-viewer">
            <StudioViewer
              labels={viewerLabels}
              model={requestedKey}
              stage={stage}
              onModelStats={setModelStats}
              onGlStateChange={setGlUnavailable}
              onWheelDesignFailed={onWheelDesignFailed}
              onModelStateChange={onModelStateChange}
            />
          </div>
        ) : (
          <div data-studio-viewer="1" className="studio-approved-viewer studio-design-viewer">
            <StudioViewer
              labels={viewerLabels}
              chrome={false}
              model={requestedKey}
              stage={stage}
              onModelStats={setModelStats}
              onGlStateChange={setGlUnavailable}
              onWheelDesignFailed={onWheelDesignFailed}
              onModelStateChange={onModelStateChange}
            />
          </div>
        )}
        <span className="home-studio-badge studio-stage-badge">3D</span>
        {!viewer ? <span className="studio-drag-hint">{L.studioDrag360}</span> : null}
        {/* Small licence overlay on the scene itself, always visible for
            the displayed model, instead of a full-width bar under it. */}
        {displayedKey && credit ? (
          <p className="studio-credit-overlay" data-model-credit={displayedKey}>
            <span dir="ltr">
              {modelName(displayedKey)} · {credit.author} ·{' '}
              <a href={credit.url} rel="license noopener noreferrer" target="_blank">
                {credit.licence}
              </a>
            </span>
            {displayedKey === 'mazda-3-hatchback' ? (
              <span className="sr-only">{L.studioMazdaCredit}</span>
            ) : null}
          </p>
        ) : null}
      </div>

      {!viewer ? (
        <aside
          className={`studio-info${infoOpen ? ' is-open' : ''}`}
          aria-label={L.studioModelInfo}
        >
          <h2>{displayedKey ? modelName(displayedKey) : viewerLabels.loading}</h2>
          <p className="studio-info-note">{L.studioModelOnlyNote}</p>
          <h3>{L.studioQuickSpecs}</h3>
          <dl className="studio-quick">
            <div>
              <dt>{catTitle(STUDIO_CATEGORIES[0])}</dt>
              <dd>
                <span
                  className="studio-quick-swatch"
                  style={{ background: paint }}
                  aria-hidden="true"
                />
                {customColors.paint ? (
                  <span dir="ltr">{customColors.paint}</span>
                ) : (
                  optionLabel(STUDIO_CATEGORIES[0], chosen.paint)
                )}{' '}
                · {finishLabel(design.finish)}
              </dd>
            </div>
            <div>
              <dt>{catTitle(STUDIO_CATEGORIES[1])}</dt>
              <dd>{optionLabel(STUDIO_CATEGORIES[1], chosen.wheels)}</dd>
            </div>
            <div>
              <dt>{catTitle(STUDIO_CATEGORIES[14])}</dt>
              <dd>{optionLabel(STUDIO_CATEGORIES[14], chosen.environment)}</dd>
            </div>
          </dl>
          <h3>{L.studioView360}</h3>
          <div className="studio-views">
            <button type="button" disabled={glUnavailable} onClick={() => camera('360')}>
              360°
            </button>
            <button
              type="button"
              disabled={glUnavailable}
              onClick={() => camera('exterior_front_quarter')}
            >
              {L.studioFrontView}
            </button>
            <button type="button" disabled={glUnavailable} onClick={() => camera('exterior_side')}>
              {L.studioSideView}
            </button>
            <button type="button" disabled={glUnavailable} onClick={() => camera('exterior_rear')}>
              {L.studioRearView}
            </button>
          </div>
          <h3>{L.studioCabinViews ?? catTitle(STUDIO_CATEGORIES[12])}</h3>
          <div className="studio-views studio-cabin-views">
            {(['interior_driver', 'interior_dashboard', 'interior_seats'] as const).map((code) => (
              <button
                key={code}
                type="button"
                disabled={glUnavailable || unavailable.has('interior')}
                title={unavailable.has('interior') ? viewerLabels.noInterior : undefined}
                onClick={() => camera(code)}
              >
                {viewerLabels.presetCodes[code] ?? code}
              </button>
            ))}
          </div>
          <ul className="studio-sections">
            <li>
              <button type="button" onClick={() => openCategory('paint')}>
                {L.studioExterior}
              </button>
            </li>
            <li>
              <button type="button" onClick={() => openCategory('interior')}>
                {catTitle(STUDIO_CATEGORIES[12])}
              </button>
            </li>
            <li>
              <button type="button" disabled title={L.studioEngineSoundNote}>
                {L.studioEngine} · {L.studioNotAvailable}
              </button>
            </li>
            <li>
              <button type="button" disabled title={L.studioEngineSoundNote}>
                {L.studioSound} · {L.studioNotAvailable}
              </button>
            </li>
            <li>
              <button
                type="button"
                aria-expanded={infoOpen}
                onClick={() => (infoOpen ? setInfoOpen(false) : openModelInfo())}
              >
                {L.studioDimensions}
              </button>
            </li>
          </ul>
          <p className="studio-info-note">{L.studioEngineSoundNote}</p>
          {/* Model facts stay behind the info button: the right panel is
              the transparent overlay from the approved shot, not a spec
              sheet competing with the car. */}
          {infoOpen ? (
            <>
              <h3 ref={modelInfoRef} tabIndex={-1}>
                {L.studioModelInfo}
              </h3>
              <dl className="studio-quick">
                <div>
                  <dt>{L.studioTriangles}</dt>
                  <dd dir="ltr">
                    {modelStats ? modelStats.triangles.toLocaleString('en-US') : '…'}
                  </dd>
                </div>
                <div>
                  <dt>{L.studioFileSize}</dt>
                  <dd dir="ltr">
                    {modelStats ? `${(modelStats.bytes / 1_000_000).toFixed(2)} MB` : '…'}
                  </dd>
                </div>
                <div>
                  <dt>{L.studioLicence}</dt>
                  <dd dir="ltr">
                    {credit ? (
                      <>
                        {credit.author} ·{' '}
                        <a href={credit.url} rel="license noopener noreferrer" target="_blank">
                          {credit.licence}
                        </a>
                      </>
                    ) : (
                      '…'
                    )}
                  </dd>
                </div>
              </dl>
            </>
          ) : null}
        </aside>
      ) : null}

      {!viewer && panelOpen && cat ? (
        <aside
          id="studio-panel"
          className={`studio-panel${cat.id === 'paint' ? ' is-paint' : ''}`}
          aria-label={catTitle(cat)}
        >
          <div className="studio-panel-head">
            <div>
              <h2>{catTitle(cat)}</h2>
              {!catUnavailable ? (
                <span dir="ltr">
                  {cat.options.length} {L.studioOptionsCount}
                </span>
              ) : null}
              <span className="studio-panel-current" role="status">
                {catUnavailable
                  ? L.studioUnavailableTitle
                  : customColors[cat.id]
                    ? customColors[cat.id]
                    : optionLabel(cat, chosen[cat.id])}
              </span>
            </div>
            {!catUnavailable ? (
              <button
                type="button"
                className="studio-linklike"
                disabled={
                  glUnavailable ||
                  (selections[cat.id] === STUDIO_DEFAULTS[cat.id] &&
                    !customColors[cat.id] &&
                    (cat.id !== 'paint' || design.finish === 'gloss'))
                }
                onClick={() => resetSection(cat.id)}
              >
                {L.studioResetSection}
              </button>
            ) : null}
            <button
              type="button"
              className="studio-panel-close"
              aria-label={L.studioClose}
              onClick={closePanel}
            >
              ×
            </button>
          </div>
          {!catUnavailable &&
          ['tyres', 'splitters', 'bumpers', 'grille', 'lights', 'exhaust', 'interior'].includes(
            cat.id,
          ) &&
          L.studioTintOnlyNote ? (
            <p className="studio-unavailable" role="note">
              {L.studioTintOnlyNote}
            </p>
          ) : null}
          {!catUnavailable && cat.id === 'environment' && L.studioEnvironmentNote ? (
            <p className="studio-unavailable" role="note">
              {L.studioEnvironmentNote}
            </p>
          ) : null}
          {catUnavailable ? (
            <p className="studio-unavailable">{L.studioUnavailableBody}</p>
          ) : (
            <>
              <label className="studio-panel-search">
                <span className="sr-only">{L.studioSearchOptions}</span>
                <input
                  type="search"
                  disabled={glUnavailable}
                  placeholder={L.studioSearchOptions}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <div className="studio-options">
                {cat.options
                  .filter((o) => matchesQuery(cat, o, foldSearchText(query.trim())))
                  .map((o) => {
                    const selected = selections[cat.id] === o.id && !customColors[cat.id];
                    return (
                      <button
                        key={o.id}
                        type="button"
                        data-option={o.id}
                        disabled={glUnavailable}
                        aria-pressed={selected}
                        className={selected ? 'studio-option is-on' : 'studio-option'}
                        onClick={() => pick(cat.id, o.id)}
                      >
                        <span
                          className="studio-option-swatch"
                          style={{ background: optionSwatchBackground(cat.id, o) ?? paint }}
                          aria-hidden="true"
                        />
                        <span>{optionLabel(cat, o)}</span>
                        {selected ? <span aria-hidden="true">✓</span> : null}
                      </button>
                    );
                  })}
                {cat.options.every((o) => !matchesQuery(cat, o, foldSearchText(query.trim()))) &&
                query.trim() ? (
                  <p className="studio-no-options">{L.studioNoOptions}</p>
                ) : null}
              </div>
              {(CUSTOM_COLOUR_CATEGORIES as readonly string[]).includes(cat.id) ? (
                <label className="studio-custom-color">
                  <span>
                    {L.studioCustomColor} — {catTitle(cat)}
                    {customColors[cat.id] ? <span dir="ltr"> {customColors[cat.id]}</span> : null}
                  </span>
                  <input
                    type="color"
                    disabled={glUnavailable}
                    aria-label={`${L.studioCustomColor} — ${catTitle(cat)}`}
                    value={customColors[cat.id] ?? chosen[cat.id].color ?? paint}
                    onChange={(e) => pickCustomColour(cat.id, e.target.value)}
                  />
                </label>
              ) : null}
              {cat.id === 'paint' ? (
                <div className="studio-finish" role="group" aria-label={L.studioFinish}>
                  <span>{L.studioFinish}</span>
                  <div className="studio-finish-row">
                    {PAINT_FINISHES.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        disabled={glUnavailable}
                        aria-pressed={design.finish === f.id}
                        className={design.finish === f.id ? 'is-on' : undefined}
                        onClick={() => pickFinish(f.id)}
                      >
                        {finishLabel(f.id)}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </aside>
      ) : null}

      {viewer ? null : (
        <div className="studio-dock-frame">
          <button
            type="button"
            className="studio-dock-arrow"
            aria-label={L.studioDockPrev ?? L.studioCategoriesLabel}
            onClick={() =>
              dockTrackRef.current?.scrollBy({ left: ar ? 320 : -320, behavior: 'smooth' })
            }
          >
            {ar ? '›' : '‹'}
          </button>
          <nav ref={dockTrackRef} className="studio-dock" aria-label={L.studioCategoriesLabel}>
            {STUDIO_CATEGORIES.map((c, index) => {
              const on = activeCat === c.id && panelOpen;
              const isChanged =
                changed.includes(c) || (Boolean(customColors[c.id]) && !unavailable.has(c.id));
              const off = unavailable.has(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  data-cat={c.id}
                  disabled={glUnavailable}
                  /* Disclosure, not a toggle button: aria-expanded says
                   the state; aria-pressed on top of it contradicted it.
                   aria-controls only while the panel exists in the DOM. */
                  aria-expanded={on}
                  aria-controls={panelOpen ? 'studio-panel' : undefined}
                  tabIndex={index === dockIndex ? 0 : -1}
                  onFocus={() => setDockIndex(index)}
                  onKeyDown={(e) => {
                    const next = nextDockIndex(index, STUDIO_CATEGORIES.length, e.key, ar);
                    if (next === null) return;
                    e.preventDefault();
                    setDockIndex(next);
                    document
                      .querySelector<HTMLElement>(`[data-cat="${STUDIO_CATEGORIES[next].id}"]`)
                      ?.focus();
                  }}
                  aria-label={
                    off
                      ? `${catTitle(c)} — ${L.studioUnavailableTitle}`
                      : isChanged
                        ? `${catTitle(c)} — ${L.studioCategoryChanged}`
                        : catTitle(c)
                  }
                  className={`studio-dock-item${on ? ' is-on' : ''}${off ? ' is-off' : ''}`}
                  onClick={() => {
                    if (activeCat === c.id && panelOpen) closePanel();
                    else {
                      /* Opening from the dock: focus moves to the selected
                       option in the panel (explicit target). */
                      panelFocusPending.current = selections[c.id] ?? null;
                      openCategory(c.id);
                    }
                  }}
                >
                  <svg
                    className="ico"
                    viewBox="0 0 24 24"
                    width={22}
                    height={22}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d={c.icon} />
                  </svg>
                  <span>
                    {catTitle(c)}
                    {isChanged ? <span className="studio-dock-changed" aria-hidden="true" /> : null}
                  </span>
                  {off ? (
                    <span className="studio-dock-off-badge">
                      {L.studioUnavailableBadge ?? L.studioNotAvailable}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
          <button
            type="button"
            className="studio-dock-arrow"
            aria-label={L.studioDockNext ?? L.studioCategoriesLabel}
            onClick={() =>
              dockTrackRef.current?.scrollBy({ left: ar ? -320 : 320, behavior: 'smooth' })
            }
          >
            {ar ? '‹' : '›'}
          </button>
        </div>
      )}

      {/* Actions in the bottom bar under the dock, like the approved
          shot, not buried in the right panel. */}
      {viewer ? null : <div className="studio-action-bar">{actions}</div>}

      {compareOpen ? (
        <div
          className="studio-summary-backdrop"
          role="presentation"
          onClick={() => setCompareOpen(false)}
        >
          <div
            ref={compareDialogRef}
            tabIndex={-1}
            className="studio-summary"
            role="dialog"
            aria-modal="true"
            aria-label={L.studioCompareTitle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="studio-panel-head">
              <h2>{L.studioCompareTitle}</h2>
              <button
                type="button"
                className="studio-panel-close"
                aria-label={L.studioClose}
                onClick={() => setCompareOpen(false)}
              >
                ×
              </button>
            </div>
            <ul>
              <li>
                <span>{L.studioFinish}</span>
                <b>
                  {finishLabel('gloss')} ← {finishLabel(design.finish)}
                </b>
              </li>
              {STUDIO_CATEGORIES.filter((c) => !unavailable.has(c.id)).map((c) => {
                const def = optionOf(c, STUDIO_DEFAULTS[c.id]);
                return (
                  <li key={c.id}>
                    <span>{catTitle(c)}</span>
                    <b>
                      {optionLabel(c, def)} ←{' '}
                      {customColors[c.id] ? (
                        <span dir="ltr">{customColors[c.id]}</span>
                      ) : (
                        optionLabel(c, chosen[c.id])
                      )}
                    </b>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : null}

      {summaryOpen ? (
        <div
          className="studio-summary-backdrop"
          role="presentation"
          onClick={() => setSummaryOpen(false)}
        >
          <div
            ref={summaryDialogRef}
            tabIndex={-1}
            className="studio-summary"
            role="dialog"
            aria-modal="true"
            aria-label={L.studioSummary}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="studio-panel-head">
              <h2>{L.studioSummary}</h2>
              <button
                type="button"
                className="studio-panel-close"
                aria-label={L.studioClose}
                onClick={() => setSummaryOpen(false)}
              >
                ×
              </button>
            </div>
            {changed.length === 0 && changedCustom.length === 0 && design.finish === 'gloss' ? (
              <p>{L.studioSummaryEmpty}</p>
            ) : (
              <ul>
                {design.finish !== 'gloss' ? (
                  <li>
                    <span>{L.studioFinish}</span>
                    <b>{finishLabel(design.finish)}</b>
                    <button
                      type="button"
                      className="studio-linklike"
                      onClick={() => {
                        panelFocusPending.current = selections.paint ?? null;
                        openCategory('paint');
                        setSummaryOpen(false);
                      }}
                    >
                      {L.studioEdit}
                    </button>
                  </li>
                ) : null}
                {STUDIO_CATEGORIES.filter(
                  (c) => changed.includes(c) || changedCustom.includes(c.id),
                ).map((c) => (
                  <li key={c.id}>
                    <span>{catTitle(c)}</span>
                    {customColors[c.id] ? (
                      <b dir="ltr">{customColors[c.id]}</b>
                    ) : (
                      <b>{optionLabel(c, chosen[c.id])}</b>
                    )}
                    <button
                      type="button"
                      className="studio-linklike"
                      onClick={() => {
                        panelFocusPending.current = selections[c.id] ?? null;
                        openCategory(c.id);
                        setSummaryOpen(false);
                      }}
                    >
                      {L.studioEdit}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <h3>{L.studioSavedDesigns}</h3>
            {saved.length === 0 ? (
              <p>{L.studioSavedEmpty}</p>
            ) : (
              <ul>
                {saved.map((entry, i) => (
                  <li key={`${entry.savedAt}-${i}`}>
                    <span>
                      {modelName(entry.model)}
                      {entry.savedAt ? ` · ${new Date(entry.savedAt).toLocaleString(locale)}` : ''}
                    </span>
                    <button
                      type="button"
                      className="studio-linklike"
                      onClick={() => loadSaved(entry)}
                    >
                      {L.studioLoadDesign}
                    </button>
                    <button
                      type="button"
                      className="studio-linklike"
                      data-delete-saved="1"
                      onClick={() => deleteSaved(entry, i)}
                    >
                      {L.studioDeleteDesign}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
      {chooserOpen ? renderChooser(true) : null}
    </div>
  );
}

/**
 * Night-hall dressing over the backdrop, drawn in code (CSS/SVG only, no
 * photograph): a light arch overhead, glass columns at the sides, a
 * glowing V on the back wall and the fake floor reflection under the
 * turntable ring the viewer draws in three.js.
 */
function HallBackdrop() {
  return (
    <div className="studio-hall" aria-hidden="true">
      <svg
        className="studio-hall-arch"
        viewBox="0 0 1000 220"
        width={1000}
        height={220}
        preserveAspectRatio="none"
        focusable="false"
      >
        <path
          d="M-40 210 C 220 30, 780 30, 1040 210"
          fill="none"
          stroke="#7fc0ff"
          strokeWidth="3"
          opacity="0.75"
        />
        <path
          d="M-40 226 C 220 52, 780 52, 1040 226"
          fill="none"
          stroke="#2f7bff"
          strokeWidth="10"
          opacity="0.22"
        />
      </svg>
      <span className="studio-hall-v" />
      <span className="studio-hall-column is-start" />
      <span className="studio-hall-column is-end" />
      <span className="studio-hall-reflection" />
    </div>
  );
}

/**
 * Generated night-city backdrop (CSS/SVG silhouette + lit windows) drawn
 * behind the transparent canvas. It is decoration generated in code, not a
 * photograph, and is labelled as such by being part of the studio scene.
 */
function CityBackdrop({ glow }: { glow: string }) {
  const buildings = CITY_BUILDINGS;
  return (
    <svg
      className="studio-city"
      viewBox="0 0 1000 220"
      width={1000}
      height={220}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse cx="500" cy="215" rx="520" ry="60" fill={glow} opacity="0.22" />
      {buildings.map(([x, w, h], i) => (
        <g key={i}>
          <rect x={x} y={220 - h} width={w} height={h} fill="#070d1d" opacity="0.88" />
          {Array.from({ length: Math.floor(h / 22) }, (_, r) =>
            Array.from({ length: Math.max(1, Math.floor(w / 16)) }, (_, c) =>
              (i * 7 + r * 3 + c * 5) % 3 === 0 ? (
                <rect
                  key={`${r}-${c}`}
                  x={x + 6 + c * 16}
                  y={220 - h + 10 + r * 22}
                  width="6"
                  height="8"
                  fill="#ffd9a0"
                  opacity={0.55 + ((i + r + c) % 3) * 0.18}
                />
              ) : null,
            ),
          )}
        </g>
      ))}
      <rect x="0" y="214" width="1000" height="6" fill="#04070f" />
    </svg>
  );
}

/** Chooser silhouette only; the stage itself is the real GLB model. */
function CarArt({
  model,
  chosen,
  customColors,
}: {
  model: string;
  chosen: Record<string, StudioOption>;
  customColors: Record<string, string>;
}) {
  const paint = customColors.paint ?? chosen.paint.color ?? '#266ae9';
  const suv = model === 'suv';
  const hatch = model === 'mazda-3-hatchback';
  const body = hatch
    ? 'M34 192 C70 184 112 178 152 170 L206 116 C230 94 268 82 322 82 L428 82 C472 82 502 104 528 134 L552 152 C566 162 570 176 564 192 L556 208 L488 208 A48 48 0 0 0 392 208 L208 208 A48 48 0 0 0 112 208 L46 208 C34 208 26 198 34 192 Z'
    : suv
      ? 'M40 190 C60 178 84 172 112 168 L150 104 C162 84 186 72 224 70 L392 70 C436 70 468 92 496 126 L536 146 C556 156 564 168 560 190 L552 208 L486 208 A48 48 0 0 0 390 208 L206 208 A48 48 0 0 0 110 208 L52 208 C40 208 34 198 40 190 Z'
      : 'M30 192 C72 182 116 176 158 168 L216 112 C238 92 272 82 320 82 L402 82 C446 82 480 102 510 132 L548 150 C566 160 570 176 564 192 L556 208 L488 208 A48 48 0 0 0 392 208 L208 208 A48 48 0 0 0 112 208 L44 208 C32 208 24 198 30 192 Z';
  return (
    <svg
      className="studio-car-art"
      viewBox="0 0 600 280"
      width={600}
      height={280}
      role="img"
      aria-label="VISION 3D"
    >
      <ellipse cx="300" cy="248" rx="260" ry="16" fill="#000000" opacity="0.35" />
      <path d={body} fill={paint} stroke="#ffffff" strokeOpacity="0.25" strokeWidth="2" />
      {[160, 440].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="208" r="34" fill="#14171c" />
          <circle cx={cx} cy="208" r="19" fill="none" stroke="#c8ccd2" strokeWidth="6" />
          <circle cx={cx} cy="208" r="6" fill="#c8ccd2" />
        </g>
      ))}
    </svg>
  );
}
