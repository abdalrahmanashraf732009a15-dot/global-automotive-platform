'use client';
import { useEffect, useMemo, useRef, useState } from 'react';

export type CommunityLabels = Record<string, string>;

type Post = {
  id: string;
  text: string;
  image: string | null;
  alt: string;
  createdAt: number;
  likes: number;
  liked: boolean;
  saved: boolean;
  comments: { id: string; text: string; createdAt: number }[];
};

const POSTS_KEY = 'vision.community.posts.v1';
const DRAFT_KEY = 'vision.community.draft.v1';
const MAX_CHARS = 2000;
const MAX_IMAGE = 10 * 1024 * 1024;

/**
 * Community feed + composer (approved design).
 *
 * Accounts and the public community API are not open yet, so this is honest
 * about its scope: posts are stored only on this device (localStorage) and
 * the page says so. Everything shown works: the add-photo button opens the
 * device picker (drag-and-drop and paste work too), the preview and the
 * published photo are shown complete with object-fit: contain — never
 * cropped — with the text beside the photo on desktop and above it on
 * mobile, and like / comment / share / save / delete, sorting, filtering
 * and search all operate on the real local feed.
 */
export function CommunityFeed({ labels: L }: { labels: CommunityLabels }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [text, setText] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [alt, setAlt] = useState('');
  const [altOpen, setAltOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [sort, setSort] = useState<'new' | 'top'>('new');
  const [filter, setFilter] = useState<'all' | 'photos' | 'text'>('all');
  const [query, setQuery] = useState('');
  const [openComments, setOpenComments] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(POSTS_KEY);
      if (raw) setPosts(JSON.parse(raw) as Post[]);
      const draft = localStorage.getItem(DRAFT_KEY);
      if (draft) {
        const d = JSON.parse(draft) as { text?: string; alt?: string };
        if (d.text) setText(d.text);
        if (d.alt) setAlt(d.alt);
      }
    } catch {
      /* storage unavailable: the feed simply starts empty */
    }
  }, []);

  function persist(next: Post[]) {
    setPosts(next);
    try {
      localStorage.setItem(POSTS_KEY, JSON.stringify(next));
    } catch {
      setError(L.communityImageError);
    }
  }

  function saveDraft(nextText: string, nextAlt: string) {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ text: nextText, alt: nextAlt }));
    } catch {
      /* draft is best-effort */
    }
  }

  function acceptFile(file: File | undefined) {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > MAX_IMAGE) {
      setError(L.communityImageError);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImage(String(reader.result));
      setError(null);
    };
    reader.onerror = () => setError(L.communityImageError);
    reader.readAsDataURL(file);
  }

  function publish() {
    if (!text.trim() && !image) return;
    const post: Post = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      text: text.trim(),
      image,
      alt: alt.trim(),
      createdAt: Date.now(),
      likes: 0,
      liked: false,
      saved: false,
      comments: [],
    };
    persist([post, ...posts]);
    setText('');
    setImage(null);
    setAlt('');
    setAltOpen(false);
    setError(null);
    setNotice(L.communityPublished);
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
  }

  const visible = useMemo(() => {
    let list = [...posts];
    if (filter === 'photos') list = list.filter((p) => p.image);
    if (filter === 'text') list = list.filter((p) => !p.image);
    const q = query.trim().toLowerCase();
    if (q) list = list.filter((p) => p.text.toLowerCase().includes(q));
    list.sort((a, b) =>
      sort === 'top'
        ? b.likes + b.comments.length - (a.likes + a.comments.length) || b.createdAt - a.createdAt
        : b.createdAt - a.createdAt,
    );
    return list;
  }, [posts, filter, query, sort]);

  function update(id: string, fn: (p: Post) => Post) {
    persist(posts.map((p) => (p.id === id ? fn(p) : p)));
  }

  async function share(post: Post) {
    const url = `${window.location.origin}${window.location.pathname}#post-${post.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'VISION', text: post.text.slice(0, 120), url });
        return;
      }
      throw new Error('no-share');
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        setNotice(L.communityCopied);
      } catch {
        setNotice(url);
      }
    }
  }

  return (
    <div className="cm-approved">
      <p className="cm-local-note" role="note">
        {L.communityLocalNote}
      </p>

      <div className="cm-toolbar">
        <div className="cm-chips" role="group" aria-label={L.communitySortNew}>
          <button
            type="button"
            className={sort === 'new' ? 'is-on' : ''}
            onClick={() => setSort('new')}
          >
            {L.communitySortNew}
          </button>
          <button
            type="button"
            className={sort === 'top' ? 'is-on' : ''}
            onClick={() => setSort('top')}
          >
            {L.communitySortTop}
          </button>
          <button
            type="button"
            className={filter === 'all' ? 'is-on' : ''}
            onClick={() => setFilter('all')}
          >
            {L.communityFilterAll}
          </button>
          <button
            type="button"
            className={filter === 'photos' ? 'is-on' : ''}
            onClick={() => setFilter('photos')}
          >
            {L.communityFilterPhotos}
          </button>
          <button
            type="button"
            className={filter === 'text' ? 'is-on' : ''}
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
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          acceptFile(e.dataTransfer.files?.[0]);
        }}
      >
        {dragging ? <p className="cm-drop">{L.communityDrop}</p> : null}
        <div className="cm-composer-row">
          <span className="cm-avatar" aria-hidden="true">
            V
          </span>
          <textarea
            ref={textRef}
            value={text}
            maxLength={MAX_CHARS}
            placeholder={L.communityComposerPlaceholder}
            aria-label={L.communityComposerPlaceholder}
            onChange={(e) => {
              setText(e.target.value);
              saveDraft(e.target.value, alt);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 240)}px`;
            }}
            onPaste={(e) => {
              const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
              if (file) {
                e.preventDefault();
                acceptFile(file);
              }
            }}
          />
        </div>

        {image ? (
          <figure className="cm-preview">
            {/* Local preview of the user's own file: shown complete, never cropped. */}
            <img src={image} alt={alt} />
            <div className="cm-preview-tools">
              <button type="button" onClick={() => fileRef.current?.click()}>
                {L.communityReplaceImage}
              </button>
              <button
                type="button"
                aria-label={L.communityRemoveImage}
                onClick={() => setImage(null)}
              >
                ×
              </button>
            </div>
          </figure>
        ) : null}

        {image ? (
          <div className="cm-alt">
            <button type="button" className="cm-alt-toggle" onClick={() => setAltOpen((o) => !o)}>
              {L.communityAltLabel}
            </button>
            {altOpen ? (
              <input
                type="text"
                maxLength={200}
                placeholder={L.communityAltPlaceholder}
                value={alt}
                onChange={(e) => {
                  setAlt(e.target.value);
                  saveDraft(text, e.target.value);
                }}
              />
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p className="cm-error" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="cm-notice" role="status">
            {notice}
          </p>
        ) : null}

        <div className="cm-composer-bar">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label={L.communityAddImage}
            onChange={(e) => {
              acceptFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button type="button" className="cm-add-photo" onClick={() => fileRef.current?.click()}>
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
          <span className="cm-counter" dir="ltr">
            {text.length}/{MAX_CHARS}
          </span>
          <button
            type="button"
            className="btn primary cm-publish"
            disabled={!text.trim() && !image}
            onClick={publish}
          >
            {L.communityPublish}
          </button>
        </div>
      </section>

      <div className="cm-feed-approved">
        {visible.length === 0 ? (
          <div className="cm-empty-state">
            <h2>{posts.length === 0 ? L.communityEmpty : L.communityNoResults}</h2>
            <p>{L.communityEmptyLead}</p>
            {posts.length === 0 ? (
              <button
                type="button"
                className="btn primary"
                onClick={() => textRef.current?.focus()}
              >
                {L.communityWriteFirst}
              </button>
            ) : (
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
            )}
          </div>
        ) : (
          visible.map((post) => (
            <article className="cm-post" key={post.id} id={`post-${post.id}`}>
              <header className="cm-post-head">
                <span className="cm-avatar" aria-hidden="true">
                  V
                </span>
                <div>
                  <b>{L.communityYou}</b>
                  <span>
                    {new Date(post.createdAt).toLocaleString(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                <button
                  type="button"
                  className="cm-post-delete"
                  onClick={() => persist(posts.filter((p) => p.id !== post.id))}
                >
                  {L.communityDelete}
                </button>
              </header>

              <div className={post.image ? 'cm-post-body has-photo' : 'cm-post-body'}>
                {post.text ? <p className="cm-post-text">{post.text}</p> : null}
                {post.image ? (
                  <figure className="cm-post-photo">
                    {/* The user's photo, complete and uncropped (contain). */}
                    <img src={post.image} alt={post.alt} loading="lazy" />
                  </figure>
                ) : null}
              </div>

              <div className="cm-post-actions">
                <button
                  type="button"
                  aria-pressed={post.liked}
                  className={post.liked ? 'is-on' : ''}
                  onClick={() =>
                    update(post.id, (p) => ({
                      ...p,
                      liked: !p.liked,
                      likes: p.likes + (p.liked ? -1 : 1),
                    }))
                  }
                >
                  {L.communityLike}
                  {post.likes > 0 ? <span dir="ltr"> {post.likes}</span> : null}
                </button>
                <button
                  type="button"
                  aria-expanded={openComments === post.id}
                  onClick={() => setOpenComments(openComments === post.id ? null : post.id)}
                >
                  {L.communityComment}
                  {post.comments.length > 0 ? <span dir="ltr"> {post.comments.length}</span> : null}
                </button>
                <button type="button" onClick={() => void share(post)}>
                  {L.communityShare}
                </button>
                <button
                  type="button"
                  aria-pressed={post.saved}
                  className={post.saved ? 'is-on' : ''}
                  onClick={() => update(post.id, (p) => ({ ...p, saved: !p.saved }))}
                >
                  {post.saved ? L.communitySaved : L.communitySave}
                </button>
              </div>

              {openComments === post.id ? (
                <div className="cm-comments">
                  {post.comments.map((c) => (
                    <p key={c.id} className="cm-comment">
                      <b>{L.communityYou}</b> {c.text}
                    </p>
                  ))}
                  <form
                    className="cm-comment-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const value = commentText.trim();
                      if (!value) return;
                      update(post.id, (p) => ({
                        ...p,
                        comments: [
                          ...p.comments,
                          { id: `${Date.now()}`, text: value, createdAt: Date.now() },
                        ],
                      }));
                      setCommentText('');
                    }}
                  >
                    <label className="sr-only" htmlFor={`comment-${post.id}`}>
                      {L.communityCommentPlaceholder}
                    </label>
                    <input
                      id={`comment-${post.id}`}
                      value={commentText}
                      maxLength={1000}
                      placeholder={L.communityCommentPlaceholder}
                      onChange={(e) => setCommentText(e.target.value)}
                    />
                    <button type="submit" className="btn primary" disabled={!commentText.trim()}>
                      {L.communitySend}
                    </button>
                  </form>
                </div>
              ) : null}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
