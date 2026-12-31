import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { CommunityFeed } from '@/components/CommunityFeed';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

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
 * Community (approved design): composer with a working add-photo button,
 * full uncropped photos with the text beside them, and a working feed.
 * Accounts and the public community API are not open yet, so posts are kept
 * on the visitor's device only — the page states that plainly instead of
 * showing invented posts or dead controls.
 */
export default async function Community({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'pages.community' });
  const v = await getTranslations({ locale, namespace: 'vision' });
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
    'communityPublished',
    'communityLocalNote',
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
  ] as const;
  const labels = Object.fromEntries(keys.map((k) => [k, v(k)]));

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
      <CommunityFeed labels={labels} />
    </PageShell>
  );
}
