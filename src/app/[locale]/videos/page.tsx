import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Info, Search } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { getVideo, listVideos, videoCategoryCounts } from '@/lib/data/media';
import { sourceStatus } from '@/lib/data/sources';
import { VIDEO_CATEGORIES } from '@/lib/classify';
import { formatDateLong } from '@/lib/format';
import { PageHeader, EmptyState } from '@/components/ui/section';
import { features } from '@/lib/env';
import { ChipTabs } from '@/components/ui/chip-tabs';
import { Pagination } from '@/components/ui/pagination';
import { Freshness } from '@/components/ui/freshness';
import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { VideoCard } from '@/components/media/video-card';
import { VideoPlayer } from '@/components/media/video-player';

type SP = { category?: string; q?: string; page?: string; v?: string };

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'videos' });
  return { title: t('title'), description: t('subtitle') };
}

export default async function VideosPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations();
  const category = (VIDEO_CATEGORIES as readonly string[]).includes(sp.category ?? '') ? sp.category : undefined;
  const q = sp.q?.slice(0, 60) || undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const vid = Number(sp.v);
  const [res, counts, yt, featuredPick] = await Promise.all([
    listVideos({ category, q, page, pageSize: 24 }),
    videoCategoryCounts(),
    sourceStatus('youtube'),
    Number.isInteger(vid) && vid > 0 ? getVideo(vid) : Promise.resolve(null),
  ]);
  const featured = featuredPick ?? (page === 1 && !q ? res.rows.find((v) => v.embedUrl) ?? null : null);
  const rest = res.rows.filter((v) => v.id !== featured?.id);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const qs = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    Object.entries({ q, ...extra }).forEach(([k, v]) => v && p.set(k, v));
    const s = p.toString();
    return s ? `?${s}` : '';
  };

  return (
    <div>
      <PageHeader title={t('videos.title')} subtitle={t('videos.subtitle')} />
      <ChipTabs
        label={t('videos.title')}
        active={category ?? 'all'}
        items={[
          { key: 'all', label: t('videos.categories.all'), href: `/videos${qs({})}`, count: total },
          ...VIDEO_CATEGORIES.filter((c) => counts[c]).map((c) => ({
            key: c,
            label: t(`videos.categories.${c}` as 'videos.categories.other'),
            href: `/videos${qs({ category: c })}`,
            count: counts[c],
          })),
        ]}
      />
      <form className="mb-6 flex max-w-md gap-2" role="search">
        {category && <input type="hidden" name="category" value={category} />}
        <label className="relative flex-1">
          <span className="sr-only">{t('videos.searchPlaceholder')}</span>
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <input name="q" defaultValue={q} placeholder={t('videos.searchPlaceholder')} className="field ps-9" autoComplete="off" />
        </label>
        <button type="submit" className={buttonClass('secondary')}>
          {t('common.search')}
        </button>
      </form>

      {featured && (
        <section aria-label={t('videos.featured')} className="card mb-8 grid gap-5 p-4 md:p-5 lg:grid-cols-[1.6fr_1fr]">
          <VideoPlayer
            key={featured.id}
            title={featured.title}
            thumbnailUrl={featured.thumbnailUrl}
            embedUrl={featured.embedUrl}
            url={featured.url}
            playLabel={t('videos.play')}
            externalLabel={featured.provider === 'youtube' ? t('common.watchOnYouTube') : t('common.watchOnSource', { source: featured.channelName ?? 'ESPN' })}
            autoLoad={Boolean(featuredPick && featured.embedUrl)}
          />
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap gap-1.5">
              <Badge tone="neutral">{t('videos.featured')}</Badge>
              {featured.isOfficial && <Badge tone="red">{t('videos.officialBadge')}</Badge>}
              <Badge tone="outline">{t(`videos.categories.${featured.category}` as 'videos.categories.other')}</Badge>
            </div>
            <h2 className="text-lg font-semibold text-ink" dir="auto">
              {featured.title}
            </h2>
            <p className="mt-1 text-xs text-muted">
              {featured.channelName} · {t('videos.published', { date: formatDateLong(featured.publishedAt, locale) })}
            </p>
            {featured.description && (
              <p className="mt-3 line-clamp-5 whitespace-pre-line text-sm text-muted" dir="auto">
                {featured.description}
              </p>
            )}
            {(featured.event || featured.fighters.length > 0) && (
              <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                {featured.event && (
                  <Link href={`/events/${featured.event.slug}`} className="rounded bg-surface-3 px-2 py-1 text-ink-2 hover:text-ink">
                    <bdi>{featured.event.name}</bdi>
                  </Link>
                )}
                {featured.fighters.map((f) => (
                  <Link key={f.id} href={`/fighters/${f.slug}`} className="rounded bg-surface-3 px-2 py-1 text-ink-2 hover:text-ink">
                    <bdi>{f.fullName}</bdi>
                  </Link>
                ))}
              </div>
            )}
            <a href={featured.url} target="_blank" rel="noopener noreferrer" className={buttonClass('ghost', 'sm', 'mt-3 -ms-3')}>
              {featured.provider === 'youtube' ? t('common.watchOnYouTube') : t('common.openOriginal')}
            </a>
          </div>
        </section>
      )}

      {rest.length ? (
        <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {rest.map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
        </div>
      ) : (
        !featured && <EmptyState title={t('videos.noVideos')} body={!features.youtubeApi() ? t('videos.notConfigured') : undefined} />
      )}

      <Pagination page={res.page} total={res.total} pageSize={res.pageSize} basePath="/videos" params={{ category, q }} />

      <div className="mt-8 flex gap-3 rounded-lg border border-line bg-surface px-4 py-3 text-xs text-muted">
        <Info className="mt-0.5 size-4 shrink-0 text-faint" aria-hidden />
        <div>
          <p>{t('videos.embedNote')}</p>
          <p className="mt-1">{t('videos.autoCategory')}</p>
        </div>
      </div>
      <Freshness className="mt-3" source="YouTube (UFC)" updatedAt={yt?.lastSuccessAt} error={yt?.lastError} staleAfterHours={6} />
    </div>
  );
}
