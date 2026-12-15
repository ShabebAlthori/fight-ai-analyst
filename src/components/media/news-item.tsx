import { useLocale, useTranslations } from 'next-intl';
import { ExternalLink } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/cn';

export type NewsLike = {
  id: number;
  headline: string;
  summary?: string | null;
  url: string;
  imageUrl?: string | null;
  publishedAt: Date;
  sourceId: string;
  sourceName?: string;
  category: string;
  confirmation: string;
  author?: string | null;
  fighters?: { id: number; slug: string; fullName: string }[];
  events?: { id: number; slug: string; name: string }[];
};

const CONF_TONE: Record<string, BadgeTone> = { official: 'red', confirmed: 'green', report: 'warn', coverage: 'outline' };

export function NewsItem({ item, compact, showImage = true }: { item: NewsLike; compact?: boolean; showImage?: boolean }) {
  const t = useTranslations('news');
  const tc = useTranslations('common');
  const locale = useLocale();
  return (
    <article className={cn('flex gap-4', !compact && 'card p-4')}>
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
          <Badge tone={CONF_TONE[item.confirmation] ?? 'outline'}>{t(`confirmation.${item.confirmation}` as 'confirmation.coverage')}</Badge>
          {!compact && <Badge tone="neutral">{t(`categories.${item.category}` as 'categories.general')}</Badge>}
          {locale === 'ar' && <span className="text-[10px] text-faint">{tc('contentInEnglish')}</span>}
        </div>
        <h3 className={cn('font-semibold text-ink', compact ? 'text-sm' : 'text-[15px]')} lang="en">
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="hover:text-accent-strong">
            <bdi>{item.headline}</bdi>
          </a>
        </h3>
        {!compact && item.summary && (
          <p className="mt-1 line-clamp-2 text-sm text-muted" lang="en">
            <bdi>{item.summary}</bdi>
          </p>
        )}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-xs text-faint">
          <span className="text-ink-2">{item.sourceName ?? item.sourceId}</span>
          <span aria-hidden>·</span>
          <time dateTime={item.publishedAt.toISOString()}>{formatRelative(item.publishedAt, locale)}</time>
          {item.author && !compact && (
            <>
              <span aria-hidden>·</span>
              <span dir="ltr">{t('by', { author: item.author })}</span>
            </>
          )}
          {!compact && (
            <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-ink">
              <span aria-hidden>·</span>
              {tc('readOnSource', { source: item.sourceName ?? item.sourceId })}
              <ExternalLink className="size-3" aria-hidden />
            </a>
          )}
        </p>
        {!compact && ((item.fighters?.length ?? 0) > 0 || (item.events?.length ?? 0) > 0) && (
          <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
            {item.events?.map((e) => (
              <Link key={`e${e.id}`} href={`/events/${e.slug}`} className="rounded bg-surface-3 px-1.5 py-0.5 text-ink-2 hover:text-ink" dir="ltr">
                {e.name.split(':')[0]}
              </Link>
            ))}
            {item.fighters?.map((f) => (
              <Link key={f.id} href={`/fighters/${f.slug}`} className="rounded bg-surface-3 px-1.5 py-0.5 text-ink-2 hover:text-ink" dir="ltr">
                {f.fullName}
              </Link>
            ))}
          </p>
        )}
      </div>
      {showImage && !compact && item.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="hidden h-24 w-36 shrink-0 rounded-md object-cover sm:block" />
      )}
    </article>
  );
}
