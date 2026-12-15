'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { countdownParts } from '@/lib/format';
import { cn } from '@/lib/cn';

/** Live countdown to an instant. Renders server-computed values first to avoid layout shift. */
export function Countdown({ target, serverNow, name, size = 'lg' }: { target: string; serverNow: number; name: string; size?: 'lg' | 'sm' }) {
  const t = useTranslations('countdown');
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const p = countdownParts(new Date(target).getTime(), now);
  if (p.total <= 0) {
    return <div className="display display-caps text-lg font-semibold text-accent-strong">{t('started')}</div>;
  }
  const cells: [number, string][] = [
    [p.days, t('days')],
    [p.hours, t('hours')],
    [p.minutes, t('minutes')],
    [p.seconds, t('seconds')],
  ];
  return (
    <div role="timer" aria-label={t('label', { name })} className="flex gap-2" dir="ltr">
      {cells.map(([v, label], i) => (
        <div key={i} className={cn('flex flex-col items-center rounded-md border border-line bg-bg/60', size === 'lg' ? 'min-w-[64px] px-2 py-2' : 'min-w-[46px] px-1.5 py-1')}>
          <span className={cn('display tabular font-semibold leading-none text-ink', size === 'lg' ? 'text-3xl' : 'text-lg')} suppressHydrationWarning>
            {String(v).padStart(2, '0')}
          </span>
          <span className="mt-1 text-[10px] text-muted">{label}</span>
        </div>
      ))}
    </div>
  );
}
