'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { foldSearchText } from '@/lib/search-fold';

export { foldSearchText };

export interface SearchSuggestion {
  value: string;
  label: string;
  group: 'make' | 'model' | 'recent' | 'part';
  /* Parts suggestions leave the car search: choosing one opens the parts
     market with that market name instead of submitting the car form. */
  href?: string;
  keywords?: string;
  /* One real sub-line under the name (the make a model belongs to, how many
     models a make carries, the part group): never a price, never invented. */
  detail?: string;
  /* Lazy endpoint rows carry the count; the host's template words it. */
  modelCount?: number;
}

/**
 * Approved design 11: grouped instant suggestions from catalogue facets the
 * page already loaded. No extra request and no invented make/model/price.
 * The native datalist remains the no-JavaScript fallback; once hydrated it is
 * detached so the browser list and this listbox never open together.
 */
export function SearchAutocomplete({
  id,
  name = 'q',
  defaultValue = '',
  placeholder,
  maxLength,
  dir,
  suggestions,
  lazySuggestionsUrl,
  makeLabel,
  modelLabel,
  recentLabel,
  clearLabel,
  partLabel = '',
  clearInputLabel = '',
  removeRecentLabel = '',
  keyboardHintsLabel = '',
  noSuggestionsLabel = '',
  viewAllLabel = '',
  viewAllHref = '',
  makeDetailTemplate = '',
}: {
  id: string;
  name?: string;
  defaultValue?: string;
  placeholder?: string;
  maxLength?: number;
  dir?: 'auto' | 'ltr' | 'rtl';
  suggestions: SearchSuggestion[];
  /* Make/model suggestions fetched once on first focus instead of travelling
     in the page: the home page used to serialize every make and model (and a
     datalist copy) into its HTML for a list most visitors never open. The
     endpoint is the header search's own /api/search/suggestions. Inline
     `suggestions` still carry the groups the endpoint does not know (parts).
     Without JavaScript the form remains a plain free-text search; the
     datalist fallback then holds only the inline groups. */
  lazySuggestionsUrl?: string;
  makeLabel: string;
  modelLabel: string;
  recentLabel: string;
  clearLabel: string;
  partLabel?: string;
  clearInputLabel?: string;
  removeRecentLabel?: string;
  keyboardHintsLabel?: string;
  noSuggestionsLabel?: string;
  viewAllLabel?: string;
  viewAllHref?: string;
  makeDetailTemplate?: string;
}) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  /* Recent searches are scoped: a parts query («بوجيهات») must not surface
     in the car search and run as an empty car query, or the reverse. */
  const recentKey = id.includes('part')
    ? 'vision-recent-searches:parts'
    : 'vision-recent-searches:cars';
  const listId = `${id}-listbox-${reactId}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue);
  /* The URL is the state: clearing the q chip or pressing Back changes
     defaultValue, and the field must follow instead of showing the old
     query over unfiltered results. */
  useEffect(() => setValue(defaultValue), [defaultValue]);
  const [open, setOpen] = useState(false);
  const [lazySuggestions, setLazySuggestions] = useState<SearchSuggestion[]>([]);
  const [lazyState, setLazyState] = useState<'idle' | 'loading' | 'loaded' | 'failed'>('idle');
  const lazyAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => lazyAbortRef.current?.abort(), []);
  function loadLazySuggestions(allowRetry = false) {
    /* A failed load is not final: the next focus/open retries it. Typing
       does not, so a dead endpoint is not hit per keystroke. */
    if (!lazySuggestionsUrl) return;
    if (lazyState !== 'idle' && !(allowRetry && lazyState === 'failed')) return;
    setLazyState('loading');
    const controller = new AbortController();
    lazyAbortRef.current = controller;
    fetch(lazySuggestionsUrl, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { suggestions?: unknown };
        const rows = Array.isArray(body.suggestions) ? body.suggestions : [];
        setLazySuggestions(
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
        setLazyState('loaded');
      })
      .catch((error: unknown) => {
        /* A failed load invents nothing: inline groups and free text keep
           working, and no "no suggestions" claim is made for a list that
           never arrived. */
        if (error instanceof Error && error.name === 'AbortError') {
          setLazyState('idle');
          return;
        }
        setLazyState('failed');
      });
  }
  const [active, setActive] = useState(-1);
  const [hydrated, setHydrated] = useState(false);
  /* Design 11 recent searches: local only, the visitor's own past queries,
     shown on an empty field with a clear action. Nothing leaves the device. */
  const [recent, setRecent] = useState<{ value: string; href?: string }[]>([]);

  useEffect(() => {
    setHydrated(true);
    try {
      const stored = JSON.parse(localStorage.getItem(recentKey) ?? '[]');
      if (Array.isArray(stored))
        setRecent(
          stored
            .map((v) =>
              typeof v === 'string'
                ? { value: v }
                : v && typeof v === 'object' && typeof v.value === 'string'
                  ? { value: v.value, href: typeof v.href === 'string' ? v.href : undefined }
                  : null,
            )
            .filter((v): v is { value: string; href?: string } => !!v && !!v.value.trim())
            .slice(0, 6),
        );
    } catch {
      /* storage unavailable: no recent list, search still works */
    }
  }, []);

  function remember(query: string, href?: string) {
    const clean = query.trim().slice(0, 64);
    if (!clean) return;
    setRecent((prev) => {
      const next = [
        { value: clean, href },
        ...prev.filter((v) => foldSearchText(v.value) !== foldSearchText(clean)),
      ].slice(0, 6);
      try {
        localStorage.setItem(recentKey, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  function removeRecent(entryValue: string) {
    /* The list shrinks under the keyboard cursor: a stale active index
       would point aria-activedescendant at nothing and Enter at
       undefined. */
    setActive(-1);
    setRecent((prev) => {
      const next = prev.filter((v) => foldSearchText(v.value) !== foldSearchText(entryValue));
      try {
        localStorage.setItem(recentKey, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  function clearRecent() {
    setActive(-1);
    setRecent([]);
    try {
      localStorage.removeItem(recentKey);
    } catch {
      /* ignore */
    }
  }

  /* A plain form submit (button or Enter) is a search too. */
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const onSubmit = () => remember(inputRef.current?.value ?? '');
    form.addEventListener('submit', onSubmit);
    return () => form.removeEventListener('submit', onSubmit);
  }, [hydrated]);

  const matches = useMemo(() => {
    const needle = foldSearchText(value);
    if (!needle)
      return recent.map((entry): SearchSuggestion => ({
        value: entry.value,
        label: entry.value,
        group: 'recent' as const,
        href: entry.href,
      }));
    const words = needle.split(' ').filter(Boolean);
    const ranked = [...lazySuggestions, ...suggestions]
      .map((suggestion, index) => {
        const haystack = foldSearchText(
          `${suggestion.value} ${suggestion.label} ${suggestion.keywords ?? ''}`,
        );
        /* Word order must not matter («كورولا تويوتا» finds Toyota Corolla):
           every query word must appear, ranked by the first word's place. */
        const at = words.every((word) => haystack.includes(word)) ? haystack.indexOf(words[0]) : -1;
        return { suggestion, index, at };
      })
      .filter((row) => row.at >= 0)
      .sort(
        (a, b) =>
          a.at - b.at ||
          (a.suggestion.group === b.suggestion.group
            ? a.index - b.index
            : a.suggestion.group === 'make'
              ? -1
              : 1),
      )
      .map((row) => row.suggestion);
    const makes = ranked.filter((s) => s.group === 'make').slice(0, 4);
    const models = ranked.filter((s) => s.group === 'model').slice(0, 6);
    const parts = ranked.filter((s) => s.group === 'part').slice(0, 4);
    /* Recent searches stay while typing (design 11), filtered by the same
       needle, instead of vanishing after the first character. */
    const recentMatches = recent
      .filter((entry) => {
        const haystack = foldSearchText(entry.value);
        return words.every((word) => haystack.includes(word));
      })
      .slice(0, 3)
      .map((entry): SearchSuggestion => ({
        value: entry.value,
        label: entry.value,
        group: 'recent' as const,
        href: entry.href,
      }));
    return [...recentMatches, ...makes, ...models, ...parts];
  }, [lazySuggestions, suggestions, value, recent]);

  const visible = open && matches.length > 0;
  /* Typing with no match used to close the list silently, leaving the
     visitor unsure whether search worked at all (design 11). */
  const showNoSuggestions =
    open &&
    hydrated &&
    value.trim().length > 0 &&
    !matches.length &&
    !!noSuggestionsLabel &&
    /* Not while the lazy list is still on its way, and not if it failed:
       "no suggestions" would be a claim about a list we have not seen. */
    (!lazySuggestionsUrl || lazyState === 'loaded');

  function choose(suggestion: SearchSuggestion) {
    remember(suggestion.value, suggestion.href);
    if (suggestion.href) {
      window.location.assign(suggestion.href);
      return;
    }
    setValue(suggestion.value);
    setOpen(false);
    setActive(-1);
    const input = inputRef.current;
    if (!input) return;
    input.value = suggestion.value;
    input.form?.requestSubmit();
  }

  return (
    <span className="search-autocomplete">
      <input
        ref={inputRef}
        id={id}
        type="search"
        name={name}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        dir={dir}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={visible}
        aria-controls={listId}
        aria-activedescendant={
          visible && active >= 0 && active < matches.length ? `${listId}-${active}` : undefined
        }
        list={hydrated ? undefined : `${id}-datalist`}
        onChange={(event) => {
          setValue(event.target.value);
          setOpen(true);
          setActive(-1);
          loadLazySuggestions();
        }}
        onFocus={() => {
          setOpen(true);
          loadLazySuggestions(true);
        }}
        onBlur={(event) => {
          /* Tabbing to the clear/recent-remove buttons inside the
             component must not close the list before they can be used. */
          if (event.currentTarget.parentElement?.contains(event.relatedTarget as Node)) return;
          setOpen(false);
          setActive(-1);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            loadLazySuggestions(true);
            if (!matches.length) return;
            event.preventDefault();
            setOpen(true);
            setActive((current) => {
              const delta = event.key === 'ArrowDown' ? 1 : -1;
              if (current < 0) return delta > 0 ? 0 : matches.length - 1;
              return (current + delta + matches.length) % matches.length;
            });
          } else if (event.key === 'Home' && visible) {
            event.preventDefault();
            setActive(0);
          } else if (event.key === 'End' && visible) {
            event.preventDefault();
            setActive(matches.length - 1);
          } else if (event.key === 'Escape') {
            setOpen(false);
            setActive(-1);
          } else if (event.key === 'Enter' && visible && active >= 0 && matches[active]) {
            event.preventDefault();
            choose(matches[active]);
          }
        }}
      />
      {hydrated && value && clearInputLabel ? (
        <button
          type="button"
          className="search-clear-input"
          aria-label={clearInputLabel}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setValue('');
            setActive(-1);
            setOpen(true);
            inputRef.current?.focus();
          }}
        >
          ×
        </button>
      ) : null}
      {!hydrated ? (
        <datalist id={`${id}-datalist`}>
          {suggestions
            .filter((suggestion) => suggestion.group !== 'part')
            .map((suggestion) => (
              <option key={`${suggestion.group}-${suggestion.value}`} value={suggestion.value} />
            ))}
        </datalist>
      ) : null}
      {showNoSuggestions ? (
        <span className="search-suggestions" role="status">
          <span className="search-suggestion-heading">{noSuggestionsLabel}</span>
        </span>
      ) : null}
      {visible ? (
        <span className="search-suggestions" id={listId} role="listbox">
          {(['recent', 'make', 'model', 'part'] as const).map((group) => {
            const rows = matches
              .map((suggestion, index) => ({ suggestion, index }))
              .filter((row) => row.suggestion.group === group);
            if (!rows.length) return null;
            return (
              <span
                className="search-suggestion-group"
                key={group}
                role="group"
                aria-label={
                  group === 'make'
                    ? makeLabel
                    : group === 'model'
                      ? modelLabel
                      : group === 'part'
                        ? partLabel
                        : recentLabel
                }
              >
                <span className="search-suggestion-heading">
                  <span className="search-suggestion-heading-label" aria-hidden="true">
                    <svg
                      className="ico"
                      viewBox="0 0 24 24"
                      width="15"
                      height="15"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      focusable="false"
                    >
                      {group === 'recent' ? (
                        <path d="M4 12a8 8 0 1 1 2.3 5.6M4 12V7m0 5h5M12 8v4l3 2" />
                      ) : group === 'part' ? (
                        <path d="M12 3l2.2 4.6L19 9l-3.5 3.4.8 4.9L12 15l-4.3 2.3.8-4.9L5 9l4.8-1.4z" />
                      ) : group === 'make' ? (
                        <path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
                      ) : (
                        <path d="M3 15l2-5a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 5M4 15h16v4H4zM7 19v2M17 19v2" />
                      )}
                    </svg>
                    {group === 'make'
                      ? makeLabel
                      : group === 'model'
                        ? modelLabel
                        : group === 'part'
                          ? partLabel
                          : recentLabel}
                  </span>
                  {group === 'recent' ? (
                    <button
                      type="button"
                      className="search-suggestion-clear"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={clearRecent}
                    >
                      {clearLabel}
                    </button>
                  ) : viewAllLabel && viewAllHref ? (
                    <a
                      className="search-suggestion-viewall"
                      href={viewAllHref}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => window.location.assign(viewAllHref)}
                    >
                      {viewAllLabel}
                      <span aria-hidden="true"> ‹</span>
                    </a>
                  ) : null}
                </span>
                {rows.map(({ suggestion, index }) => (
                  <span key={`${group}-${suggestion.value}`} className="search-suggestion-row">
                    <button
                      id={`${listId}-${index}`}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={index === active}
                      className={index === active ? 'is-active' : undefined}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => choose(suggestion)}
                    >
                      <span className="search-suggestion-icon" aria-hidden="true">
                        <svg
                          className="ico"
                          viewBox="0 0 24 24"
                          width="16"
                          height="16"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          focusable="false"
                        >
                          {group === 'recent' ? (
                            <path d="M4 12a8 8 0 1 1 2.3 5.6M4 12V7m0 5h5M12 8v4l3 2" />
                          ) : group === 'part' ? (
                            <circle cx="12" cy="12" r="3.2" />
                          ) : (
                            <path d="M3 15l2-5a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 5M4 15h16v4H4zM7 19v2M17 19v2" />
                          )}
                          {group === 'part' ? (
                            <path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" />
                          ) : null}
                        </svg>
                      </span>
                      <span className="search-suggestion-text">
                        <span dir="auto">{suggestion.label}</span>
                        {suggestion.detail ||
                        (suggestion.modelCount != null && makeDetailTemplate) ? (
                          <small dir="auto">
                            {suggestion.detail ??
                              makeDetailTemplate.replace('{count}', String(suggestion.modelCount))}
                          </small>
                        ) : null}
                      </span>
                      <span className="search-suggestion-chevron" aria-hidden="true">
                        ‹
                      </span>
                    </button>
                    {group === 'recent' && removeRecentLabel ? (
                      <button
                        type="button"
                        className="search-suggestion-remove"
                        aria-label={`${removeRecentLabel}: ${suggestion.label}`}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => removeRecent(suggestion.value)}
                      >
                        ×
                      </button>
                    ) : null}
                  </span>
                ))}
              </span>
            );
          })}
          {keyboardHintsLabel ? (
            <span className="search-suggestion-hints" aria-hidden="true">
              {keyboardHintsLabel}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
