import { useLocale, useTranslations } from 'next-intl';
import { ExternalLink } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/cn';
import { VideoPlayer } from './video-player';

export type VideoLike = {
  id: number;
  title: string;
  url: string;
  embedUrl: string | null;
  thumbnailUrl: string | null;
  channelName: string | null;
  isOfficial: boolean;
  category: string;
  publishedAt: Date;
  durationSeconds: number | null;
  provider: string;
  event?: { name: string; slug: string } | null;
  fighters?: { id: number; slug: string; fullName: string }[];
};

function duration(sec: number | null) {
  if (!sec) return null;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export function VideoCard({ video, className, large }: { video: VideoLike; className?: string; large?: boolean }) {
  const t = useTranslations('videos');
  const tc = useTranslations('common');
  const locale = useLocale();
  const d = duration(video.durationSeconds);
  return (
    <article className={cn('group flex flex-col', className)}>
      <VideoPlayer
        title={video.title}
        thumbnailUrl={video.thumbnailUrl}
        embedUrl={video.embedUrl}
        url={video.url}
        playLabel={t('play')}
        externalLabel={video.provider === 'youtube' ? tc('watchOnYouTube') : tc('watchOnSource', { source: video.channelName ?? 'ESPN' })}
        duration={d}
      />
      <div className="mt-2.5 min-w-0">
        <div className="mb-1 flex flex-wrap items-center gap-1.5">
          {video.isOfficial && <Badge tone="red">{t('officialBadge')}</Badge>}
          <Badge tone="outline">{t(`categories.${video.category}` as 'categories.other')}</Badge>
        </div>
        <h3 className={cn('bidi-isolate line-clamp-2 font-medium text-ink', large ? 'text-base' : 'text-sm')} dir="auto">
          {video.title}
        </h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
          <span>{video.channelName}</span>
          <span aria-hidden>·</span>
          <time dateTime={video.publishedAt.toISOString()}>{formatRelative(video.publishedAt, locale)}</time>
          {video.event && (
            <>
              <span aria-hidden>·</span>
              <Link href={`/events/${video.event.slug}`} className="truncate hover:text-ink" dir="ltr">
                {video.event.name.split(':')[0]}
              </Link>
            </>
          )}
        </p>
        {video.fighters && video.fighters.length > 0 && (
          <p className="mt-1 flex flex-wrap gap-x-2 text-xs">
            {video.fighters.slice(0, 3).map((f) => (
              <Link key={f.id} href={`/fighters/${f.slug}`} className="text-ink-2 hover:text-accent-strong" dir="ltr">
                {f.fullName}
              </Link>
            ))}
          </p>
        )}
        <a href={video.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] text-faint hover:text-ink">
          {tc('openOriginal')}
          <ExternalLink className="size-3" aria-hidden />
        </a>
      </div>
    </article>
  );
}
