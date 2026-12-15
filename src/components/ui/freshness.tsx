import { useLocale, useTranslations } from 'next-intl';
import { Database } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/cn';

/** "Source · last updated" attribution line shown wherever synced data is displayed. */
export function Freshness({
  source,
  updatedAt,
  error,
  className,
  staleAfterHours = 24,
}: {
  source: string;
  updatedAt: Date | null | undefined;
  error?: string | null;
  className?: string;
  staleAfterHours?: number;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const stale = !updatedAt || Date.now() - updatedAt.getTime() > staleAfterHours * 3600e3;
  return (
    <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-faint', className)}>
      <Database className="size-3" aria-hidden />
      <span>
        {t('common.source')}: <span className="text-muted">{source}</span>
      </span>
      <span aria-hidden>·</span>
      {updatedAt ? (
        <time dateTime={updatedAt.toISOString()} className={cn(stale && 'text-warn')} suppressHydrationWarning>
          {t('common.lastUpdated', { time: formatRelative(updatedAt, locale) })}
        </time>
      ) : (
        <span className="text-warn">{t('freshness.never')}</span>
      )}
      {error && stale && (
        <Link href="/sources" className="text-warn underline-offset-2 hover:underline">
          {t('freshness.stale')}
        </Link>
      )}
    </div>
  );
}
