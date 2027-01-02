import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { CommunityFeed } from '@/components/CommunityFeed';
import { communityLabels } from '@/components/community-labels';
import { publicRegistrationOpen, surfaceOpen } from '@/lib/surface-flags';
import { PageHero } from '@/components/ApprovedVisual';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* Deployment flags are per-request state, as on the feed page. */
export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const v = await getTranslations({ locale, namespace: 'vision' });
  return { title: v('communityPostTitle') };
}

/**
 * Approved design 08: one community post with its comments open. The post
 * is read through the same proxy/API visibility as the feed (published
 * public, or the owner's own held/hidden post); a missing or unavailable
 * post is an honest not-found state, never an invented post. Share links
 * from the feed point here, so a post outside the first feed page opens.
 */
export default async function CommunityPostPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!UUID.test(id)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'pages.community' });
  const v = await getTranslations({ locale, namespace: 'vision' });
  const labels = await communityLabels(locale);
  return (
    <PageShell>
      <p className="crumbs">
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/${locale}/community`}>{t('title')}</Link>
        <span aria-hidden="true">/</span>
        <span>{v('communityPostTitle')}</span>
      </p>
      <PageHero
        title={
          <>
            VISION <span className="accent">{v('communityPostTitle')}</span>
          </>
        }
        actions={
          <Link className="btn ghost" href={`/${locale}/community`}>
            {v('communityBackToCommunity')}
          </Link>
        }
      />
      <CommunityFeed
        labels={labels}
        locale={locale}
        postId={id}
        viewerEnabled={surfaceOpen('communityViewer')}
        photoUploadEnabled={surfaceOpen('communityPhotoUpload')}
        registrationOpen={publicRegistrationOpen()}
      />
    </PageShell>
  );
}
