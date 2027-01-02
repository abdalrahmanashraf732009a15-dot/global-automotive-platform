import { getTranslations } from 'next-intl/server';

/** Labels for CommunityFeed (feed and design-08 post detail share them). */
export async function communityLabels(locale: string) {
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
    'communityEmptyLeadTextOnly',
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
    'communityCommentsNewest',
    'communityCommentsOldest',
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
    'communityPostNotFound',
  ] as const;
  const labels: Record<string, string | undefined> = Object.fromEntries(keys.map((k) => [k, v(k)]));
  labels.communityLoading = states('loading');
  labels.communityLoadErrorTitle = states('unavailableTitle');
  labels.communityLoadErrorBody = states('unavailableBody');
  labels.communityRetry = states('retry');
  labels.communityActionError = partsMarket('actionError');
  const optionalKeys = [
    'communityLoginRequired',
    'communityPublishedServer',
    'communityHeldForReview',
    'communityImagePreviewNote',
    'communityLoadMore',
    'communityReport',
    'communityReportPlaceholder',
    'communityReported',
    'communityReportDone',
    'communityNoComments',
    'communityDeletePhoto',
    'communityDeletePhotoConfirm',
    'communityPhotoDeleted',
    'communityPhotoDeleteError',
    'communityDraftSaved',
    'communityDraftRestored',
    'communityDraftSaveFailed',
    'communityDraftDelete',
    'communityDeleteConfirm',
    'communityDraftPhotoNotSaved',
    'communityBackToCommunity',
    'communityVisibilityPublic',
    'communityNewPost',
    'communityPhotoOptional',
    'visualCommunityLockedComposer',
    'visualLockedBadge',
    'visualLockedNote',
  ] as const;
  for (const k of optionalKeys) {
    if (v.has(k as never)) labels[k] = v(k as never);
  }
  return labels;
}
