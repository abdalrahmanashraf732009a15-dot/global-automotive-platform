import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { CommunityFeed } from '@/components/CommunityFeed';
import { communityLabels } from '@/components/community-labels';
import { publicRegistrationOpen, surfaceOpen } from '@/lib/surface-flags';
import { PageHero } from '@/components/ApprovedVisual';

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
  const labels = await communityLabels(locale);

  return (
    <PageShell>
      <p className="crumbs">
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('title')}</span>
      </p>
      <PageHero
        title={
          locale === 'ar' ? (
            <>
              <span className="accent">{t('title')}</span> VISION
            </>
          ) : (
            <>
              VISION <span className="accent">{t('title')}</span>
            </>
          )
        }
        lead={t('lead')}
      />
      <div className="vv-community-layout">
        <CommunityFeed
          labels={labels}
          locale={locale}
          viewerEnabled={surfaceOpen('communityViewer')}
          photoUploadEnabled={surfaceOpen('communityPhotoUpload')}
          registrationOpen={publicRegistrationOpen()}
        />
        <aside className="vv-rail" aria-label={t('railTrending')}>
          <section className="vv-rail-card">
            <h2>{t('railTrending')}</h2>
            <p>{t('railEmpty')}</p>
          </section>
          <section className="vv-rail-card">
            <h2>{t('railCreators')}</h2>
            <p>{t('railEmpty')}</p>
          </section>
          <section className="vv-rail-card">
            <h2>{t('railTags')}</h2>
            <p>{t('closedNote')}</p>
          </section>
        </aside>
      </div>
    </PageShell>
  );
}
