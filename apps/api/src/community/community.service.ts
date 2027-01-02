import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Db } from '../db/db.module';
import { canonicalUploadedPhotoUrl, uploadedPhotoRef } from '../media/uploaded-photo';
import { assertPublicExternalPhotoUrl } from '../media/external-photo-url';
import { ModerationService } from '../moderation/moderation.service';
import { requireSurfaceOpen, surfaceOpen } from '../config/surface-flags';

@Injectable()
export class CommunityService {
  constructor(
    private readonly db: Db,
    // Default keeps direct construction in unit specs working; Nest injects
    // the shared instance from ModerationModule.
    private readonly moderation: ModerationService = new ModerationService(db),
  ) {}

  /* Spam assessment reads the author's recent content and the insert
     writes it: without serialising per user, parallel identical posts
     all assess against an empty history and publish together. The
     advisory lock is held across gate + assessment + insert, so each
     request sees its predecessor committed. Unit fakes without a pool
     run directly. */
  private async withAuthorLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    if (typeof this.db.transaction !== 'function') return fn();
    return this.db.transaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `vision:community-author:${userId}`,
      ]);
      return fn();
    });
  }

  /**
   * The public feed. When the community-viewer surface is explicitly open
   * (expanded launch; recognised production included) and caller signed in,
   * each post also carries its author (only when that profile is public, or
   * the post is the viewer's own) and the viewer's own state — mine, liked,
   * saved, reported — so the page never has to guess after a reload. With
   * the surface closed the answer is exactly the shape it always was.
   */
  async feed(sort: 'new' | 'top' = 'new', limit = 30, offset = 0, viewerId?: string) {
    const order =
      sort === 'top'
        ? 'like_count DESC, p.created_at DESC, p.id DESC'
        : 'p.created_at DESC, p.id DESC';
    const pageSize = Math.min(Math.max(Math.trunc(limit) || 30, 1), 100);
    const pageOffset = Math.min(Math.max(Math.trunc(offset) || 0, 0), 1_000_000);
    const viewer = surfaceOpen('communityViewer') ? (viewerId ?? null) : null;
    const viewerColumns = surfaceOpen('communityViewer')
      ? `,
              CASE WHEN pr.is_public OR p.user_id = $3 THEN pr.display_name END AS author_name,
              CASE WHEN pr.is_public OR p.user_id = $3 THEN pr.handle END AS author_handle,
              ($3::uuid IS NOT NULL AND p.user_id = $3) AS viewer_mine,
              EXISTS (SELECT 1 FROM likes vl WHERE vl.post_id = p.id AND vl.user_id = $3) AS viewer_liked,
              EXISTS (SELECT 1 FROM community_saves vs WHERE vs.post_id = p.id AND vs.user_id = $3) AS viewer_saved,
              EXISTS (SELECT 1 FROM community_reports vr WHERE vr.post_id = p.id AND vr.reporter_id = $3) AS viewer_reported`
      : '';
    const viewerJoin = surfaceOpen('communityViewer')
      ? 'LEFT JOIN user_profiles pr ON pr.user_id = p.user_id'
      : '';
    const items = await this.db.query(
      `SELECT p.id, p.body, p.image_url, p.image_alt, p.created_at,
              (SELECT count(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
              (SELECT count(*)::int FROM comments c WHERE c.post_id = p.id AND c.status='published') AS comment_count
              ${viewerColumns}
         FROM community_posts p
         ${viewerJoin}
        WHERE p.status = 'published' AND p.visibility = 'public'
        ORDER BY ${order} LIMIT $1 OFFSET $2`,
      surfaceOpen('communityViewer') ? [pageSize, pageOffset, viewer] : [pageSize, pageOffset],
    );
    const totals = await this.db.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM community_posts
        WHERE status = 'published' AND visibility = 'public'`,
    );
    const total = totals[0]?.total ?? items.length;
    return {
      items,
      total,
      limit: pageSize,
      offset: pageOffset,
      hasMore: pageOffset + items.length < total,
    };
  }

  /** One post for the approved design-08 detail page: exactly the feed row
   * shape and visibility — published public for everyone, the owner may
   * also open their own held/hidden post; author/viewer columns only while
   * the community-viewer surface is open, never user_id. */
  async post(id: string, viewerId?: string) {
    await this.mustPost(id, viewerId, true);
    const viewer = surfaceOpen('communityViewer') ? (viewerId ?? null) : null;
    const viewerColumns = surfaceOpen('communityViewer')
      ? `,
              CASE WHEN pr.is_public OR p.user_id = $2 THEN pr.display_name END AS author_name,
              CASE WHEN pr.is_public OR p.user_id = $2 THEN pr.handle END AS author_handle,
              ($2::uuid IS NOT NULL AND p.user_id = $2) AS viewer_mine,
              EXISTS (SELECT 1 FROM likes vl WHERE vl.post_id = p.id AND vl.user_id = $2) AS viewer_liked,
              EXISTS (SELECT 1 FROM community_saves vs WHERE vs.post_id = p.id AND vs.user_id = $2) AS viewer_saved,
              EXISTS (SELECT 1 FROM community_reports vr WHERE vr.post_id = p.id AND vr.reporter_id = $2) AS viewer_reported`
      : '';
    const viewerJoin = surfaceOpen('communityViewer')
      ? 'LEFT JOIN user_profiles pr ON pr.user_id = p.user_id'
      : '';
    const rows = await this.db.query(
      `SELECT p.id, p.body, p.image_url, p.image_alt, p.created_at,
              (SELECT count(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
              (SELECT count(*)::int FROM comments c WHERE c.post_id = p.id AND c.status='published') AS comment_count
              ${viewerColumns}
         FROM community_posts p
         ${viewerJoin}
        WHERE p.id = $1`,
      surfaceOpen('communityViewer') ? [id, viewer] : [id],
    );
    if (!rows[0]) throw new NotFoundException('post not found');
    return rows[0];
  }

  /* Idempotent create (clientId): the client-generated UUID becomes the
     row id, so a retry after a lost response replays instead of
     duplicating. Same owner + same content returns the existing row
     before the moderation gate/spam assessment (a retry must not be
     refused or re-held for content already accepted); the same id with
     a different owner or content is a 409. No clientId keeps the exact
     behaviour there always was. */
  private clientIdConflict(): ConflictException {
    return new ConflictException({
      code: 'CLIENT_ID_CONFLICT',
      message: 'clientId already belongs to different content',
    });
  }

  private spamReasonsOf(value: unknown): string[] {
    if (Array.isArray(value)) return value.map(String);
    if (typeof value === 'string') {
      try {
        const parsed: unknown = JSON.parse(value);
        return Array.isArray(parsed) ? parsed.map(String) : [];
      } catch {
        return [];
      }
    }
    return [];
  }

  private async existingPost(
    clientId: string,
    userId: string,
    text: string,
    imageUrl: string | null,
    alt: string | null,
  ) {
    const rows = await this.db.query<{
      id: string;
      user_id: string;
      body: string | null;
      image_url: string | null;
      image_alt: string | null;
      status: string;
      created_at: string;
      spam_reasons: unknown;
    }>(
      `SELECT id, user_id, body, image_url, image_alt, status, created_at, spam_reasons
         FROM community_posts WHERE id = $1`,
      [clientId],
    );
    const row = rows[0];
    if (!row) return null;
    /* A deleted/removed post spent its id: replaying its creation
       cannot resurrect it, and returning the corpse as a success
       would put a dead post back on the client's screen. */
    if (
      row.user_id !== userId ||
      row.body !== text ||
      row.image_url !== imageUrl ||
      row.image_alt !== alt ||
      row.status === 'deleted' ||
      row.status === 'removed'
    )
      throw this.clientIdConflict();
    return {
      id: row.id,
      body: row.body,
      image_url: row.image_url,
      image_alt: row.image_alt,
      status: row.status,
      created_at: row.created_at,
      heldForReview: row.status === 'held',
      spamReasons: this.spamReasonsOf(row.spam_reasons),
    };
  }

  private async existingComment(clientId: string, userId: string, postId: string, text: string) {
    const rows = await this.db.query<{
      id: string;
      post_id: string;
      user_id: string;
      body: string;
      status: string;
      created_at: string;
      spam_reasons: unknown;
    }>(
      `SELECT id, post_id, user_id, body, status, created_at, spam_reasons
         FROM comments WHERE id = $1`,
      [clientId],
    );
    const row = rows[0];
    if (!row) return null;
    if (
      row.user_id !== userId ||
      row.post_id !== postId ||
      row.body !== text ||
      row.status === 'deleted' ||
      row.status === 'removed'
    )
      throw this.clientIdConflict();
    return {
      id: row.id,
      body: row.body,
      status: row.status,
      created_at: row.created_at,
      heldForReview: row.status === 'held',
      spamReasons: this.spamReasonsOf(row.spam_reasons),
    };
  }

  async create(
    userId: string,
    body: string,
    imageUrl?: string,
    imageAlt?: string,
    clientId?: string,
  ) {
    /* The DTO's MinLength(1) counts spaces: a whitespace-only post is
       an empty post, and padding around real text (or an alt that is
       only spaces) is not content worth storing or assessing. */
    const text = body.trim();
    const alt = imageAlt?.trim() || null;
    const uploaded = uploadedPhotoRef(imageUrl);
    const storedImageUrl = uploaded ? canonicalUploadedPhotoUrl(uploaded) : (imageUrl ?? null);
    if (clientId) {
      const replay = await this.existingPost(clientId, userId, text, storedImageUrl, alt);
      if (replay) return replay;
    }
    if (!text) throw new BadRequestException({ code: 'EMPTY_BODY', message: 'Post body is empty' });
    /* A new post may not attach one of our uploaded community photos while
       upload is closed (production, until durable storage is proven): that
       would adopt temporary local disk through the back door. Text posts
       and already-published photos are unaffected. */
    if (uploaded) {
      /* Either uploaded kind is temporary local disk: a part photo cannot
         bypass the community lock by changing the surface it attaches to. */
      requireSurfaceOpen(
        uploaded.kind === 'community' ? 'communityPhotoUpload' : 'partPhotoUpload',
      );
      if (uploaded.kind !== 'community') {
        throw new BadRequestException({
          code: 'PHOTO_KIND_MISMATCH',
          message: 'a community post can only attach community photos',
        });
      }
      if (uploaded.owner !== userId) {
        throw new ForbiddenException({
          code: 'PHOTO_NOT_OWNED',
          message: 'an uploaded photo can only be attached by its owner',
        });
      }
    } else if (imageUrl) {
      assertPublicExternalPhotoUrl(imageUrl);
    }
    // Suspend/ban refuse; warn or a spam verdict holds the post for
    // pre-moderation (`held` is invisible to the feed until released).
    return this.withAuthorLock(userId, async () => {
      /* Re-check under the author lock: a parallel first attempt may
         have committed between the pre-check and here. */
      if (clientId) {
        const replay = await this.existingPost(clientId, userId, text, storedImageUrl, alt);
        if (replay) return replay;
      }
      const gate = await this.moderation.gate(userId, 'post');
      const spam = await this.moderation.assessCommunity(userId, text, gate.warned);
      /* An external image link is unverified content from another host: like
       external part photos it is checked before display, so the post is
       held for moderation instead of publishing on a clean text alone. */
      const externalImage = Boolean(imageUrl) && !uploaded;
      const held = spam.held || externalImage;
      const reasons = externalImage ? [...spam.reasons, 'external_image_review'] : spam.reasons;
      const status = held ? 'held' : 'published';
      try {
        const rows = await this.db.query(
          `INSERT INTO community_posts
           (id, user_id, post_type, body, image_url, image_alt, status, spam_score, spam_reasons, held_at)
         VALUES (COALESCE($8::uuid, gen_random_uuid()), $1,'photo',$2,$3,$4,$5,$6,$7, CASE WHEN $5::varchar = 'held' THEN now() END)
         RETURNING id, body, image_url, image_alt, status, created_at`,
          [
            userId,
            text,
            storedImageUrl,
            alt,
            status,
            spam.score,
            JSON.stringify(reasons),
            clientId ?? null,
          ],
        );
        return { ...rows[0], heldForReview: held, spamReasons: reasons };
      } catch (err) {
        /* Another author won the same clientId between check and
           insert: replay-or-conflict against the committed row. */
        if (clientId && (err as { code?: string }).code === '23505') {
          const replay = await this.existingPost(clientId, userId, text, storedImageUrl, alt);
          if (replay) return replay;
        }
        throw err;
      }
    });
  }

  private async mustPost(id: string, ownerId?: string, ownerAnyStatus = false) {
    /* The owner may withdraw (and read comments on) their own held/hidden
       post; everyone else still meets only published public posts, and
       like/save/report/comment creation stay published-only. */
    const rows = await this.db.query(
      `SELECT id, user_id FROM community_posts
        WHERE id=$1
          AND ((status='published'
                AND (visibility='public' OR ($2::uuid IS NOT NULL AND user_id=$2)))
               OR ($3::boolean AND $2::uuid IS NOT NULL AND user_id=$2
                   AND status NOT IN ('deleted', 'removed')))`,
      [id, ownerId ?? null, ownerAnyStatus],
    );
    if (!rows[0]) throw new NotFoundException('post not found');
    return rows[0] as { id: string; user_id: string };
  }

  async like(userId: string, postId: string) {
    await this.moderation.gate(userId, 'like');
    await this.mustPost(postId);
    await this.db.query(
      `INSERT INTO likes (user_id, post_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
      [userId, postId],
    );
    const rows = await this.db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM likes WHERE post_id=$1`,
      [postId],
    );
    return { liked: true, likeCount: rows[0].n };
  }

  async comment(userId: string, postId: string, body: string, clientId?: string) {
    const text = body.trim();
    /* Replay before mustPost/gate/spam, like post creation: the post
       may have been deleted since the comment landed, and a retry of
       accepted content is still that same comment. */
    if (clientId) {
      const replay = await this.existingComment(clientId, userId, postId, text);
      if (replay) return replay;
    }
    if (!text)
      throw new BadRequestException({ code: 'EMPTY_BODY', message: 'Comment body is empty' });
    await this.mustPost(postId);
    return this.withAuthorLock(userId, async () => {
      if (clientId) {
        const replay = await this.existingComment(clientId, userId, postId, text);
        if (replay) return replay;
      }
      const gate = await this.moderation.gate(userId, 'comment');
      const spam = await this.moderation.assessCommunity(userId, text, gate.warned);
      const status = spam.held ? 'held' : 'published';
      try {
        const rows = await this.db.query(
          `INSERT INTO comments (id, post_id, user_id, body, status, spam_score, spam_reasons, held_at)
         VALUES (COALESCE($7::uuid, gen_random_uuid()), $1,$2,$3,$4,$5,$6, CASE WHEN $4::varchar = 'held' THEN now() END)
         RETURNING id, body, status, created_at`,
          [
            postId,
            userId,
            text,
            status,
            spam.score,
            JSON.stringify(spam.reasons),
            clientId ?? null,
          ],
        );
        return { ...rows[0], heldForReview: spam.held, spamReasons: spam.reasons };
      } catch (err) {
        if (clientId && (err as { code?: string }).code === '23505') {
          const replay = await this.existingComment(clientId, userId, postId, text);
          if (replay) return replay;
        }
        throw err;
      }
    });
  }

  async comments(postId: string, viewerId?: string) {
    await this.mustPost(postId, viewerId, true);
    if (!surfaceOpen('communityViewer')) {
      return this.db.query(
        `SELECT id, body, created_at FROM comments WHERE post_id=$1 AND status='published' ORDER BY created_at, id`,
        [postId],
      );
    }
    return this.db.query(
      `SELECT c.id, c.body, c.created_at,
              CASE WHEN pr.is_public OR c.user_id = $2 THEN pr.display_name END AS author_name,
              CASE WHEN pr.is_public OR c.user_id = $2 THEN pr.handle END AS author_handle,
              ($2::uuid IS NOT NULL AND c.user_id = $2) AS viewer_mine
         FROM comments c
         LEFT JOIN user_profiles pr ON pr.user_id = c.user_id
        WHERE c.post_id=$1 AND c.status='published' ORDER BY c.created_at, c.id`,
      [postId, viewerId ?? null],
    );
  }

  /** Undo a like (community-viewer surface; the controller gates it).
   *  No mustPost: withdrawing your own mark stays possible (and
   *  idempotent) after the post is hidden/deleted — the row deleted
   *  is scoped to the caller either way. */
  async unlike(userId: string, postId: string) {
    await this.db.query('DELETE FROM likes WHERE user_id=$1 AND post_id=$2', [userId, postId]);
    const rows = await this.db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM likes WHERE post_id=$1`,
      [postId],
    );
    return { liked: false, likeCount: rows[0].n };
  }

  /** Undo a save (community-viewer surface; the controller gates it).
   *  No mustPost, for the same reason as unlike. */
  async unsave(userId: string, postId: string) {
    await this.db.query('DELETE FROM community_saves WHERE user_id=$1 AND post_id=$2', [
      userId,
      postId,
    ]);
    return { saved: false };
  }

  async save(userId: string, postId: string) {
    await this.moderation.gate(userId, 'save');
    await this.mustPost(postId);
    await this.db.query(
      `INSERT INTO community_saves (user_id, post_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
      [userId, postId],
    );
    return { saved: true };
  }

  async report(userId: string, postId: string, reason: string) {
    const text = reason.trim();
    if (!text)
      throw new BadRequestException({ code: 'EMPTY_REASON', message: 'Report reason is empty' });
    /* Idempotent retry: an open report by this reporter with the same
       reason is the same report — return it before gate/mustPost, so
       a lost response (or a since-removed post) does not turn the
       retry into a refusal. A different reason on an open report is
       still the conflict it always was. */
    const openReport = async () => {
      const rows = await this.db.query<{ id: string; status: string; reason: string }>(
        `SELECT id, status, reason FROM community_reports
          WHERE post_id = $1 AND reporter_id = $2 AND status = 'open'`,
        [postId, userId],
      );
      return rows[0] ?? null;
    };
    const reportExists = () =>
      new ConflictException({
        code: 'REPORT_EXISTS',
        message: 'You already have an open report on this post',
      });
    const existing = await openReport();
    if (existing) {
      if (existing.reason === text) return { id: existing.id, status: existing.status };
      throw reportExists();
    }
    await this.moderation.gate(userId, 'report');
    const post = await this.mustPost(postId);
    if (post.user_id === userId)
      throw new ForbiddenException({
        code: 'OWN_POST',
        message: 'A user cannot report their own post',
      });
    try {
      const rows = await this.db.query(
        `INSERT INTO community_reports (post_id, reporter_id, reason)
         SELECT $1,$2,$3
          WHERE NOT EXISTS (
            SELECT 1 FROM community_reports
             WHERE post_id = $1 AND reporter_id = $2 AND status = 'open'
          )
         RETURNING id, status`,
        [postId, userId, text],
      );
      if (rows[0]) return rows[0];
    } catch (err) {
      if ((err as { code?: string }).code !== '23505') throw err;
    }
    /* A parallel report won the insert: same reason replays it, a
       different one conflicts. */
    const winner = await openReport();
    if (winner && winner.reason === text) return { id: winner.id, status: winner.status };
    throw reportExists();
  }

  async remove(userId: string, postId: string) {
    /* Idempotent delete, scoped to the owner in the UPDATE itself: a
       repeat, an already-removed own post, another user's post and a
       post that never existed all answer the same {deleted: true}
       and only the caller's own live post changes state — ids stay
       unprobeable and a lost response can simply be retried. */
    await this.db.query(
      `UPDATE community_posts SET status='deleted', updated_at=now() WHERE id=$1 AND user_id=$2 AND status NOT IN ('deleted', 'removed')`,
      [postId, userId],
    );
    return { deleted: true };
  }

  async subscribe(email: string, locale?: string) {
    const rows = await this.db.query(
      `INSERT INTO newsletter_subscriptions (email, locale_code) VALUES ($1,$2)
       ON CONFLICT (email) DO UPDATE SET
         status = CASE WHEN newsletter_subscriptions.status = 'unsubscribed'
                       THEN newsletter_subscriptions.status ELSE 'subscribed' END,
         updated_at = now()
       RETURNING id, email, status`,
      [email.toLowerCase(), locale ?? null],
    );
    /* The answer never reveals the address's stored state: anyone can
       submit anyone's email, so echoing 'unsubscribed' would disclose
       that the owner had opted out. 'received' is the whole truth a
       stranger is owed until a signed confirmation flow exists. */
    return { id: rows[0].id, email: rows[0].email, status: 'received' };
  }

  async unsubscribe(_email: string): Promise<never> {
    /* No ownership proof exists for an address (no mailer, no signed link),
       so accepting an email alone let anyone unsubscribe anyone else. The
       route stays declared but refuses until a signed-token flow exists;
       nothing in the web UI calls it. */
    throw new ForbiddenException({
      code: 'NEWSLETTER_UNSUBSCRIBE_UNVERIFIED',
      message: 'unsubscribe requires a signed link sent to the subscriber',
    });
  }
}
