import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CalendarDays, ExternalLink, MapPin, Radio, Tv } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { getEventBySlug, mainCardStart } from '@/lib/data/events';
import { sourceStatus } from '@/lib/data/sources';
import { sourceNames } from '@/lib/data/media';
import { getUserState } from '@/lib/user/data';
import { env } from '@/lib/env';
import { googleCalendarUrl, toCalendarEvent } from '@/lib/ics';
import { formatDateLong, formatTime } from '@/lib/format';
import { divisionName } from '@/lib/labels';
import { SectionHeader, EmptyState } from '@/components/ui/section';
import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { Freshness } from '@/components/ui/freshness';
import { StatusBadge } from '@/components/events/status-badge';
import { Countdown } from '@/components/events/countdown';
import { FightCard } from '@/components/events/fight-card';
import { CalendarButtons } from '@/components/events/calendar-buttons';
import { VideoCard } from '@/components/media/video-card';
import { NewsItem } from '@/components/media/news-item';
import { ToggleButton } from '@/components/personal/toggle-button';

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const ev = await getEventBySlug(slug);
  if (!ev) return {};
  const main = ev.fights.find((f) => f.isMainEvent);
  return {
    title: ev.name,
    description: main?.fighterA && main.fighterB ? `${main.fighterA.fullName} vs ${main.fighterB.fullName}` : ev.name,
  };
}

function segmentStart(fights: { cardSegment: string | null; scheduledAt: Date | null; status: string }[], seg: string) {
  const ts = fights.filter((f) => f.cardSegment === seg && f.scheduledAt && f.status !== 'cancelled').map((f) => f.scheduledAt!.getTime());
  return ts.length ? new Date(Math.min(...ts)) : null;
}

export default async function EventPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const ev = await getEventBySlug(slug);
  if (!ev) notFound();
  const t = await getTranslations();
  const [user, espn, names] = await Promise.all([getUserState(), sourceStatus('espn'), sourceNames()]);

  const upcoming = ev.status === 'scheduled' || ev.status === 'postponed';
  const active = ev.fights.filter((f) => f.status !== 'cancelled');
  const divisions = [...new Set(active.map((f) => f.weightDivisionId).filter(Boolean))] as string[];
  const mainStart = mainCardStart(ev.fights);
  const prelimStart = segmentStart(ev.fights, 'prelims');
  const earlyStart = segmentStart(ev.fights, 'early_prelims');
  const venue = ev.venue ? [ev.venue.name, ev.venue.city, ev.venue.state, ev.venue.country].filter(Boolean).join(', ') : null;
  const fightsWithResults = ev.fights.filter((f) => f.result).length;

  return (
    <div>
      <nav className="mb-4 text-xs text-muted">
        <Link href={ev.status === 'completed' ? '/events?tab=past' : '/events'} className="hover:text-ink">
          ← {t('common.backTo', { page: t('nav.events') })}
        </Link>
      </nav>

      <header className="card relative mb-8 overflow-hidden p-5 md:p-7">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-accent/70" aria-hidden />
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={ev.status} />
              {ev.detailLevel === 'basic' && <Badge tone="outline">{t('event.detailBasic')}</Badge>}
            </div>
            <h1 className="display display-caps text-2xl font-bold leading-tight text-ink md:text-4xl">
              <bdi>{ev.name}</bdi>
            </h1>
            <dl className="mt-3 grid gap-1.5 text-sm text-ink-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="size-4 text-faint" aria-hidden />
                <dt className="sr-only">{t('common.date')}</dt>
                <dd className="tabular">
                  {formatDateLong(ev.startsAt, locale)} · {formatTime(ev.startsAt, locale)} <span className="text-xs text-faint">({t('common.ksaTime')})</span>
                </dd>
              </div>
              {(mainStart || prelimStart || earlyStart) && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 ps-6 text-xs text-muted">
                  {earlyStart && (
                    <span>
                      {t('segments.early_prelims')}: <span className="tabular text-ink-2">{formatTime(earlyStart, locale)}</span>
                    </span>
                  )}
                  {prelimStart && (
                    <span>
                      {t('segments.prelims')}: <span className="tabular text-ink-2">{formatTime(prelimStart, locale)}</span>
                    </span>
                  )}
                  {mainStart && (
                    <span>
                      {t('segments.main')}: <span className="tabular text-ink-2">{formatTime(mainStart, locale)}</span>
                    </span>
                  )}
                </div>
              )}
              {venue && (
                <div className="flex items-center gap-2">
                  <MapPin className="size-4 text-faint" aria-hidden />
                  <dt className="sr-only">{t('events.venue')}</dt>
                  <dd>
                    <bdi>{venue}</bdi>
                  </dd>
                </div>
              )}
              {ev.broadcast && (
                <div className="flex items-center gap-2">
                  <Tv className="size-4 text-faint" aria-hidden />
                  <dt className="sr-only">{t('events.broadcast')}</dt>
                  <dd>
                    <bdi>{ev.broadcast}</bdi>
                  </dd>
                </div>
              )}
            </dl>
            {divisions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5" aria-label={t('events.divisions')}>
                {divisions.map((d) => (
                  <Badge key={d} tone="neutral">
                    {divisionName(d, locale)}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          {upcoming && ev.startsAt.getTime() > Date.now() && (
            <div className="shrink-0">
              <p className="mb-2 text-xs text-muted">{t('home.startsIn')}</p>
              <Countdown target={ev.startsAt.toISOString()} serverNow={Date.now()} name={ev.name} />
            </div>
          )}
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {ev.status === 'live' && (
            <Link href="/live" className={buttonClass('primary')}>
              <Radio className="size-4" aria-hidden />
              {t('event.viewLive')}
            </Link>
          )}
          <ToggleButton kind="event" id={ev.id} initial={user.savedEvents.has(ev.id)} labelOn={t('events.eventSaved')} labelOff={t('events.saveEvent')} />
          {(upcoming || ev.status === 'live') && (
            <CalendarButtons googleUrl={googleCalendarUrl(toCalendarEvent(ev, env.siteUrl, locale))} icsUrl={`/api/events/${ev.id}/ics?locale=${locale}`} />
          )}
          {ev.sourceUrl && (
            <a href={ev.sourceUrl} target="_blank" rel="noopener noreferrer" className={buttonClass('ghost')}>
              {t('common.openOriginal')}
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
      </header>

      <div className="grid gap-10 lg:grid-cols-3 lg:gap-8">
        <section aria-labelledby="h-card" className="min-w-0 lg:col-span-2">
          <SectionHeader
            title={<span id="h-card">{ev.status === 'completed' ? t('event.results') : t('event.fightCard')}</span>}
            note={t('events.fights', { count: active.length })}
          />
          {upcoming && <p className="mb-4 rounded-lg border border-line bg-surface px-4 py-3 text-xs text-muted">{t('events.listingNote')}</p>}
          {ev.fights.length ? (
            <FightCard fights={ev.fights} watchlist={user.watchlist} showStats />
          ) : (
            <EmptyState title={t('event.noFights')} />
          )}
          {ev.status === 'completed' && fightsWithResults < active.length && <p className="mt-4 text-xs text-muted">{t('event.resultsPending')}</p>}
          <p className="mt-4 text-xs text-faint">{t('common.timesInKsa')}</p>
          <Freshness className="mt-2" source="ESPN" updatedAt={ev.lastSyncedAt} error={espn?.lastError} staleAfterHours={upcoming ? 6 : 24 * 30} />
        </section>

        <aside className="min-w-0 space-y-10">
          <section aria-labelledby="h-hl">
            <SectionHeader title={<span id="h-hl">{t('event.highlights')}</span>} href="/videos" linkLabel={t('common.viewAll')} />
            {ev.videos.length ? (
              <div className="space-y-5">
                {ev.videos.slice(0, 4).map((v) => (
                  <VideoCard key={v.id} video={{ ...v, event: null }} />
                ))}
              </div>
            ) : (
              <EmptyState title={t('event.noHighlights')} />
            )}
          </section>
          {ev.news.length > 0 && (
            <section aria-labelledby="h-news">
              <SectionHeader title={<span id="h-news">{t('event.news')}</span>} />
              <div className="card divide-y divide-line px-4">
                {ev.news.map((n) => (
                  <div key={n.id} className="py-3">
                    <NewsItem item={{ ...n, sourceName: names[n.sourceId] }} compact />
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
