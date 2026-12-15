import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CalendarDays, MapPin, Radio, Trophy } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { getLiveEvent, getNextEvent, latestCompletedEvents, listUpcomingEvents, mainCardStart } from '@/lib/data/events';
import { latestResults } from '@/lib/data/results';
import { latestVideos, listNews } from '@/lib/data/media';
import { fightersByIds, trendingFighters } from '@/lib/data/fighters';
import { getChampions } from '@/lib/data/rankings';
import { isEmptyDatabase, sourceStatus } from '@/lib/data/sources';
import { getUserState, recentlyViewedIds } from '@/lib/user/data';
import { env } from '@/lib/env';
import { googleCalendarUrl, toCalendarEvent } from '@/lib/ics';
import { formatDateLong, formatTime } from '@/lib/format';
import { divisionName } from '@/lib/labels';
import { SectionHeader, EmptyState } from '@/components/ui/section';
import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { Freshness } from '@/components/ui/freshness';
import { FighterAvatar, Flag } from '@/components/ui/avatar';
import { Countdown } from '@/components/events/countdown';
import { FaceOff } from '@/components/events/face-off';
import { EventCard } from '@/components/events/event-card';
import { ResultLine } from '@/components/events/result-line';
import { CalendarButtons } from '@/components/events/calendar-buttons';
import { VideoCard } from '@/components/media/video-card';
import { NewsItem } from '@/components/media/news-item';
import { FighterCard } from '@/components/fighters/fighter-card';
import { ToggleButton } from '@/components/personal/toggle-button';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  const [empty, live, next, upcoming, completed, results, videos, news, trending, champs, user, espn] = await Promise.all([
    isEmptyDatabase(),
    getLiveEvent(),
    getNextEvent(),
    listUpcomingEvents({ pageSize: 7 }),
    latestCompletedEvents(4),
    latestResults(8),
    latestVideos(4, { officialOnly: true }),
    listNews({ pageSize: 6 }),
    trendingFighters(6),
    getChampions(),
    getUserState(),
    sourceStatus('espn'),
  ]);
  const [favorites, recent] = await Promise.all([
    fightersByIds([...user.favoriteFighters].slice(0, 6)),
    user.userId ? recentlyViewedIds(user.userId, 6).then(fightersByIds) : Promise.resolve([]),
  ]);

  const hero = next;
  const others = upcoming.filter((e) => e.id !== hero?.id && e.id !== live?.id).slice(0, 4);
  const main = hero?.fights.find((f) => f.isMainEvent && f.status !== 'cancelled') ?? hero?.fights.find((f) => f.status !== 'cancelled');
  const mainStart = hero ? mainCardStart(hero.fights) : null;
  const favDivisions = new Set(user.favoriteDivisions);
  const champions = [...champs.champions].sort((a, b) => Number(favDivisions.has(b.divisionKey)) - Number(favDivisions.has(a.divisionKey)));
  const toCard = (f: (typeof favorites)[number]) => ({ ...f, wins: f.record?.wins, losses: f.record?.losses, draws: f.record?.draws });

  return (
    <div className="space-y-10">
      <h1 className="sr-only">{t('meta.title')}</h1>

      {empty && (
        <div role="status" className="rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-ink-2">
          {t('freshness.syncing')}
        </div>
      )}

      {live && (
        <Link
          href="/live"
          className="flex items-center gap-3 rounded-lg border border-accent/50 bg-accent/10 px-4 py-3 transition-colors hover:bg-accent/15"
        >
          <span className="relative flex size-2.5" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex size-2.5 rounded-full bg-accent" />
          </span>
          <span className="text-xs font-semibold text-accent-strong">{t('home.liveNow')}</span>
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink" dir="ltr">
            {live.name}
          </span>
          <span className="hidden items-center gap-1 text-xs text-ink-2 sm:flex">
            <Radio className="size-3.5" aria-hidden />
            {t('home.liveCta')}
          </span>
        </Link>
      )}

      {/* Next event hero */}
      {hero ? (
        <section aria-labelledby="next-event" className="card relative overflow-hidden">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-accent/70" aria-hidden />
          <div className="grid gap-6 p-5 md:p-7 lg:grid-cols-[1.3fr_1fr] lg:items-center">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-accent-strong">{t('home.nextEvent')}</span>
                {hero.status === 'live' && <Badge tone="live">{t('status.live')}</Badge>}
                {main?.isTitleFight && (
                  <Badge tone="gold">
                    <Trophy className="size-3" aria-hidden />
                    {t('common.titleFight')}
                  </Badge>
                )}
              </div>
              <h2 id="next-event" className="display display-caps text-2xl font-bold leading-tight text-ink md:text-4xl">
                <Link href={`/events/${hero.slug}`} className="hover:text-accent-strong">
                  <bdi>{hero.name}</bdi>
                </Link>
              </h2>
              <dl className="mt-3 grid gap-1.5 text-sm text-ink-2">
                <div className="flex items-center gap-2">
                  <CalendarDays className="size-4 text-faint" aria-hidden />
                  <dt className="sr-only">{t('common.date')}</dt>
                  <dd className="tabular">
                    {formatDateLong(hero.startsAt, locale)} · {formatTime(hero.startsAt, locale)}{' '}
                    <span className="text-xs text-faint">({t('common.ksaTime')})</span>
                  </dd>
                </div>
                {mainStart && (
                  <div className="flex items-center gap-2 ps-6 text-xs text-muted">
                    <dt>{t('home.mainCardStarts')}:</dt>
                    <dd className="tabular">{formatTime(mainStart, locale)}</dd>
                  </div>
                )}
                {hero.venue && (
                  <div className="flex items-center gap-2">
                    <MapPin className="size-4 text-faint" aria-hidden />
                    <dt className="sr-only">{t('events.venue')}</dt>
                    <dd>
                      <bdi>{[hero.venue.name, hero.venue.city, hero.venue.country].filter(Boolean).join(', ')}</bdi>
                    </dd>
                  </div>
                )}
              </dl>
              <div className="mt-5">
                <p className="mb-2 text-xs text-muted">{t('home.startsIn')}</p>
                <Countdown target={hero.startsAt.toISOString()} serverNow={Date.now()} name={hero.name} />
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link href={`/events/${hero.slug}`} className={buttonClass('primary')}>
                  {t('home.fullCard')}
                </Link>
                <ToggleButton kind="event" id={hero.id} initial={user.savedEvents.has(hero.id)} labelOn={t('events.eventSaved')} labelOff={t('events.saveEvent')} />
                <CalendarButtons
                  googleUrl={googleCalendarUrl(toCalendarEvent(hero, env.siteUrl, locale))}
                  icsUrl={`/api/events/${hero.id}/ics?locale=${locale}`}
                />
              </div>
            </div>
            {main && (
              <div className="min-w-0">
                <p className="mb-3 text-center text-xs text-muted">
                  {t('common.mainEvent')} · {divisionName(main.weightDivisionId, locale, main.weightClassLabel)}
                  {main.scheduledRounds ? ` · ${t('common.rounds', { count: main.scheduledRounds })}` : ''}
                </p>
                <FaceOff a={main.fighterA} b={main.fighterB} recordA={main.fighterARecord} recordB={main.fighterBRecord} />
              </div>
            )}
          </div>
          <div className="border-t border-line px-5 py-2.5 md:px-7">
            <Freshness source="ESPN" updatedAt={hero.lastSyncedAt} error={espn?.lastError} staleAfterHours={6} />
          </div>
        </section>
      ) : (
        !empty && <EmptyState title={t('home.noUpcoming')} icon={<CalendarDays className="size-6" />} />
      )}

      <div className="grid gap-10 lg:grid-cols-3 lg:gap-8">
        <div className="min-w-0 space-y-10 lg:col-span-2">
          <section aria-labelledby="h-upcoming">
            <SectionHeader title={<span id="h-upcoming">{t('home.upcomingCards')}</span>} href="/events" linkLabel={t('common.viewAll')} />
            {others.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {others.map((e) => (
                  <EventCard key={e.id} event={e} />
                ))}
              </div>
            ) : (
              <EmptyState title={t('home.noUpcoming')} />
            )}
          </section>

          <section aria-labelledby="h-results">
            <SectionHeader title={<span id="h-results">{t('home.latestResults')}</span>} href="/results" linkLabel={t('common.viewAll')} />
            {results.length ? (
              <div className="card divide-y divide-line px-4">
                {results.map((r) => (
                  <ResultLine key={r.fightId} r={r} />
                ))}
              </div>
            ) : (
              <EmptyState title={t('home.noResults')} />
            )}
          </section>

          <section aria-labelledby="h-videos">
            <SectionHeader title={<span id="h-videos">{t('home.latestHighlights')}</span>} href="/videos" linkLabel={t('common.viewAll')} />
            {videos.length ? (
              <div className="grid gap-5 sm:grid-cols-2">
                {videos.map((v) => (
                  <VideoCard key={v.id} video={v} />
                ))}
              </div>
            ) : (
              <EmptyState title={t('home.noVideos')} />
            )}
          </section>

          <section aria-labelledby="h-completed">
            <SectionHeader title={<span id="h-completed">{t('home.latestEvents')}</span>} href="/events?tab=past" linkLabel={t('common.viewAll')} />
            {completed.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {completed.map((e) => (
                  <EventCard key={e.id} event={e} />
                ))}
              </div>
            ) : (
              <EmptyState title={t('home.noResults')} />
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-10">
          <section aria-labelledby="h-favs">
            <SectionHeader title={<span id="h-favs">{t('home.yourFavorites')}</span>} href="/my" linkLabel={t('common.viewAll')} />
            {favorites.length ? (
              <div className="space-y-2">
                {favorites.map((f) => (
                  <FighterCard key={f.id} f={toCard(f)} />
                ))}
              </div>
            ) : (
              <EmptyState title={t('home.noFavorites')} action={<Link href="/fighters" className={buttonClass('outline', 'sm')}>{t('nav.fighters')}</Link>} />
            )}
          </section>

          {recent.length > 0 && (
            <section aria-labelledby="h-recent">
              <SectionHeader title={<span id="h-recent">{t('home.recentlyViewed')}</span>} />
              <div className="flex flex-wrap gap-3">
                {recent.map((f) => (
                  <Link key={f.id} href={`/fighters/${f.slug}`} className="group flex w-16 flex-col items-center gap-1 text-center" title={f.fullName}>
                    <FighterAvatar name={f.fullName} src={f.headshotUrl} size={52} />
                    <span className="line-clamp-2 text-[11px] leading-tight text-muted group-hover:text-ink" dir="ltr">
                      {f.lastName ?? f.fullName}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="h-champs">
            <SectionHeader title={<span id="h-champs">{t('home.champions')}</span>} href="/rankings" linkLabel={t('common.viewAll')} />
            {champions.length ? (
              <div className="card divide-y divide-line">
                {champions.map((c) => {
                  const body = (
                    <>
                      <FighterAvatar name={c.fighterName} src={c.headshotUrl} size={36} ring="gold" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-ink">
                          <bdi>{c.fighterName}</bdi>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-muted">
                          <Flag src={c.flagUrl} label={c.countryName} />
                          <span className="truncate">{divisionName(c.divisionKey, locale)}</span>
                          {favDivisions.has(c.divisionKey) && <span className="size-1.5 rounded-full bg-accent" aria-label={t('home.yourDivisions')} />}
                        </div>
                      </div>
                      {c.isInterimChampion && <Badge tone="outline">{t('common.interimChampion')}</Badge>}
                    </>
                  );
                  return c.slug ? (
                    <Link key={`${c.divisionKey}-${c.fighterName}`} href={`/fighters/${c.slug}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-surface-2">
                      {body}
                    </Link>
                  ) : (
                    <div key={`${c.divisionKey}-${c.fighterName}`} className="flex items-center gap-3 px-3 py-2.5">
                      {body}
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState title={t('home.noChampions')} />
            )}
          </section>

          <section aria-labelledby="h-trending">
            <SectionHeader title={<span id="h-trending">{t('home.trendingFighters')}</span>} note={t('home.trendingNote')} href="/fighters" linkLabel={t('common.viewAll')} />
            {trending.length ? (
              <div className="space-y-2">
                {trending.map((f) => (
                  <FighterCard key={f.id} f={toCard(f)} />
                ))}
              </div>
            ) : (
              <EmptyState title={t('common.noData')} />
            )}
          </section>

          <section aria-labelledby="h-news">
            <SectionHeader title={<span id="h-news">{t('home.latestNews')}</span>} href="/news" linkLabel={t('common.viewAll')} />
            {news.rows.length ? (
              <div className="card divide-y divide-line px-4">
                {news.rows.map((n) => (
                  <div key={n.id} className="py-3">
                    <NewsItem item={n} compact />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title={t('home.noNews')} />
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
