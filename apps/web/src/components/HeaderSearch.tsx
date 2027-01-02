'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import type { SearchSuggestion } from './SearchAutocomplete';

/* The combobox is the same one the home, catalogue and search pages use, but
   the header sits on every page: it is loaded only when a visitor opens the
   header search, so pages that never open it pay nothing for it. */
const SearchAutocomplete = dynamic(
  () => import('./SearchAutocomplete').then((m) => m.SearchAutocomplete),
  { ssr: false },
);

export interface HeaderSearchLabels {
  search: string;
  placeholder: string;
  submit: string;
  close: string;
  loading: string;
  unavailable: string;
  make: string;
  model: string;
  recent: string;
  clear: string;
  clearInput: string;
  removeRecent: string;
  hints: string;
  noSuggestions: string;
  viewAll: string;
  makeModels: string;
}

/**
 * Instant search in the header. The trigger stays a plain link to /search, so
 * without JavaScript it still leads to the search page; with JavaScript it
 * opens a panel instead. Suggestions come from /api/search/suggestions —
 * the catalogue facets the other search boxes already use — fetched once on
 * first open (never per keystroke, so no debounce is needed; the combobox
 * filters locally) and aborted if the panel closes or unmounts mid-flight.
 * While they load, and if they cannot load, the free-text form still works:
 * it submits to /search exactly like the search page's own form. Escape or a
 * press outside closes the panel and returns focus to the trigger.
 */
export function HeaderSearch({ locale, labels }: { locale: string; labels: HeaderSearchLabels }) {
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[] | null>(null);
  const [failed, setFailed] = useState(false);
  const triggerRef = useRef<HTMLAnchorElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const loadedRef = useRef(false);

  function close(returnFocus: boolean) {
    abortRef.current?.abort();
    abortRef.current = null;
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    if (!loadedRef.current) {
      loadedRef.current = true;
      /* A previous failure is not final: reopening retries, and the panel
         shows its loading line again instead of the stale failure. */
      setFailed(false);
      setSuggestions(null);
      const controller = new AbortController();
      abortRef.current = controller;
      fetch('/api/search/suggestions', { signal: controller.signal })
        .then(async (res) => {
          if (!res.ok) throw new Error(String(res.status));
          const body = (await res.json()) as { suggestions?: unknown };
          const rows = Array.isArray(body.suggestions) ? body.suggestions : [];
          setSuggestions(
            rows
              .filter(
                (row): row is SearchSuggestion =>
                  !!row &&
                  typeof row === 'object' &&
                  typeof (row as SearchSuggestion).value === 'string' &&
                  typeof (row as SearchSuggestion).label === 'string' &&
                  ((row as SearchSuggestion).group === 'make' ||
                    (row as SearchSuggestion).group === 'model'),
              )
              .map((row) => ({
                value: row.value,
                label: row.label,
                group: row.group,
                ...(typeof row.detail === 'string' ? { detail: row.detail } : {}),
                ...(typeof row.modelCount === 'number' ? { modelCount: row.modelCount } : {}),
              })),
          );
        })
        .catch((error: unknown) => {
          if (error instanceof Error && error.name === 'AbortError') {
            /* Closed before the answer arrived: allow a retry on next open. */
            loadedRef.current = false;
            return;
          }
          /* Not loaded: the next open retries instead of keeping the
             failure for the whole session. */
          loadedRef.current = false;
          setFailed(true);
          setSuggestions([]);
        });
    }
    /* The combobox chunk loads on open; focus its input once it lands. */
    let tries = 0;
    const timer = window.setInterval(() => {
      const input = panelRef.current?.querySelector<HTMLInputElement>('input[name="q"]');
      if (input) {
        input.focus();
        window.clearInterval(timer);
      } else if (++tries > 40) {
        window.clearInterval(timer);
      }
    }, 50);
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        close(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  useEffect(() => () => abortRef.current?.abort(), []);

  return (
    <>
      <a
        ref={triggerRef}
        className="top-icon header-search-trigger"
        href={`/${locale}/search`}
        aria-label={labels.search}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="header-search-panel"
        onClick={(event) => {
          event.preventDefault();
          if (open) close(false);
          else setOpen(true);
        }}
      >
        <svg
          className="ico"
          viewBox="0 0 24 24"
          width={18}
          height={18}
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="m16.2 16.2 4.3 4.3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </a>
      {open ? (
        <div
          ref={panelRef}
          id="header-search-panel"
          className="header-search-panel"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              close(true);
            }
          }}
        >
          <form
            className="header-search-form"
            method="get"
            action={`/${locale}/search`}
            role="search"
            aria-label={labels.search}
          >
            <label className="header-search-field">
              <span className="sr-only">{labels.placeholder}</span>
              <SearchAutocomplete
                id="vision-header-search"
                name="q"
                placeholder={labels.placeholder}
                maxLength={64}
                dir="auto"
                suggestions={suggestions ?? []}
                makeLabel={labels.make}
                modelLabel={labels.model}
                recentLabel={labels.recent}
                clearLabel={labels.clear}
                clearInputLabel={labels.clearInput}
                removeRecentLabel={labels.removeRecent}
                keyboardHintsLabel={labels.hints}
                /* No false "no suggestions" while the list is still loading
                   or could not load: those states get their own line below. */
                noSuggestionsLabel={suggestions && !failed ? labels.noSuggestions : ''}
                viewAllLabel={labels.viewAll}
                viewAllHref={`/${locale}/cars`}
                makeDetailTemplate={labels.makeModels}
              />
            </label>
            <button className="btn primary header-search-submit" type="submit">
              {labels.submit}
            </button>
            <button
              className="header-search-close"
              type="button"
              aria-label={labels.close}
              onClick={() => close(true)}
            >
              ×
            </button>
          </form>
          {suggestions === null ? (
            <p className="header-search-status" role="status">
              {labels.loading}
            </p>
          ) : failed ? (
            <p className="header-search-status" role="status">
              {labels.unavailable}
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
