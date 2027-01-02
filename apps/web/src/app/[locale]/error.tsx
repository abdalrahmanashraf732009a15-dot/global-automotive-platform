'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { StateBlock } from '@/components/StateBlock';

/**
 * The route-level error boundary.
 *
 * Without this file an unhandled error inside a route unmounts the tree and the
 * visitor gets a white page. With it, the header and footer stay, the reader
 * gets one plain sentence in their language, and there is a working retry
 * (Next's own reset, which re-renders the route) plus a way home.
 *
 * The error itself is not printed: a stack trace is not a message for a
 * visitor, and it can leak internals. It is logged for the operator.
 */
export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('states');
  const locale = useLocale();

  useEffect(() => {
    console.error('route error', error.digest ?? '', error.message);
  }, [error]);

  return (
    <div className="wrap page">
      <div className="vv-state-wrap">
        <StateBlock
          headingLevel={1}
          kind="error"
          title={t('errorTitle')}
          body={t('errorBody')}
          hint={t('errorHint')}
          actions={
            <>
              <button type="button" className="btn primary" onClick={() => reset()}>
                {t('retry')}
              </button>
              <Link className="btn ghost" href={`/${locale}`}>
                {t('home')}
              </Link>
            </>
          }
        />
      </div>
    </div>
  );
}
