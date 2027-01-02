'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { photoDisplayUrl, uploadedPhotoRef } from '@/lib/photo-url';
import { foldSearchText } from '@/lib/search-fold';
import { useConfirmDialog } from './ConfirmDialog';
import {
  attemptFor,
  contentFingerprint,
  isClientId,
  type ClientAttempt,
} from '@/lib/client-attempt';
import {
  COMMUNITY_DRAFT_KEY,
  announceSessionLost,
  onSessionChanged,
  onSessionLost,
  onSignedOut,
  withSessionLock,
} from './session-state';

export type CommunityLabels = Record<string, string | undefined>;

/** One row of GET /community/posts (snake_case, as the API returns it). */
type ApiPost = {
  id: string;
  body: string;
  image_url: string | null;
  image_alt: string | null;
  created_at: string;
  like_count: number;
  comment_count: number;
  /* Community-viewer surface only: absent while it is closed. */
  author_name?: string | null;
  author_handle?: string | null;
  viewer_mine?: boolean;
  viewer_liked?: boolean;
  viewer_saved?: boolean;
  viewer_reported?: boolean;
};

/** One row of GET /community/posts/:id/comments. */
type ApiComment = {
  id: string;
  body: string;
  created_at: string;
  status?: string;
  heldForReview?: boolean;
  author_name?: string | null;
  author_handle?: string | null;
  viewer_mine?: boolean;
};

const DRAFT_KEY = COMMUNITY_DRAFT_KEY;
/* The viewer's own marks on a row belong to the session that loaded it;
   once that session is gone they come off the row itself, not just out
   of the side Sets — the API fields alone kept the delete button and
   liked/saved/reported states on screen after sign-out. */
function stripPostViewer(post: ApiPost): ApiPost {
  return {
    ...post,
    viewer_mine: undefined,
    viewer_liked: undefined,
    viewer_saved: undefined,
    viewer_reported: undefined,
  };
}
function stripCommentViewer(comment: ApiComment): ApiComment {
  return { ...comment, viewer_mine: undefined };
}

const MAX_CHARS = 2000;
const MAX_IMAGE = 10 * 1024 * 1024;
const WRITE_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'XMLHttpRequest',
} as const;

/**
 * Community feed + composer (approved design), wired to the real API through
 * the same-origin proxy at /api/community/** (see that route handler).
 *
 * What is real here: the feed and comments are read from the API, and
 * publishing, liking, commenting, saving, reporting and deleting are writes
 * the API accepts or refuses. The owner of a post (or an admin) can also
 * delete just its uploaded photo file (حذف ملفات): the post keeps its text. A signed-out write comes back 401 and shows a
 * sign-in prompt with the draft kept — it never claims the post went out.
 * Photos that arrive on a post are shown complete with object-fit: contain,
 * never cropped, text beside the photo on desktop and above it on mobile.
 *
 * A picked photo uploads through POST /community/photos/upload on publish
 * and the returned URL rides on the post, so the photo shown complete in
 * the composer is the photo published beside the text. Upload is
 * branch-review only (photoUploadEnabled): temporary local disk is not
 * durable production storage, so in production the picker is not drawn at
 * all and text publishing carries on; the proxy and API refuse the upload
 * regardless. The feed pages with limit/offset and a load-more button.
 *
 * Viewer state (author, mine/liked/saved/reported, unlike/unsave, and the
 * full-photo viewer) belongs to the community-viewer surface: built for
 * branch review and hard-closed in production until the merge/publish
 * decision. While it is closed the API sends no author or viewer fields,
 * no author name is invented, and delete/liked/saved state is tracked only
 * for what this session itself did, exactly as before. While it is open the
 * API's viewer fields are the truth, so an own post keeps its delete button
 * after a reload and like/save toggle for real.
 *
 * Search and the photo/text filter run over the pages fetched so far.
 *
 * Labels: existing vision/states strings only. Optional labels the i18n
 * owner still has to add (communityLoginRequired, communityPublishedServer,
 * communityImagePreviewNote, communityReport, communityReportPlaceholder,
 * communityReported) are read when present and their controls stay hidden
 * until then — no hardcoded copy in this file.
 */
export function CommunityFeed({
  labels: L,
  locale,
  viewerEnabled = false,
  photoUploadEnabled = false,
  registrationOpen = false,
  postId,
}: {
  labels: CommunityLabels;
  locale: string;
  viewerEnabled?: boolean;
  photoUploadEnabled?: boolean;
  registrationOpen?: boolean;
  /* Approved design 08: render this one post with comments open instead
     of the feed/composer. Share links point at its detail page. */
  postId?: string;
}) {
  const [posts, setPosts] = useState<ApiPost[] | null>(null);
  const { requestConfirm, dialog: confirmDialog } = useConfirmDialog();
  const [loadError, setLoadError] = useState(false);
  const [postNotFound, setPostNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  /* The uploaded URL for the current file: a publish retry after the
     post create failed reuses it instead of storing an orphan copy. */
  const [uploaded, setUploaded] = useState<{ file: File; url: string } | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [alt, setAlt] = useState('');
  const [altOpen, setAltOpen] = useState(false);
  /* Errors, notices and the sign-in prompt are scoped to where the
     action happened (a post id, or null for the composer) and rendered
     beside that action — a like/comment/report failure used to surface
     only at the composer, far from the button that was pressed. */
  type ScopedMessage = { postId: string | null; message: string };
  const [error, setErrorState] = useState<ScopedMessage | null>(null);
  const [notice, setNoticeState] = useState<ScopedMessage | null>(null);
  const [authNeeded, setAuthNeededState] = useState<{ postId: string | null } | null>(null);
  const setError = (message: string | null, postId: string | null = null) =>
    setErrorState(message ? { postId, message } : null);
  const setNotice = (message: string | null, postId: string | null = null) =>
    setNoticeState(message ? { postId, message } : null);
  const setAuthNeeded = (needed: boolean, postId: string | null = null) =>
    setAuthNeededState(needed ? { postId } : null);
  const [dragging, setDragging] = useState(false);
  const [sort, setSort] = useState<'new' | 'top'>('new');
  const [filter, setFilter] = useState<'all' | 'photos' | 'text'>('all');
  const [query, setQuery] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [draftState, setDraftState] = useState<'restored' | 'saved' | 'failed' | null>(null);
  /* Busy is per post AND per action (`${postId}:${action}`): liking one
     post must not freeze every other post's buttons, and the ref mirror
     makes the guard hold against a double press before re-render. */
  const [busyKeys, setBusyKeys] = useState<ReadonlySet<string>>(new Set());
  const busyKeysRef = useRef<Set<string>>(new Set());
  const beginBusy = (postId: string, action: string): boolean => {
    const key = `${postId}:${action}`;
    if (busyKeysRef.current.has(key)) return false;
    busyKeysRef.current.add(key);
    setBusyKeys(new Set(busyKeysRef.current));
    return true;
  };
  const endBusy = (postId: string, action: string) => {
    busyKeysRef.current.delete(`${postId}:${action}`);
    setBusyKeys(new Set(busyKeysRef.current));
  };
  const isBusy = (postId: string, action: string) => busyKeys.has(`${postId}:${action}`);
  const [myPostIds, setMyPostIds] = useState<ReadonlySet<string>>(new Set());
  const [likedIds, setLikedIds] = useState<ReadonlySet<string>>(new Set());
  const [savedIds, setSavedIds] = useState<ReadonlySet<string>>(new Set());
  const [reportedIds, setReportedIds] = useState<ReadonlySet<string>>(new Set());
  const [openComments, setOpenComments] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, ApiComment[]>>({});
  const [commentsLoading, setCommentsLoading] = useState<string | null>(null);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [commentTexts, setCommentTexts] = useState<Record<string, string>>({});
  const [commentSort, setCommentSort] = useState<'newest' | 'oldest'>('newest');
  const [reportOpen, setReportOpen] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [viewerPostId, setViewerPostId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const viewerCardRef = useRef<HTMLDivElement>(null);
  const viewerCloseRef = useRef<HTMLButtonElement>(null);
  const viewerTriggerRef = useRef<HTMLElement | null>(null);
  /* Sequence guards: only the latest feed request / photo read may write
     state. A slow earlier response must not overwrite the sort the visitor
     last chose, append its page to the new list, or resurrect a photo the
     visitor already replaced (designs 08/09). */
  const feedSeq = useRef(0);
  const fileSeq = useRef(0);
  /* Bumped when the session is lost: a feed/comments response that was
     already in flight then carries the old viewer's fields, and must be
     stripped on arrival instead of resurrecting mine/liked/saved. */
  const sessionGen = useRef(0);
  /* Alt restored from a draft described a photo the draft cannot carry:
     the first photo picked after restore must not inherit it. Editing
     the alt field makes it this session's own text again. */
  const restoredAlt = useRef(false);
  const commentsSeq = useRef(new Map<string, number>());
  const latestText = useRef('');
  useEffect(() => {
    latestText.current = text;
  }, [text]);
  const latestAlt = useRef('');
  useEffect(() => {
    latestAlt.current = alt;
  }, [alt]);
  /* The account this session is proven to belong to (GET /api/account/me),
     or null while unproven. The stored draft is owner-bound: it is only
     restored for its proven owner, only written under a proven owner,
     and stays sealed (undisplayed) on 401/network failure. Typing with
     no proven owner lives in memory only, never in localStorage. */
  const provenOwnerRef = useRef<string | null>(null);
  const signedOutRef = useRef(false);
  const proofRef = useRef<{ gen: number; controller: AbortController } | null>(null);
  /* Every community write (publish/like/save/delete/delete-photo/
     comment/report) registers its AbortController under its busy key:
     losing or switching the session — and unmounting — cancels them
     all, so a write issued for the old account cannot land under the
     new one. AbortError is a silent exit, never a failure notice. */
  const writeControllers = useRef(new Map<string, AbortController>());
  const beginWrite = (key: string): AbortController => {
    const controller = new AbortController();
    writeControllers.current.set(key, controller);
    return controller;
  };
  /* Identity-guarded: a write aborted by a session loss must not clear
     the busy/publishing state of the next session's write on the same
     key when its finally eventually runs. */
  const endWrite = (key: string, controller: AbortController): boolean => {
    if (writeControllers.current.get(key) !== controller) return false;
    writeControllers.current.delete(key);
    return true;
  };
  const abortWrites = () => {
    for (const controller of writeControllers.current.values()) controller.abort();
    writeControllers.current.clear();
  };
  const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';
  /* Ref re-entry guards: state alone lets a double press through before
     the re-render lands (publishing / loading-more). */
  const publishingRef = useRef(false);
  const loadingMoreRef = useRef(false);
  /* Idempotent create: one clientId per content fingerprint for the
     composer (persisted in the v2 draft, so a reload mid-publish
     retries the same attempt) and one per post for comments. Any
     edit renews it; success clears it. */
  const postAttemptRef = useRef<ClientAttempt | null>(null);
  const commentAttemptsRef = useRef(new Map<string, ClientAttempt>());

  // The photo picker is offered only while upload is open on this
  // deployment (branch review; hard-closed in production until durable
  // storage is proven) and once its warning label exists, so a photo is
  // never picked only to be dropped silently.
  const photoPreviewOffered = photoUploadEnabled && Boolean(L.communityImagePreviewNote);
  const reportOffered = Boolean(L.communityReport);

  const PAGE = 30;
  const load = useCallback(
    async (nextSort: 'new' | 'top') => {
      const seq = ++feedSeq.current;
      const gen = sessionGen.current;
      setLoading(true);
      try {
        if (postId) {
          const res = await fetch(`/api/community/posts/${postId}`, { cache: 'no-store' });
          if (seq !== feedSeq.current) return;
          if (res.status === 404) {
            setPosts([]);
            setPostNotFound(true);
            setLoadError(false);
            return;
          }
          if (!res.ok) throw new Error(`post ${res.status}`);
          const row = (await res.json()) as ApiPost;
          setPosts([gen === sessionGen.current ? row : stripPostViewer(row)]);
          setHasMore(false);
          setPostNotFound(false);
          setLoadError(false);
          setOpenComments(postId);
          void fetchComments(row);
          return;
        }
        const res = await fetch(`/api/community/posts?sort=${nextSort}&limit=${PAGE}&offset=0`, {
          cache: 'no-store',
        });
        if (seq !== feedSeq.current) return;
        if (!res.ok) throw new Error(`feed ${res.status}`);
        const data = (await res.json()) as { items?: ApiPost[]; hasMore?: boolean } | ApiPost[];
        const loaded = Array.isArray(data) ? data : (data.items ?? []);
        const rows = gen === sessionGen.current ? loaded : loaded.map(stripPostViewer);
        setPosts(rows);
        setHasMore(!Array.isArray(data) && Boolean(data.hasMore));
        setLoadError(false);
      } catch {
        if (seq !== feedSeq.current) return;
        // Keep whatever is already on screen; only a first load has nothing.
        setLoadError(true);
        setPosts((prev) => prev ?? []);
      } finally {
        if (seq === feedSeq.current) setLoading(false);
      }
    },
    // fetchComments is a hoisted declaration; postId is the load input.
    [postId],
  );

  async function loadMore() {
    if (loadingMoreRef.current || loadingMore || !hasMore) return;
    loadingMoreRef.current = true;
    /* Capture, do not advance: a sort change starts a load that advances
       the sequence and thereby invalidates this page request. */
    const seq = feedSeq.current;
    const gen = sessionGen.current;
    setLoadingMore(true);
    try {
      const offset = (posts ?? []).length;
      const res = await fetch(`/api/community/posts?sort=${sort}&limit=${PAGE}&offset=${offset}`, {
        cache: 'no-store',
      });
      if (seq !== feedSeq.current) return;
      if (!res.ok) throw new Error(`feed ${res.status}`);
      const data = (await res.json()) as { items?: ApiPost[]; hasMore?: boolean };
      const loaded = data.items ?? [];
      const rows = gen === sessionGen.current ? loaded : loaded.map(stripPostViewer);
      setPosts((prev) => {
        const seen = new Set((prev ?? []).map((p) => p.id));
        return [...(prev ?? []), ...rows.filter((r) => !seen.has(r.id))];
      });
      setHasMore(Boolean(data.hasMore));
    } catch {
      if (seq === feedSeq.current) setLoadError(true);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    void load(sort);
  }, [load, sort]);

  /* --- Owner-bound draft -------------------------------------------------
     Stored shape v2: {v:2, ownerId, text, alt, savedAt, clientId?,
     clientFingerprint?} — the publish attempt rides in the draft so a
     reload after a lost response retries the same clientId. A v1 draft (no
     owner) is deleted unread — it cannot be attributed to anyone, so
     restoring it could show one account's words to another. Nothing is
     restored or displayed before the session is proven to belong to the
     draft's owner; a 401 or a network failure leaves it sealed. */
  type StoredDraft = { ownerId: string; text: string; alt: string; attempt: ClientAttempt | null };
  function readStoredDraft(): StoredDraft | null {
    let raw: string | null;
    try {
      raw = localStorage.getItem(DRAFT_KEY);
    } catch {
      setDraftState('failed');
      return null;
    }
    if (!raw) return null;
    try {
      const d = JSON.parse(raw) as {
        v?: unknown;
        ownerId?: unknown;
        text?: unknown;
        alt?: unknown;
        clientId?: unknown;
        clientFingerprint?: unknown;
      };
      if (d.v !== 2 || typeof d.ownerId !== 'string' || !d.ownerId)
        throw new Error('unowned draft');
      return {
        ownerId: d.ownerId,
        text: typeof d.text === 'string' ? d.text : '',
        alt: typeof d.alt === 'string' ? d.alt : '',
        attempt:
          isClientId(d.clientId) && typeof d.clientFingerprint === 'string'
            ? { clientId: d.clientId, fingerprint: d.clientFingerprint }
            : null,
      };
    } catch {
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* storage unavailable: nothing persisted to clear */
      }
      return null;
    }
  }

  function persistDraft(ownerId: string, nextText: string, nextAlt: string) {
    try {
      if (!nextText && !nextAlt) {
        localStorage.removeItem(DRAFT_KEY);
        setDraftState(null);
        return;
      }
      const attempt = postAttemptRef.current;
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          v: 2,
          ownerId,
          text: nextText,
          alt: nextAlt,
          savedAt: Date.now(),
          ...(attempt
            ? { clientId: attempt.clientId, clientFingerprint: attempt.fingerprint }
            : {}),
        }),
      );
      setDraftState('saved');
    } catch {
      setDraftState('failed');
    }
  }

  function saveDraft(nextText: string, nextAlt: string) {
    /* Every saveDraft call is a composer edit (text, alt, photo
       removed/replaced): the content changed, so the publish attempt
       renews — the next publish mints a fresh clientId instead of
       replaying/conflicting with the previous content's. */
    postAttemptRef.current = null;
    /* No proven owner: memory only. Persisting now would bind these
       words to whoever proves the session later. */
    const ownerId = provenOwnerRef.current;
    if (!ownerId) {
      setDraftState(null);
      return;
    }
    persistDraft(ownerId, nextText, nextAlt);
  }

  function clearComposerDisplay() {
    postAttemptRef.current = null;
    commentAttemptsRef.current.clear();
    fileSeq.current++;
    latestText.current = '';
    latestAlt.current = '';
    setText('');
    setAlt('');
    setAltOpen(false);
    setImage(null);
    setImageFile(null);
    setUploaded(null);
    setDraftState(null);
  }

  function deleteDraft() {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      setDraftState('failed');
      return;
    }
    clearComposerDisplay();
  }

  /* Prove who the session belongs to, then — and only then — restore a
     matching stored draft. A different proven owner deletes the stored
     draft at once; no proof (401/network) leaves it sealed. Words typed
     while unproven are this session's own: once proof lands they are
     persisted under the proven owner instead of being overwritten by
     the stored draft. A 401 first tries one session renewal under the
     shared lock (the refresh cookie only travels to /api/auth/*, so an
     expired access token alone must not seal a live session's draft);
     proof itself never announces a lost session. */
  async function proveOwner() {
    if (signedOutRef.current) return;
    const gen = sessionGen.current;
    if (proofRef.current?.gen === gen) return;
    proofRef.current?.controller.abort();
    const controller = new AbortController();
    proofRef.current = { gen, controller };
    const me = () => fetch('/api/account/me', { cache: 'no-store', signal: controller.signal });
    try {
      let res = await me();
      if (res.status === 401 && !controller.signal.aborted) {
        const renewed = await withSessionLock(async () => {
          /* No abort signal on the renewal itself: cancelling it after
             the server rotated the refresh token but before its cookie
             landed would leave the browser presenting a rotated-out
             token next time, which revokes the session family. An
             aborted proof simply discards the outcome. */
          const refresh = await fetch('/api/auth/refresh', {
            method: 'POST',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
            cache: 'no-store',
          }).catch(() => null);
          await refresh?.text().catch(() => '');
          return Boolean(refresh?.ok);
        }).catch(() => false);
        if (renewed && !controller.signal.aborted) res = await me();
      }
      if (gen !== sessionGen.current || controller.signal.aborted) return;
      if (!res.ok) {
        provenOwnerRef.current = null;
        return;
      }
      const data = (await res.json().catch(() => null)) as { id?: unknown } | null;
      if (gen !== sessionGen.current || controller.signal.aborted) return;
      if (!data || typeof data.id !== 'string' || !data.id) {
        provenOwnerRef.current = null;
        return;
      }
      const ownerId = data.id;
      provenOwnerRef.current = ownerId;
      setAuthNeeded(false);
      let stored = readStoredDraft();
      if (stored && stored.ownerId !== ownerId) {
        try {
          localStorage.removeItem(DRAFT_KEY);
        } catch {
          /* storage unavailable: nothing persisted to clear */
        }
        stored = null;
      }
      if (latestText.current || latestAlt.current) {
        persistDraft(ownerId, latestText.current, latestAlt.current);
      } else if (stored && (stored.text || stored.alt)) {
        postAttemptRef.current = stored.attempt;
        latestText.current = stored.text;
        latestAlt.current = stored.alt;
        setText(stored.text);
        setAlt(stored.alt);
        restoredAlt.current = Boolean(stored.alt);
        setDraftState('restored');
      }
    } catch {
      /* AbortError and network failure alike: sealed, undisplayed,
         and silent — the next session event re-proves. */
      if (gen === sessionGen.current && !controller.signal.aborted) provenOwnerRef.current = null;
    } finally {
      if (proofRef.current?.controller === controller) proofRef.current = null;
    }
  }

  useEffect(() => {
    /* Delete a v1/unowned draft unread, keep a v2 draft sealed until
       proof, and prove the session before any restore. */
    readStoredDraft();
    void proveOwner();
    return () => {
      proofRef.current?.controller.abort();
      abortWrites();
    };
    // Mount-only: proveOwner/readStoredDraft work through refs.
  }, []);

  /* Sign-out deletes the draft (stored copy included, as before) instead
     of restoring it for the next visitor. A session switch clears the
     composer and its comment/report drafts, but keeps the stored draft
     sealed until re-proof: same owner restores it, a different proven
     owner deletes it. A lost session seals whatever was displayed under
     the proven owner (the stored copy survives for its owner's return)
     and re-proves before anything is restored again; words typed with
     no proven owner are memory-only and stay where they are. */
  useEffect(() => {
    const clearSessionDrafts = () => {
      clearComposerDisplay();
      setCommentTexts({});
      setReportReason('');
      setReportOpen(null);
    };
    const offOut = onSignedOut(() => {
      signedOutRef.current = true;
      provenOwnerRef.current = null;
      proofRef.current?.controller.abort();
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* announceSignedOut already tried; nothing else to do */
      }
      clearSessionDrafts();
    });
    const offChanged = onSessionChanged(() => {
      signedOutRef.current = false;
      provenOwnerRef.current = null;
      clearSessionDrafts();
      void proveOwner();
    });
    return () => {
      offOut();
      offChanged();
    };
    // Mount-only subscriptions; handlers work through refs and setState.
  }, []);
  useEffect(
    () =>
      onSessionLost(() => {
        /* Invalidate in-flight responses and cancel in-flight writes
           first: nothing issued for the old session may land under the
           next one. Busy/publishing reset here, not in the writes'
           finally blocks, which are identity-guarded against clearing
           the next session's state. */
        sessionGen.current++;
        commentAttemptsRef.current.clear();
        abortWrites();
        busyKeysRef.current.clear();
        setBusyKeys(new Set());
        publishingRef.current = false;
        setPublishing(false);
        if (provenOwnerRef.current) clearComposerDisplay();
        provenOwnerRef.current = null;
        /* Then strip the viewer fields off the rows already on screen
           (posts and comments) as well as the side Sets that tracked
           this session's acts, and re-prove before any draft restore. */
        setMyPostIds(new Set());
        setLikedIds(new Set());
        setSavedIds(new Set());
        setReportedIds(new Set());
        setPosts((prev) => (prev ? prev.map(stripPostViewer) : prev));
        setComments((prev) =>
          Object.fromEntries(
            Object.entries(prev).map(([postId, rows]) => [postId, rows.map(stripCommentViewer)]),
          ),
        );
        void proveOwner();
      }),
    // Mount-only subscription; the handler works through refs and setState.
    [],
  );

  function acceptFile(file: File | undefined) {
    if (!file || !photoPreviewOffered) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > MAX_IMAGE) {
      setError(L.communityImageError ?? null);
      return;
    }
    const seq = ++fileSeq.current;
    const replacing = Boolean((imageFile && imageFile !== file) || restoredAlt.current);
    const reader = new FileReader();
    reader.onload = () => {
      if (seq !== fileSeq.current) return;
      /* A replaced photo must not inherit the previous photo's alt
         text or uploaded URL. The draft keeps the newest text, not the
         text captured when the file was picked. */
      if (replacing) {
        restoredAlt.current = false;
        setAlt('');
        setAltOpen(false);
        saveDraft(latestText.current, '');
      }
      setUploaded(null);
      setImage(String(reader.result));
      setImageFile(file);
      setError(null);
    };
    reader.onerror = () => {
      if (seq === fileSeq.current) setError(L.communityImageError ?? null);
    };
    reader.readAsDataURL(file);
  }

  /** A write the API refused: 401 means sign in first, anything else is an
   *  honest failure. Returns true when the caller should stop. */
  function writeFailed(status: number, postId: string | null = null): boolean {
    if (status === 401) {
      /* The session is gone, not just this write: announce it so the
         viewer state here and every other surface on the page (and in
         other tabs) clears, instead of only showing a sign-in prompt
         over the old viewer's marks. The stored draft is kept sealed
         (this is an expiry, not an explicit sign-out) and restored
         only when the same owner is proven again. */
      announceSessionLost();
      setAuthNeeded(true, postId);
      setError(null);
    } else {
      setError(L.communityActionError ?? null, postId);
    }
    setNotice(null);
    return true;
  }

  async function publish() {
    const body = text.trim();
    if (!body || publishingRef.current) return;
    publishingRef.current = true;
    const controller = beginWrite('publish');
    const gen = sessionGen.current;
    setPublishing(true);
    setError(null);
    setNotice(null);
    try {
      // Upload the picked photo first; the post carries its real URL, so
      // what was previewed complete is what gets published. A failed upload
      // stops the publish instead of silently dropping the photo.
      let imageUrl: string | undefined;
      if (imageFile && !photoUploadEnabled) {
        // Never upload while closed, and never drop the picked photo
        // silently either: stop and say the action failed.
        setError(L.communityActionError ?? null);
        return;
      }
      if (imageFile && uploaded?.file === imageFile) {
        imageUrl = uploaded.url;
      } else if (imageFile) {
        const form = new FormData();
        form.append('file', imageFile);
        const up = await fetch('/api/community/photos/upload', {
          method: 'POST',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
          body: form,
          signal: controller.signal,
        });
        if (!up.ok) {
          /* A stale 401 from the previous session must not announce
             this session lost or prompt over the next account. */
          if (gen === sessionGen.current) writeFailed(up.status);
          return;
        }
        imageUrl = ((await up.json()) as { url?: string }).url;
        /* Signed out / switched account while the photo uploaded: the
           post step must not now fire under whoever holds the session. */
        if (gen !== sessionGen.current) return;
        if (!imageUrl) {
          setError(L.communityActionError ?? null);
          return;
        }
        setUploaded({ file: imageFile, url: imageUrl });
      }
      /* One clientId for this exact content: a retry after a lost
         response replays the created post instead of duplicating it.
         Persisted in the draft first, so even a reload mid-publish
         retries the same attempt. */
      const attempt = attemptFor(
        postAttemptRef.current,
        contentFingerprint([body, imageUrl ?? null, imageUrl ? alt.trim() || null : null]),
      );
      postAttemptRef.current = attempt;
      if (provenOwnerRef.current) persistDraft(provenOwnerRef.current, text, alt);
      const res = await fetch('/api/community/posts', {
        method: 'POST',
        headers: WRITE_HEADERS,
        body: JSON.stringify({
          body,
          clientId: attempt.clientId,
          ...(imageUrl ? { imageUrl, imageAlt: alt.trim() || undefined } : {}),
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        if (gen === sessionGen.current) writeFailed(res.status);
        return;
      }
      const row = (await res.json()) as Partial<ApiPost> & {
        status?: string;
        heldForReview?: boolean;
      };
      const viewerCurrent = gen === sessionGen.current;
      if (viewerCurrent) setAuthNeeded(false);
      if (
        row.id &&
        row.status !== 'held' &&
        !row.heldForReview &&
        (!row.status || row.status === 'published')
      ) {
        if (viewerCurrent) setMyPostIds((prev) => new Set(prev).add(row.id as string));
        const created: ApiPost = {
          id: row.id,
          body: row.body ?? body,
          image_url: row.image_url ?? null,
          image_alt: row.image_alt ?? null,
          created_at: row.created_at ?? new Date().toISOString(),
          like_count: row.like_count ?? 0,
          comment_count: row.comment_count ?? 0,
          viewer_mine: viewerCurrent && viewerEnabled ? true : undefined,
          viewer_liked: viewerCurrent && viewerEnabled ? false : undefined,
          viewer_saved: viewerCurrent && viewerEnabled ? false : undefined,
          viewer_reported: viewerCurrent && viewerEnabled ? false : undefined,
        };
        setPosts((prev) => [created, ...(prev ?? []).filter((p) => p.id !== created.id)]);
      } else if (viewerCurrent) {
        await load(sort);
      }
      /* A late success for the previous account must not clear the
         composer, draft or notice state the next account is using. The
         created row above already joined the public list, stripped. */
      if (!viewerCurrent) return;
      /* Success spends the attempt: the same words posted again are a
         new post with a fresh clientId, not a replay of this one. */
      postAttemptRef.current = null;
      setText('');
      setImage(null);
      setImageFile(null);
      setUploaded(null);
      setAlt('');
      setAltOpen(false);
      if (row.status === 'held' || row.heldForReview) {
        if (L.communityHeldForReview) setNotice(L.communityHeldForReview);
      } else if ((!row.status || row.status === 'published') && L.communityPublishedServer)
        setNotice(L.communityPublishedServer);
      /* Only the proven owner's stored draft is spent by publishing;
         a sealed draft whose owner was never proven here is not ours
         to delete. */
      if (provenOwnerRef.current) {
        try {
          localStorage.removeItem(DRAFT_KEY);
          setDraftState(null);
        } catch {
          setDraftState('failed');
        }
      } else {
        setDraftState(null);
      }
    } catch (error) {
      /* Cancelled by a session loss/switch or unmount: silent exit,
         no failure notice and no session-lost announcement. */
      if (!isAbort(error) && gen === sessionGen.current) setError(L.communityActionError ?? null);
    } finally {
      if (endWrite('publish', controller)) {
        publishingRef.current = false;
        setPublishing(false);
      }
    }
  }

  async function act(post: ApiPost, action: 'like' | 'save' | 'delete') {
    const gen = sessionGen.current;
    const wasLiked = likedIds.has(post.id) || Boolean(viewerEnabled && post.viewer_liked);
    const wasSaved = savedIds.has(post.id) || Boolean(viewerEnabled && post.viewer_saved);
    /* One-way while the viewer surface is closed; a real toggle while open. */
    if (action === 'like' && wasLiked && !viewerEnabled) return;
    if (action === 'save' && wasSaved && !viewerEnabled) return;
    const undo =
      viewerEnabled && ((action === 'like' && wasLiked) || (action === 'save' && wasSaved));
    if (!beginBusy(post.id, action)) return;
    const controller = beginWrite(`${post.id}:${action}`);
    setError(null);
    try {
      const res =
        action === 'delete'
          ? await fetch(`/api/community/posts/${post.id}`, {
              method: 'DELETE',
              headers: { 'X-Requested-With': 'XMLHttpRequest' },
              signal: controller.signal,
            })
          : undo
            ? await fetch(`/api/community/posts/${post.id}/${action}`, {
                method: 'DELETE',
                headers: { 'X-Requested-With': 'XMLHttpRequest' },
                signal: controller.signal,
              })
            : await fetch(`/api/community/posts/${post.id}/${action}`, {
                method: 'POST',
                headers: WRITE_HEADERS,
                body: '{}',
                signal: controller.signal,
              });
      if (!res.ok) {
        if (gen === sessionGen.current) writeFailed(res.status, post.id);
        return;
      }
      if (gen === sessionGen.current) setAuthNeeded(false);
      if (action === 'delete') {
        setPosts((prev) => (prev ?? []).filter((p) => p.id !== post.id));
      } else if (action === 'like') {
        const data = (await res.json().catch(() => ({}))) as { likeCount?: number };
        /* Session lost mid-flight: the count is public and still
           updates, but the viewer's own mark must not come back. */
        const viewerCurrent = gen === sessionGen.current;
        if (viewerCurrent)
          setLikedIds((prev) => {
            const next = new Set(prev);
            if (undo) next.delete(post.id);
            else next.add(post.id);
            return next;
          });
        setPosts((prev) =>
          (prev ?? []).map((p) =>
            p.id === post.id
              ? {
                  ...p,
                  like_count: data.likeCount ?? p.like_count + (undo ? -1 : 1),
                  viewer_liked: viewerCurrent && viewerEnabled ? !undo : p.viewer_liked,
                }
              : p,
          ),
        );
      } else {
        const viewerCurrent = gen === sessionGen.current;
        if (viewerCurrent)
          setSavedIds((prev) => {
            const next = new Set(prev);
            if (undo) next.delete(post.id);
            else next.add(post.id);
            return next;
          });
        setPosts((prev) =>
          (prev ?? []).map((p) =>
            p.id === post.id
              ? { ...p, viewer_saved: viewerCurrent && viewerEnabled ? !undo : p.viewer_saved }
              : p,
          ),
        );
      }
    } catch (error) {
      if (!isAbort(error) && gen === sessionGen.current)
        setError(L.communityActionError ?? null, post.id);
    } finally {
      if (endWrite(`${post.id}:${action}`, controller)) endBusy(post.id, action);
    }
  }

  /** حذف صورة المنشور: deletes the uploaded file on the server (ownership
   *  checked by the API, which also clears the post's image_url), then the
   *  post renders as text only. Confirm first; failure is shown, not hidden. */
  async function deletePhoto(post: ApiPost) {
    const gen = sessionGen.current;
    const ref = uploadedPhotoRef(post.image_url);
    if (!ref || !L.communityDeletePhoto) return;
    if (L.communityDeletePhotoConfirm && !(await requestConfirm(L.communityDeletePhotoConfirm)))
      return;
    if (!beginBusy(post.id, 'delete-photo')) return;
    const controller = beginWrite(`${post.id}:delete-photo`);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(ref.proxyUrl, {
        method: 'DELETE',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        signal: controller.signal,
      });
      if (!res.ok) {
        if (gen !== sessionGen.current) return;
        if (res.status === 401) {
          announceSessionLost();
          setAuthNeeded(true, post.id);
        }
        setError(L.communityPhotoDeleteError ?? L.communityActionError ?? null, post.id);
        return;
      }
      setPosts((prev) =>
        (prev ?? []).map((p) =>
          p.id === post.id ? { ...p, image_url: null, image_alt: null } : p,
        ),
      );
      if (gen === sessionGen.current && L.communityPhotoDeleted)
        setNotice(L.communityPhotoDeleted, post.id);
    } catch (error) {
      if (!isAbort(error) && gen === sessionGen.current)
        setError(L.communityPhotoDeleteError ?? L.communityActionError ?? null, post.id);
    } finally {
      if (endWrite(`${post.id}:delete-photo`, controller)) endBusy(post.id, 'delete-photo');
    }
  }

  async function toggleComments(post: ApiPost) {
    if (openComments === post.id) {
      setOpenComments(null);
      return;
    }
    setOpenComments(post.id);
    /* Reopening refetches in the background: the cached list (even an
       empty one) used to be final until a page reload, so new, deleted
       or moderated comments never appeared and the count disagreed. */
    await fetchComments(post, Boolean(comments[post.id]));
  }

  async function fetchComments(post: ApiPost, background = false) {
    /* Sequence guard per post: closing and reopening during a load
       starts a second request, and the slower one's failure must not
       hide the list the faster one already loaded. */
    const gen = sessionGen.current;
    const seq = (commentsSeq.current.get(post.id) ?? 0) + 1;
    commentsSeq.current.set(post.id, seq);
    const current = () => commentsSeq.current.get(post.id) === seq;
    if (!background) {
      setCommentsError(null);
      setCommentsLoading(post.id);
    }
    try {
      const res = await fetch(`/api/community/posts/${post.id}/comments`, {
        cache: 'no-store',
      });
      if (!current()) return;
      if (!res.ok) throw new Error(`comments ${res.status}`);
      const rows = (await res.json()) as ApiComment[];
      if (!current()) return;
      const safeRows = Array.isArray(rows) ? rows : [];
      setComments((prev) => ({
        ...prev,
        [post.id]: gen === sessionGen.current ? safeRows : safeRows.map(stripCommentViewer),
      }));
    } catch {
      /* A background refresh that fails keeps the list already shown
         instead of replacing it with an error. */
      if (current() && !background) setCommentsError(post.id);
    } finally {
      if (current() && !background) setCommentsLoading(null);
    }
  }

  async function submitComment(post: ApiPost) {
    const body = (commentTexts[post.id] ?? '').trim();
    if (!body || !beginBusy(post.id, 'comment')) return;
    const controller = beginWrite(`${post.id}:comment`);
    const gen = sessionGen.current;
    setError(null);
    /* Same idempotent-create attempt as the composer, per post. */
    const attempt = attemptFor(
      commentAttemptsRef.current.get(post.id) ?? null,
      contentFingerprint([post.id, body]),
    );
    commentAttemptsRef.current.set(post.id, attempt);
    try {
      const res = await fetch(`/api/community/posts/${post.id}/comments`, {
        method: 'POST',
        headers: WRITE_HEADERS,
        body: JSON.stringify({ body, clientId: attempt.clientId }),
        signal: controller.signal,
      });
      if (!res.ok) {
        if (gen === sessionGen.current) writeFailed(res.status, post.id);
        return;
      }
      const row = (await res.json()) as ApiComment;
      const viewerCurrent = gen === sessionGen.current;
      if (viewerCurrent) setAuthNeeded(false);
      /* A held comment is not published: appending it (and counting it)
         showed it as live until refresh, when the published-only read
         made it vanish. Show the held notice instead, like held posts. */
      if (viewerCurrent) commentAttemptsRef.current.delete(post.id);
      if (row.status === 'held' || row.heldForReview) {
        if (viewerCurrent && L.communityHeldForReview) setNotice(L.communityHeldForReview, post.id);
      } else if (!row.status || row.status === 'published') {
        /* A replayed comment may already be listed (its first response
           arrived, a later refresh showed it): never append or count
           the same row twice. */
        const alreadyListed = (comments[post.id] ?? []).some((c) => c.id === row.id);
        if (!alreadyListed) {
          setComments((prev) => ({
            ...prev,
            [post.id]: [
              ...(prev[post.id] ?? []),
              gen === sessionGen.current ? row : stripCommentViewer(row),
            ],
          }));
          setPosts((prev) =>
            (prev ?? []).map((p) =>
              p.id === post.id ? { ...p, comment_count: p.comment_count + 1 } : p,
            ),
          );
        }
      } else {
        /* Hidden/removed by moderation since it landed: refresh the
           list instead of showing it as live. */
        void fetchComments(post, true);
      }
      /* Only the account that wrote it loses its comment text; a late
         success must not erase what the next account is typing. */
      if (viewerCurrent) setCommentTexts((prev) => ({ ...prev, [post.id]: '' }));
    } catch (error) {
      if (!isAbort(error) && gen === sessionGen.current)
        setError(L.communityActionError ?? null, post.id);
    } finally {
      if (endWrite(`${post.id}:comment`, controller)) endBusy(post.id, 'comment');
    }
  }

  async function submitReport(post: ApiPost) {
    const reason = reportReason.trim();
    if (!reason || !beginBusy(post.id, 'report')) return;
    const controller = beginWrite(`${post.id}:report`);
    const gen = sessionGen.current;
    setError(null);
    try {
      const res = await fetch(`/api/community/posts/${post.id}/report`, {
        method: 'POST',
        headers: WRITE_HEADERS,
        body: JSON.stringify({ reason }),
        signal: controller.signal,
      });
      if (!res.ok) {
        if (gen === sessionGen.current) writeFailed(res.status, post.id);
        return;
      }
      if (gen === sessionGen.current) {
        setAuthNeeded(false);
        setReportedIds((prev) => new Set(prev).add(post.id));
        setPosts((prev) =>
          (prev ?? []).map((p) => (p.id === post.id ? { ...p, viewer_reported: true } : p)),
        );
        setReportOpen(null);
        setReportReason('');
        if (L.communityReported) setNotice(L.communityReported, post.id);
      }
    } catch (error) {
      if (!isAbort(error) && gen === sessionGen.current)
        setError(L.communityActionError ?? null, post.id);
    } finally {
      if (endWrite(`${post.id}:report`, controller)) endBusy(post.id, 'report');
    }
  }

  async function share(post: ApiPost) {
    const url = `${window.location.origin}/${locale}/community/${post.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'VISION', text: post.body.slice(0, 120), url });
        return;
      }
      throw new Error('no-share');
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(url);
        setNotice(L.communityCopied ?? null, post.id);
      } catch {
        setNotice(url, post.id);
      }
    }
  }

  const visible = useMemo(() => {
    let list = [...(posts ?? [])];
    if (filter === 'photos') list = list.filter((p) => p.image_url);
    if (filter === 'text') list = list.filter((p) => !p.image_url);
    /* Arabic folding («مدرسه» finds «مدرسة») and the displayed author are
       searchable, not only the raw body text. */
    const q = foldSearchText(query);
    if (q) {
      /* Every word, any order («كورولا تويوتا» finds «تويوتا كورولا»),
         like the instant search and the dealer's own offers search. */
      const words = q.split(' ').filter(Boolean);
      list = list.filter((p) => {
        const haystack = foldSearchText(
          `${p.body} ${p.author_name ?? ''} ${p.author_handle ?? ''}`,
        );
        return words.every((word) => haystack.includes(word));
      });
    }
    return list;
  }, [posts, filter, query]);

  const photoPosts = visible.filter((p) => p.image_url);
  const viewerIndex = photoPosts.findIndex((p) => p.id === viewerPostId);
  const viewerPost = viewerEnabled && viewerIndex >= 0 ? photoPosts[viewerIndex] : null;

  const openViewer = (id: string, trigger: HTMLElement) => {
    viewerTriggerRef.current = trigger;
    setViewerPostId(id);
  };
  const closeViewer = useCallback(() => {
    setViewerPostId(null);
    /* Restore focus to the photo that opened the viewer. */
    const trigger = viewerTriggerRef.current;
    viewerTriggerRef.current = null;
    if (trigger && document.contains(trigger)) {
      requestAnimationFrame(() => trigger.focus());
    }
  }, []);

  useEffect(() => {
    if (!viewerPost) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeViewer();
      /* In RTL the previous button sits on the right: arrows follow the
         visual direction, not a fixed LTR mapping. */
      const prevKey = locale === 'ar' ? 'ArrowRight' : 'ArrowLeft';
      const nextKey = locale === 'ar' ? 'ArrowLeft' : 'ArrowRight';
      if (e.key === prevKey && viewerIndex > 0) setViewerPostId(photoPosts[viewerIndex - 1].id);
      if (e.key === nextKey && viewerIndex < photoPosts.length - 1)
        setViewerPostId(photoPosts[viewerIndex + 1].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewerPost, viewerIndex, photoPosts, locale, closeViewer]);

  useEffect(() => {
    if (viewerPost && document.activeElement === document.body) {
      viewerCloseRef.current?.focus();
    }
  }, [viewerPost, viewerIndex]);

  /* Rendered beside the action that produced them: scope null is the
     composer, a post id is that post's action row. */
  const scopedError = (scope: string | null) =>
    error && error.postId === scope ? (
      <p className="cm-error" role="alert">
        {error.message}
      </p>
    ) : null;
  const scopedNotice = (scope: string | null) =>
    notice && notice.postId === scope ? (
      <p className="cm-notice" role="status">
        {notice.message}
      </p>
    ) : null;
  const authPrompt = (scope: string | null) =>
    authNeeded && authNeeded.postId === scope ? (
      <p className="cm-local-note" role="alert">
        {L.communityLoginRequired ? <>{L.communityLoginRequired} </> : null}
        <a
          href={`/${locale}/sign-in?next=${encodeURIComponent(
            scope
              ? `/${locale}/community/${scope}`
              : postId
                ? `/${locale}/community/${postId}`
                : `/${locale}/community`,
          )}`}
        >
          {L.authLogin}
        </a>
        {registrationOpen && L.authNoAccount && L.authCreateAccount ? (
          <>
            {' · '}
            {L.authNoAccount} <a href={`/${locale}/sign-up`}>{L.authCreateAccount}</a>
          </>
        ) : null}
      </p>
    ) : null;
  /* A scoped message whose post is filtered out of view still shows,
     at the top, instead of vanishing. */
  const orphanScope = (scope: string | null | undefined) =>
    scope != null && !visible.some((post) => post.id === scope) ? scope : undefined;

  const firstLoad = posts === null;

  return (
    <div className="cm-approved">
      {orphanScope(authNeeded?.postId) ? authPrompt(authNeeded?.postId ?? null) : null}
      {orphanScope(error?.postId) ? scopedError(error?.postId ?? null) : null}
      {orphanScope(notice?.postId) ? scopedNotice(notice?.postId ?? null) : null}

      {postId ? null : (
        <>
          <div className="cm-toolbar">
            <div
              className="cm-chips"
              role="group"
              aria-label={`${L.communitySortNew} / ${L.communitySortTop}`}
            >
              <button
                type="button"
                className={sort === 'new' ? 'is-on' : ''}
                aria-pressed={sort === 'new'}
                onClick={() => setSort('new')}
              >
                {L.communitySortNew}
              </button>
              <button
                type="button"
                className={sort === 'top' ? 'is-on' : ''}
                aria-pressed={sort === 'top'}
                onClick={() => setSort('top')}
              >
                {L.communitySortTop}
              </button>
              <button
                type="button"
                className={filter === 'all' ? 'is-on' : ''}
                aria-pressed={filter === 'all'}
                onClick={() => setFilter('all')}
              >
                {L.communityFilterAll}
              </button>
              <button
                type="button"
                className={filter === 'photos' ? 'is-on' : ''}
                aria-pressed={filter === 'photos'}
                onClick={() => setFilter('photos')}
              >
                {L.communityFilterPhotos}
              </button>
              <button
                type="button"
                className={filter === 'text' ? 'is-on' : ''}
                aria-pressed={filter === 'text'}
                onClick={() => setFilter('text')}
              >
                {L.communityFilterText}
              </button>
            </div>
            <label className="cm-searchbox">
              <span className="sr-only">{L.communitySearch}</span>
              <input
                type="search"
                placeholder={L.communitySearch}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>

          <section
            className={`cm-composer${dragging ? ' is-dragging' : ''}`}
            aria-label={L.communityPublish}
            onDragOver={(e) => {
              if (!photoPreviewOffered) return;
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              if (!photoPreviewOffered) return;
              e.preventDefault();
              setDragging(false);
              acceptFile(e.dataTransfer.files?.[0]);
            }}
          >
            {L.communityNewPost ? (
              <h2 className="cm-composer-title">{L.communityNewPost}</h2>
            ) : null}
            {!viewerEnabled && L.visualCommunityLockedComposer ? (
              <p className="vv-composer-lock" role="note">
                <svg
                  width="18"
                  height="18"
                  className="vv-ico"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <rect x="4.5" y="10.5" width="15" height="9.5" rx="2" />
                  <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
                </svg>
                {L.visualCommunityLockedComposer}
                {L.visualLockedBadge ? (
                  <span className="vv-trust">{L.visualLockedBadge}</span>
                ) : null}
              </p>
            ) : null}
            {dragging ? <p className="cm-drop">{L.communityDrop}</p> : null}
            <div className="cm-composer-row">
              <span className="cm-avatar" aria-hidden="true">
                V
              </span>
              <textarea
                ref={textRef}
                value={text}
                maxLength={MAX_CHARS}
                dir="auto"
                placeholder={L.communityComposerPlaceholder}
                aria-label={L.communityComposerPlaceholder}
                aria-describedby="cm-char-counter"
                disabled={publishing || !viewerEnabled}
                onChange={(e) => {
                  setText(e.target.value);
                  saveDraft(e.target.value, alt);
                  e.target.style.height = 'auto';
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 240)}px`;
                }}
                onPaste={(e) => {
                  const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
                  if (file && photoPreviewOffered) {
                    e.preventDefault();
                    acceptFile(file);
                  }
                }}
              />
            </div>

            {image ? (
              <figure className="cm-preview">
                {/* Local preview of the user's own file: shown complete, never cropped.
                It is not uploaded — the note below says so before publishing. */}
                <img src={image} alt={alt} />
                <div className="cm-preview-tools">
                  <button
                    type="button"
                    disabled={publishing}
                    onClick={() => fileRef.current?.click()}
                  >
                    {L.communityReplaceImage}
                  </button>
                  <button
                    type="button"
                    aria-label={L.communityRemoveImage}
                    disabled={publishing}
                    onClick={() => {
                      /* Invalidate a replacement still being read, or it
                         lands after the delete and resurrects the photo
                         the author just removed. */
                      fileSeq.current++;
                      setImage(null);
                      setImageFile(null);
                      setUploaded(null);
                      setAlt('');
                      setAltOpen(false);
                      saveDraft(text, '');
                    }}
                  >
                    {L.communityRemoveImage}
                  </button>
                </div>
              </figure>
            ) : null}

            {image && L.communityImagePreviewNote ? (
              <p className="cm-local-note" role="note">
                {L.communityImagePreviewNote}
              </p>
            ) : null}

            {image ? (
              <div className="cm-alt">
                <button
                  type="button"
                  className="cm-alt-toggle"
                  aria-expanded={altOpen}
                  onClick={() => setAltOpen((o) => !o)}
                >
                  {L.communityAltLabel}
                </button>
                {altOpen ? (
                  <input
                    type="text"
                    maxLength={200}
                    aria-label={L.communityAltLabel}
                    placeholder={L.communityAltPlaceholder}
                    value={alt}
                    onChange={(e) => {
                      restoredAlt.current = false;
                      setAlt(e.target.value);
                      saveDraft(text, e.target.value);
                    }}
                  />
                ) : null}
              </div>
            ) : null}

            {scopedError(null)}
            {scopedNotice(null)}
            {authPrompt(null)}

            {/* Design 09's visibility row, read-only: every post is
                public today, so the composer states that instead of
                offering a choice the API does not have. */}
            {L.communityVisibilityPublic ? (
              <p className="cm-visibility" role="note">
                <svg
                  className="ico"
                  viewBox="0 0 24 24"
                  width={20}
                  height={20}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.7}
                  strokeLinecap="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3Z" />
                </svg>
                <span>{L.communityVisibilityPublic}</span>
              </p>
            ) : null}
            <div className="cm-composer-bar">
              {photoPreviewOffered ? (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    aria-label={L.communityAddImage}
                    disabled={publishing}
                    onChange={(e) => {
                      acceptFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  {/* One photo per post: with a photo chosen, replace and
                      remove live in the preview; an «add» button here
                      would silently replace it. */}
                  {image ? null : (
                    <button
                      type="button"
                      disabled={publishing}
                      className="cm-add-photo"
                      onClick={() => fileRef.current?.click()}
                    >
                      <svg
                        className="ico"
                        viewBox="0 0 24 24"
                        width={20}
                        height={20}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.7}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <rect x="3" y="5" width="18" height="14" rx="2" />
                        <circle cx="9" cy="10" r="1.6" />
                        <path d="m5 17 5-5 3 3 3-3 3 3" />
                      </svg>
                      {L.communityAddImage}
                    </button>
                  )}
                  {!image && L.communityPhotoOptional ? (
                    <span className="cm-photo-optional">{L.communityPhotoOptional}</span>
                  ) : null}
                </>
              ) : null}
              {image && L.communityDraftPhotoNotSaved ? (
                <span className="cm-draft-state" role="status">
                  {L.communityDraftPhotoNotSaved}
                </span>
              ) : null}
              {draftState ? (
                <span className="cm-draft-state" role="status">
                  {draftState === 'restored'
                    ? L.communityDraftRestored
                    : draftState === 'saved'
                      ? L.communityDraftSaved
                      : L.communityDraftSaveFailed}
                  {draftState !== 'failed' && L.communityDraftDelete ? (
                    <button type="button" disabled={publishing} onClick={deleteDraft}>
                      {L.communityDraftDelete}
                    </button>
                  ) : null}
                </span>
              ) : null}
              <span
                id="cm-char-counter"
                className={
                  text.length >= MAX_CHARS * 0.9 ? 'cm-counter is-near-limit' : 'cm-counter'
                }
                dir="ltr"
              >
                {text.length} / {MAX_CHARS}
              </span>
              <button
                type="button"
                className="btn primary cm-publish"
                disabled={!text.trim() || publishing || !viewerEnabled}
                onClick={() => void publish()}
              >
                {L.communityPublish}
              </button>
            </div>
          </section>
        </>
      )}
      {postId ? (
        <>
          {scopedError(null)}
          {scopedNotice(null)}
          {authPrompt(null)}
        </>
      ) : null}

      <div className="cm-feed-approved" aria-busy={loading}>
        {firstLoad && loading ? (
          <div className="cm-empty-state" role="status">
            <p>{L.communityLoading}</p>
          </div>
        ) : loadError && (posts ?? []).length === 0 ? (
          <div className="cm-empty-state" role="alert">
            <h2>{L.communityLoadErrorTitle}</h2>
            <p>{L.communityLoadErrorBody}</p>
            <button type="button" className="btn primary" onClick={() => void load(sort)}>
              {L.communityRetry}
            </button>
          </div>
        ) : visible.length === 0 ? (
          <div className="cm-empty-state">
            <h2>
              {postNotFound
                ? L.communityPostNotFound
                : (posts ?? []).length === 0
                  ? L.communityEmpty
                  : L.communityNoResults}
            </h2>
            {postNotFound ? null : (
              <p>{photoUploadEnabled ? L.communityEmptyLead : L.communityEmptyLeadTextOnly}</p>
            )}
            {postNotFound ? null : (posts ?? []).length === 0 ? (
              postId ? (
                /* Detail view has no composer to focus (e.g. after deleting
                   your own post): offer the way back instead of a dead button. */
                <a className="btn primary" href={`/${locale}/community`}>
                  {L.communityBackToCommunity ?? L.communityWriteFirst}
                </a>
              ) : (
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => textRef.current?.focus()}
                >
                  {L.communityWriteFirst}
                </button>
              )
            ) : (
              <>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    setQuery('');
                    setFilter('all');
                  }}
                >
                  {L.communityShowAll}
                </button>
                {hasMore && L.communityLoadMore ? (
                  <button
                    type="button"
                    className="btn"
                    disabled={loadingMore}
                    onClick={() => void loadMore()}
                  >
                    {loadingMore ? L.communityLoading : L.communityLoadMore}
                  </button>
                ) : null}
              </>
            )}
          </div>
        ) : (
          <>
            {loading ? (
              <p className="cm-notice" role="status">
                {L.communityLoading}
              </p>
            ) : null}
            {loadError ? (
              <p className="cm-error" role="alert">
                {L.communityLoadErrorBody}{' '}
                <button type="button" onClick={() => void load(sort)}>
                  {L.communityRetry}
                </button>
              </p>
            ) : null}
            {visible.map((post) => {
              const mine = myPostIds.has(post.id) || Boolean(viewerEnabled && post.viewer_mine);
              const liked = likedIds.has(post.id) || Boolean(viewerEnabled && post.viewer_liked);
              const saved = savedIds.has(post.id) || Boolean(viewerEnabled && post.viewer_saved);
              const reported =
                reportedIds.has(post.id) || Boolean(viewerEnabled && post.viewer_reported);
              return (
                <article className="cm-post" key={post.id} id={`post-${post.id}`}>
                  <header className="cm-post-head">
                    <span className="cm-avatar" aria-hidden="true">
                      {viewerEnabled && post.author_name ? post.author_name.slice(0, 1) : '✦'}
                    </span>
                    <div>
                      {/* Author only from the API's viewer fields, never
                          invented; yours is marked either way. */}
                      {viewerEnabled && post.author_name ? (
                        <b className="cm-author" dir="auto">
                          {post.author_name}
                          {post.author_handle ? (
                            <span dir="ltr"> @{post.author_handle}</span>
                          ) : null}
                        </b>
                      ) : null}
                      {mine ? <b>{L.communityYou}</b> : null}
                      <span>
                        {new Date(post.created_at).toLocaleString(
                          locale === 'ar' ? 'ar-EG' : 'en-GB',
                          {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          },
                        )}
                      </span>
                    </div>
                    {mine ? (
                      <>
                        {post.image_url &&
                        uploadedPhotoRef(post.image_url) &&
                        L.communityDeletePhoto ? (
                          <button
                            type="button"
                            className="cm-post-delete"
                            disabled={isBusy(post.id, 'delete-photo')}
                            onClick={() => void deletePhoto(post)}
                          >
                            {L.communityDeletePhoto}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="cm-post-delete"
                          disabled={isBusy(post.id, 'delete')}
                          onClick={() => {
                            if (!L.communityDeleteConfirm) {
                              void act(post, 'delete');
                            } else {
                              void requestConfirm(L.communityDeleteConfirm).then((ok) => {
                                if (ok) void act(post, 'delete');
                              });
                            }
                          }}
                        >
                          {L.communityDelete}
                        </button>
                      </>
                    ) : reportOffered ? (
                      <button
                        type="button"
                        className="cm-post-delete"
                        disabled={reported}
                        aria-expanded={reportOpen === post.id}
                        onClick={() => {
                          setReportOpen(reportOpen === post.id ? null : post.id);
                          setReportReason('');
                        }}
                      >
                        {reported
                          ? (L.communityReportDone ?? L.communityReport)
                          : L.communityReport}
                      </button>
                    ) : null}
                  </header>

                  <div className={post.image_url ? 'cm-post-body has-photo' : 'cm-post-body'}>
                    {post.body ? (
                      <p className="cm-post-text" dir="auto">
                        {post.body}
                      </p>
                    ) : null}
                    {post.image_url ? (
                      <figure className="cm-post-photo">
                        {/* The post's photo, complete and uncropped (contain).
                            While the viewer surface is open it opens the
                            full-photo viewer, text beside the photo. */}
                        {viewerEnabled ? (
                          <button
                            type="button"
                            className="cm-post-photo-btn"
                            aria-label={L.communityOpenPhoto}
                            onClick={(e) => openViewer(post.id, e.currentTarget)}
                          >
                            <img
                              src={photoDisplayUrl(post.image_url)}
                              alt={post.image_alt ?? ''}
                              loading="lazy"
                            />
                          </button>
                        ) : (
                          <img
                            src={photoDisplayUrl(post.image_url)}
                            alt={post.image_alt ?? ''}
                            loading="lazy"
                          />
                        )}
                      </figure>
                    ) : null}
                  </div>

                  {reportOpen === post.id ? (
                    <form
                      className="cm-comment-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void submitReport(post);
                      }}
                    >
                      <label className="sr-only" htmlFor={`report-${post.id}`}>
                        {L.communityReportPlaceholder ?? L.communityReport}
                      </label>
                      <input
                        id={`report-${post.id}`}
                        value={reportReason}
                        maxLength={200}
                        placeholder={L.communityReportPlaceholder}
                        onChange={(e) => setReportReason(e.target.value)}
                      />
                      <button
                        type="submit"
                        className="btn primary"
                        disabled={!reportReason.trim() || isBusy(post.id, 'report')}
                      >
                        {L.communitySend}
                      </button>
                    </form>
                  ) : null}

                  <div className="cm-post-actions">
                    <button
                      type="button"
                      aria-pressed={liked}
                      className={liked ? 'is-on' : ''}
                      disabled={isBusy(post.id, 'like') || (liked && !viewerEnabled)}
                      onClick={() => void act(post, 'like')}
                    >
                      {L.communityLike}
                      {post.like_count > 0 ? <span dir="ltr"> {post.like_count}</span> : null}
                    </button>
                    <button
                      type="button"
                      aria-expanded={openComments === post.id}
                      onClick={() => void toggleComments(post)}
                    >
                      {L.communityComment}
                      {post.comment_count > 0 ? <span dir="ltr"> {post.comment_count}</span> : null}
                    </button>
                    <button type="button" onClick={() => void share(post)}>
                      {L.communityShare}
                    </button>
                    {/* Save only where the saved list can be read back:
                        with the viewer surface closed a saved post could
                        never be found or unsaved after a reload. */}
                    {viewerEnabled ? (
                      <button
                        type="button"
                        aria-pressed={saved}
                        className={saved ? 'is-on' : ''}
                        disabled={isBusy(post.id, 'save')}
                        onClick={() => void act(post, 'save')}
                      >
                        {saved ? L.communitySaved : L.communitySave}
                      </button>
                    ) : null}
                  </div>

                  {scopedError(post.id)}
                  {scopedNotice(post.id)}
                  {authPrompt(post.id)}

                  {openComments === post.id ? (
                    <div className="cm-comments">
                      {commentsLoading === post.id ? (
                        <p className="cm-notice" role="status">
                          {L.communityLoading}
                        </p>
                      ) : commentsError === post.id ? (
                        <p className="cm-error" role="alert">
                          {L.communityLoadErrorBody}{' '}
                          <button type="button" onClick={() => void fetchComments(post)}>
                            {L.communityRetry}
                          </button>
                        </p>
                      ) : (
                        <>
                          {(comments[post.id] ?? []).length > 1 ? (
                            <div className="cm-chips" role="group">
                              <button
                                type="button"
                                aria-pressed={commentSort === 'newest'}
                                className={commentSort === 'newest' ? 'is-on' : ''}
                                onClick={() => setCommentSort('newest')}
                              >
                                {L.communityCommentsNewest}
                              </button>
                              <button
                                type="button"
                                aria-pressed={commentSort === 'oldest'}
                                className={commentSort === 'oldest' ? 'is-on' : ''}
                                onClick={() => setCommentSort('oldest')}
                              >
                                {L.communityCommentsOldest}
                              </button>
                            </div>
                          ) : null}
                          {(comments[post.id] ?? []).length === 0 ? (
                            <p className="cm-notice">{L.communityNoComments}</p>
                          ) : null}
                          {[...(comments[post.id] ?? [])]
                            .sort((a, b) =>
                              commentSort === 'newest'
                                ? +new Date(b.created_at) - +new Date(a.created_at)
                                : +new Date(a.created_at) - +new Date(b.created_at),
                            )
                            .map((c) => (
                              <p key={c.id} className="cm-comment" dir="auto">
                                {viewerEnabled && c.author_name ? (
                                  <b className="cm-author" dir="auto">
                                    {c.author_name}{' '}
                                  </b>
                                ) : null}
                                {viewerEnabled && c.author_handle ? (
                                  <span dir="ltr">@{c.author_handle} </span>
                                ) : null}
                                {viewerEnabled && c.viewer_mine ? <b>{L.communityYou} </b> : null}
                                {c.body}{' '}
                                <span>
                                  {new Date(c.created_at).toLocaleString(
                                    locale === 'ar' ? 'ar-EG' : 'en-GB',
                                    {
                                      dateStyle: 'medium',
                                      timeStyle: 'short',
                                    },
                                  )}
                                </span>
                              </p>
                            ))}
                        </>
                      )}
                      <form
                        className="cm-comment-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void submitComment(post);
                        }}
                      >
                        <label className="sr-only" htmlFor={`comment-${post.id}`}>
                          {L.communityCommentPlaceholder}
                        </label>
                        <input
                          id={`comment-${post.id}`}
                          value={commentTexts[post.id] ?? ''}
                          maxLength={1000}
                          placeholder={L.communityCommentPlaceholder}
                          onChange={(e) => {
                            /* Editing renews the comment's clientId. */
                            commentAttemptsRef.current.delete(post.id);
                            setCommentTexts((prev) => ({ ...prev, [post.id]: e.target.value }));
                          }}
                        />
                        <button
                          type="submit"
                          className="btn primary"
                          disabled={
                            !(commentTexts[post.id] ?? '').trim() || isBusy(post.id, 'comment')
                          }
                        >
                          {L.communitySend}
                        </button>
                      </form>
                    </div>
                  ) : null}
                </article>
              );
            })}
            {hasMore && L.communityLoadMore ? (
              <button
                type="button"
                className="btn cm-load-more"
                disabled={loadingMore}
                onClick={() => void loadMore()}
              >
                {loadingMore ? L.communityLoading : L.communityLoadMore}
              </button>
            ) : null}
          </>
        )}
      </div>
      {viewerPost ? (
        <div
          className="cm-viewer"
          role="dialog"
          aria-modal="true"
          aria-label={L.communityOpenPhoto}
          onClick={closeViewer}
          onKeyDown={(e) => {
            /* Focus trap: Tab cycles within the viewer's controls. */
            if (e.key !== 'Tab' || !viewerCardRef.current) return;
            const focusable = [
              ...viewerCardRef.current.querySelectorAll<HTMLElement>(
                'button:not([disabled]), [href], input:not([disabled])',
              ),
            ];
            if (!focusable.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }}
        >
          <div className="cm-viewer-card" ref={viewerCardRef} onClick={(e) => e.stopPropagation()}>
            <div>
              {viewerPost.author_name ? (
                <p className="cm-author" dir="auto">
                  {viewerPost.author_name}
                  {viewerPost.author_handle ? (
                    <span dir="ltr"> @{viewerPost.author_handle}</span>
                  ) : null}
                </p>
              ) : null}
              {viewerPost.body ? <p className="cm-viewer-text">{viewerPost.body}</p> : null}
            </div>
            <figure>
              {/* Complete and uncropped, text beside it (approved design). */}
              <img
                src={photoDisplayUrl(viewerPost.image_url as string)}
                alt={viewerPost.image_alt ?? ''}
              />
            </figure>
            <div className="cm-viewer-bar">
              <button
                type="button"
                className="btn ghost"
                disabled={viewerIndex <= 0}
                onClick={() => setViewerPostId(photoPosts[viewerIndex - 1].id)}
              >
                {L.communityViewerPrev}
              </button>
              <button
                type="button"
                className="btn primary"
                ref={viewerCloseRef}
                autoFocus
                onClick={closeViewer}
              >
                {L.communityViewerClose}
              </button>
              <button
                type="button"
                className="btn ghost"
                disabled={viewerIndex >= photoPosts.length - 1}
                onClick={() => setViewerPostId(photoPosts[viewerIndex + 1].id)}
              >
                {L.communityViewerNext}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {confirmDialog}
    </div>
  );
}
