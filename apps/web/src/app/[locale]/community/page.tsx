import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { CommunityFeed } from '@/components/CommunityFeed';
import { publicRegistrationOpen, surfaceOpen } from '@/lib/surface-flags';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

/* Surface/registration flags are deployment state, not build state: render
   per request so a branch-review build can never bake an open surface into
   a production response. The API and proxies remain the authority. */
export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.community' });
  return { title: t('title'), description: t('lead') };
}

/**
 * Community (approved design): composer, full uncropped photos with the text
 * beside them, and a feed wired to the real community API through the
 * same-origin /api/community proxy. Reading is public; publishing, liking,
 * commenting, saving, reporting and deleting need a signed-in account and
 * the API's answer is what the page shows — a 401 becomes a sign-in prompt,
 * never a claimed success. A picked photo uploads on publish and is shown
 * complete beside the text — on a branch review only: photo upload is
 * hard-closed in production until free durable storage is proven with
 * supervision, deletion and backup (reviewer storage decision), so the
 * picker is not drawn there and text publishing carries on. Author/viewer
 * state, unlike/unsave and the full-photo viewer sit behind the
 * community-viewer surface flag: open on a branch review, hard-closed in
 * production until the merge/publish decision; see CommunityFeed's header
 * for the full limits.
 */
export default async function Community({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'pages.community' });
  const v = await getTranslations({ locale, namespace: 'vision' });
  const states = await getTranslations({ locale, namespace: 'states' });
  const partsMarket = await getTranslations({ locale, namespace: 'partsMarket' });
  const keys = [
    'communityComposerPlaceholder',
    'communityAddImage',
    'communityPublish',
    'communityRemoveImage',
    'communityReplaceImage',
    'communityAltLabel',
    'communityAltPlaceholder',
    'communityDrop',
    'communityImageError',
    'communityEmpty',
    'communityEmptyLead',
    'communityWriteFirst',
    'communityLike',
    'communityComment',
    'communityShare',
    'communitySave',
    'communitySaved',
    'communityCopied',
    'communityDelete',
    'communityYou',
    'communityCommentPlaceholder',
    'communitySend',
    'communitySortNew',
    'communitySortTop',
    'communityFilterAll',
    'communityFilterPhotos',
    'communityFilterText',
    'communitySearch',
    'communityNoResults',
    'communityShowAll',
    'authLogin',
    'authNoAccount',
    'authCreateAccount',
    'communityOpenPhoto',
    'communityViewerClose',
    'communityViewerPrev',
    'communityViewerNext',
  ] as const;
  const labels: Record<string, string | undefined> = Object.fromEntries(keys.map((k) => [k, v(k)]));
  // Generic states the vision namespace has no community wording for yet:
  // reuse the site's existing loading / unavailable / retry strings, and the
  // parts market's generic action-failure line, instead of inventing copy.
  labels.communityLoading = states('loading');
  labels.communityLoadErrorTitle = states('unavailableTitle');
  labels.communityLoadErrorBody = states('unavailableBody');
  labels.communityRetry = states('retry');
  labels.communityActionError = partsMarket('actionError');
  // Community-specific strings still to be added to messages/*.json by the
  // i18n owner. Passed only when they exist; CommunityFeed hides the
  // controls that need them (photo preview, report) until then.
  const optionalKeys = [
    'communityLoginRequired',
    'communityPublishedServer',
    'communityHeldForReview',
    'communityImagePreviewNote',
    'communityLoadMore',
    'communityReport',
    'communityReportPlaceholder',
    'communityReported',
    'communityDeletePhoto',
    'communityDeletePhotoConfirm',
    'communityPhotoDeleted',
    'communityPhotoDeleteError',
  ] as const;
  for (const k of optionalKeys) {
    if (v.has(k as never)) labels[k] = v(k as never);
  }

  return (
    <PageShell>
      <p className="crumbs">
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('title')}</span>
      </p>
      <h1>
        VISION <span className="accent">{t('title')}</span>
      </h1>
      <p className="lead">{t('lead')}</p>
      <CommunityFeed
        labels={labels}
        locale={locale}
        viewerEnabled={surfaceOpen('communityViewer')}
        photoUploadEnabled={surfaceOpen('communityPhotoUpload')}
        registrationOpen={publicRegistrationOpen()}
      />
    </PageShell>
  );
}
