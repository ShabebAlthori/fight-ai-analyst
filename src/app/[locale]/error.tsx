'use client';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('errors');
  const tc = useTranslations('common');
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center" role="alert">
      <h1 className="display display-caps text-2xl font-semibold">{t('title')}</h1>
      <p className="mt-2 max-w-md text-sm text-muted">{t('body')}</p>
      {error.digest && <p className="mt-2 font-mono text-[11px] text-faint">ref: {error.digest}</p>}
      <Button variant="primary" className="mt-6" onClick={reset}>
        {tc('retry')}
      </Button>
    </div>
  );
}
