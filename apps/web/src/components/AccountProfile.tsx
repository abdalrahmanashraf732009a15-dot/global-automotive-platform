'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { announceSessionLost, onSessionLost } from './session-state';

export type AccountProfileLabels = Record<string, string>;

type Profile = {
  email: string;
  roles: string[];
  localeCode: string | null;
  displayName: string | null;
  handle: string | null;
  bio: string | null;
  countryCode: string | null;
  units: string;
  isPublic: boolean;
};

type State = 'loading' | 'signed-out' | 'forbidden' | 'error' | 'ready';

const WRITE_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'XMLHttpRequest',
} as const;

/**
 * The account page's profile form (branch-review surface; the page only
 * renders it while the account flag is open, and the API refuses otherwise).
 * Every field is stored by PATCH /api/account/profile; email and roles are
 * shown read-only because they are not the user's to change. States are all
 * real: loading, signed out (401), forbidden/closed (403), load error with
 * retry, and save outcomes including a taken handle.
 */
export function AccountProfile({
  locale,
  labels: L,
}: {
  locale: string;
  labels: AccountProfileLabels;
}) {
  const [state, setState] = useState<State>('loading');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [units, setUnits] = useState('metric');
  const [localeCode, setLocaleCode] = useState(locale);
  const [isPublic, setIsPublic] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /* Bumped whenever the profile is cleared: a load/save already in
     flight then belongs to the old session and must not resurrect the
     personal fields after the clear. */
  const sessionGen = useRef(0);
  /* The save in flight, if any: losing/switching the session and
     unmounting cancel it (AbortError exits silently), and its
     presence is the re-entry guard state alone cannot give. */
  const saveController = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      saveController.current?.abort();
      saveController.current = null;
    },
    [],
  );

  const apply = useCallback(
    (p: Profile) => {
      setProfile(p);
      setDisplayName(p.displayName ?? '');
      setHandle(p.handle ?? '');
      setBio(p.bio ?? '');
      setCountryCode(p.countryCode ?? '');
      setUnits(p.units || 'metric');
      setLocaleCode(p.localeCode ?? locale);
      setIsPublic(p.isPublic);
    },
    [locale],
  );

  /* Personal data must not outlive the session: sign-out (or a 401
     anywhere on the page) drops the loaded profile and every field. */
  const clear = useCallback(() => {
    sessionGen.current++;
    saveController.current?.abort();
    saveController.current = null;
    setBusy(false);
    setProfile(null);
    setDisplayName('');
    setHandle('');
    setBio('');
    setCountryCode('');
    setUnits('metric');
    setLocaleCode(locale);
    setIsPublic(false);
    setNotice(null);
    setError(null);
    setState('signed-out');
  }, [locale]);

  useEffect(() => onSessionLost(clear), [clear]);

  const load = useCallback(async () => {
    const gen = sessionGen.current;
    setState('loading');
    try {
      const res = await fetch('/api/account/profile', { cache: 'no-store' });
      if (gen !== sessionGen.current) return;
      if (res.status === 401) return announceSessionLost();
      if (res.status === 403) return setState('forbidden');
      if (!res.ok) return setState('error');
      const body = (await res.json()) as Profile;
      if (gen !== sessionGen.current) return;
      apply(body);
      setState('ready');
    } catch {
      if (gen === sessionGen.current) setState('error');
    }
  }, [apply, clear]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saveController.current) return;
    const controller = new AbortController();
    saveController.current = controller;
    const gen = sessionGen.current;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch('/api/account/profile', {
        method: 'PATCH',
        headers: WRITE_HEADERS,
        body: JSON.stringify({
          displayName: displayName.trim(),
          handle: handle.trim() ? handle.trim().toLowerCase() : undefined,
          bio: bio.trim() || null,
          countryCode: countryCode.trim() ? countryCode.trim().toUpperCase() : null,
          units,
          isPublic,
          localeCode,
        }),
        signal: controller.signal,
      });
      if (gen !== sessionGen.current) return;
      if (res.status === 401) {
        /* The session died under the form: clear everything personal and
           tell the rest of the page, instead of showing a save error
           over data that is no longer this visitor's to see. */
        announceSessionLost();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as Profile & { code?: string };
      if (gen !== sessionGen.current) return;
      if (!res.ok) {
        setError(
          data.code === 'HANDLE_TAKEN'
            ? L.handleTaken
            : data.code === 'DISPLAY_NAME_REQUIRED'
              ? L.displayNameRequired
              : L.profileSaveError,
        );
        return;
      }
      apply(data);
      setNotice(L.profileSaved);
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError') && gen === sessionGen.current)
        setError(L.profileSaveError);
    } finally {
      if (saveController.current === controller) {
        saveController.current = null;
        if (gen === sessionGen.current) setBusy(false);
      }
    }
  }

  /* The rail links to #account-preferences / #account-privacy whenever
     the account surface is open, so those anchors must exist in every
     state — in the ready form they sit on the real sections below, and
     until then they land here, on the card that explains the state,
     instead of being dead links. Exactly one of each id is rendered. */
  const sectionAnchors = (
    <>
      <span id="account-preferences" />
      <span id="account-privacy" />
    </>
  );

  if (state === 'loading') {
    return (
      <>
        {sectionAnchors}
        <p role="status" aria-busy="true">
          {L.profileLoading}
        </p>
      </>
    );
  }
  if (state === 'signed-out') {
    return (
      <>
        {sectionAnchors}
        <p>
          {L.profileSignInPrompt}{' '}
          <Link className="btn primary" href={`/${locale}/sign-in?next=/${locale}/account`}>
            {L.signIn}
          </Link>
        </p>
      </>
    );
  }
  if (state === 'forbidden') {
    return (
      <>
        {sectionAnchors}
        <p role="alert">{L.profileForbidden}</p>
      </>
    );
  }
  if (state === 'error' || !profile) {
    return (
      <>
        {sectionAnchors}
        <p role="alert">
          {L.profileLoadError}{' '}
          <button type="button" className="btn ghost" onClick={() => void load()}>
            {L.retry}
          </button>
        </p>
      </>
    );
  }

  return (
    <form className="profile-form" onSubmit={save}>
      <dl className="profile-facts">
        <div>
          <dt>{L.emailLabel}</dt>
          <dd dir="ltr">{profile.email}</dd>
        </div>
        {profile.roles.length ? (
          <div>
            <dt>{L.rolesLabel}</dt>
            <dd dir="ltr">{profile.roles.join(', ')}</dd>
          </div>
        ) : null}
      </dl>

      {/* No id here: the account page's card body already owns
          #account-profile in every state; a second one made the rail
          link land on whichever duplicate came first. */}
      <div className="profile-grid">
        <label className="auth-lab">
          <span>{L.displayName}</span>
          <input
            type="text"
            autoComplete="name"
            required
            maxLength={80}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </label>
        <label className="auth-lab">
          <span>{L.handle}</span>
          <input
            type="text"
            dir="ltr"
            maxLength={40}
            pattern="[a-z0-9][a-z0-9-]{1,39}"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
          />
          <small>{L.handleHint}</small>
        </label>
        <label className="auth-lab profile-wide">
          <span>{L.bio}</span>
          <textarea maxLength={500} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
        </label>
        <label className="auth-lab">
          <span>{L.country}</span>
          <input
            type="text"
            dir="ltr"
            maxLength={2}
            pattern="[A-Za-z]{2}"
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
          />
          <small>{L.countryHint}</small>
        </label>
      </div>

      <div className="profile-grid" id="account-preferences">
        <label className="auth-lab">
          <span>{L.units}</span>
          <select value={units} onChange={(e) => setUnits(e.target.value)}>
            <option value="metric">{L.unitsMetric}</option>
            <option value="imperial">{L.unitsImperial}</option>
          </select>
        </label>
        <label className="auth-lab">
          <span>{L.localeLabel}</span>
          <select value={localeCode} onChange={(e) => setLocaleCode(e.target.value)}>
            <option value="ar">{L.localeAr}</option>
            <option value="en">{L.localeEn}</option>
          </select>
        </label>
      </div>

      <label className="auth-remember" id="account-privacy">
        <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
        <span>
          {L.isPublic}
          <small className="profile-hint">{L.isPublicHint}</small>
        </span>
      </label>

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
      <button type="submit" className="btn primary" disabled={busy}>
        {busy ? L.savingProfile : L.saveProfile}
      </button>
    </form>
  );
}
