import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { LockIcon, PageHero } from '@/components/ApprovedVisual';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const v = await getTranslations({ locale, namespace: 'vision' });
  return {
    title: v('visualRecoveryTitle'),
    description: v('visualRecoveryLead'),
    robots: { index: false, follow: false },
  };
}

/**
 * Account recovery (approved design 29): the three-step frame — email,
 * verification code, new password — drawn disabled while recovery is locked
 * by decision. Nothing is sent and no code is promised until accounts open
 * and the recovery service is proven.
 */
export default async function RecoveryPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const v = await getTranslations('vision');
  const steps = [v('visualRecoveryStep1'), v('visualRecoveryStep2'), v('visualRecoveryStep3')];

  return (
    <PageShell>
      <div className="vv-recovery">
        <PageHero
          eyebrow={v('visualLockedBadge')}
          title={v('visualRecoveryTitle')}
          lead={v('visualRecoveryLead')}
          actions={
            <span className="vv-lock-badge">
              <LockIcon /> {v('visualLockedBadge')}
            </span>
          }
        />
        <ol className="vv-steps" aria-label={v('visualRecoveryTitle')}>
          {steps.map((step, i) => (
            <li
              key={step}
              className={i === 0 ? 'is-on' : undefined}
              aria-current={i === 0 ? 'step' : undefined}
            >
              <span className="vv-step-dot" aria-hidden="true">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
        <p className="vv-composer-lock" role="note">
          <LockIcon /> {v('visualRecoveryLocked')}
        </p>
        <form className="vv-disabled-form" aria-disabled="true">
          <fieldset disabled>
            <section className="vv-recovery-card" aria-label={v('visualRecoveryStep1Title')}>
              <h2>{v('visualRecoveryStep1Title')}</h2>
              <p>{v('visualRecoveryStep1Body')}</p>
              <label>
                {v('visualRecoveryStep1')}
                <span className="vv-input-wrap">
                  <svg
                    width="18"
                    height="18"
                    className="vv-ico"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <rect x="3" y="5.5" width="18" height="13" rx="2" />
                    <path d="m3.5 7 8.5 6 8.5-6" />
                  </svg>
                  <input type="email" autoComplete="email" />
                </span>
              </label>
              <button type="submit" className="btn primary">
                {v('visualRecoverySendCode')}
              </button>
            </section>
            <section className="vv-recovery-card" aria-label={v('visualRecoveryStep2Title')}>
              <h2>{v('visualRecoveryStep2Title')}</h2>
              <p>{v('visualRecoveryStep2Body')}</p>
              <div className="vv-code-row" role="group" aria-label={v('visualRecoveryCode')}>
                {[1, 2, 3, 4].map((n) => (
                  <input
                    key={n}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={1}
                    aria-label={`${v('visualRecoveryCode')} ${n}`}
                  />
                ))}
              </div>
            </section>
            <section className="vv-recovery-card" aria-label={v('visualRecoveryStep3Title')}>
              <h2>{v('visualRecoveryStep3Title')}</h2>
              <p>{v('visualRecoveryStep3Body')}</p>
              <label>
                {v('visualRecoveryNewPassword')}
                <input type="password" autoComplete="new-password" />
              </label>
              <label>
                {v('visualRecoveryConfirmPassword')}
                <input type="password" autoComplete="new-password" />
              </label>
              <button type="submit" className="btn primary">
                {v('visualRecoverySave')}
              </button>
            </section>
          </fieldset>
        </form>
        <p>
          <Link href={`/${locale}/sign-in`}>{v('visualRecoveryBack')}</Link>
        </p>
      </div>
    </PageShell>
  );
}
