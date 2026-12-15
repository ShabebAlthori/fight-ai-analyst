import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ExternalLink, Swords, Trophy } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { fighterBouts, fighterHistory, getFighterBySlug, newsForFighter, upcomingBoutsFor, videosForFighter } from '@/lib/data/fighters';
import { rankingsForFighters } from '@/lib/data/rankings';
import { sourceNames } from '@/lib/data/media';
import { getUserState } from '@/lib/user/data';
import { requestProfileSync } from '@/lib/sync/on-demand';
import { countryName } from '@/lib/countries';
import { divisionName, stanceName, styleName } from '@/lib/labels';
import { ageFrom, formatDate, formatHeight, formatNumber, formatReach, formatShortDate } from '@/lib/format';
import { METRICS, currentStreak, lastN } from '@/lib/fighter-metrics';
import { SectionHeader, EmptyState } from '@/components/ui/section';
import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { Flag } from '@/components/ui/avatar';
import { Freshness } from '@/components/ui/freshness';
import { FightRow } from '@/components/events/fight-row';
import { VideoCard } from '@/components/media/video-card';
import { NewsItem } from '@/components/media/news-item';
import { ToggleButton } from '@/components/personal/toggle-button';
import { RecordView } from '@/components/personal/record-view';
import { RecordBreakdown } from '@/components/fighters/record-breakdown';
import { ResultChip } from '@/components/fighters/result-chip';
import { StatRow } from '@/components/fighters/stat-meter';

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const f = await getFighterBySlug(slug);
  if (!f) return {};
  return { title: f.fullName, description: f.nickname ? `${f.fullName} “${f.nickname}”` : f.fullName };
}

const PROFILE_STALE_MS = 7 * 864e5;

export default async function FighterPage({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const f = await getFighterBySlug(slug);
  if (!f) notFound();
  const t = await getTranslations();

  if (!f.profileSyncedAt || Date.now() - f.profileSyncedAt.getTime() > PROFILE_STALE_MS) requestProfileSync(f.id);

  const [history, bouts, upcoming, ranks, videos, news, user, names] = await Promise.all([
    fighterHistory(f.id),
    fighterBouts(f.id, 40),
    upcomingBoutsFor(f.id),
    rankingsForFighters([f.id]),
    videosForFighter(f.id, 6),
    newsForFighter(f.id, 6),
    getUserState(),
    sourceNames(),
  ]);

  const country = countryName(f.countryCode, f.country, locale);
  const age = ageFrom(f.birthDate);
  const rec = f.record;
  // Without a synced profile, fall back to the record printed on the latest fight card (labelled as such).
  const listedRecord = !rec
    ? bouts.map((b) => (b.fighterAId === f.id ? b.fighterARecord : b.fighterBRecord)).find((r): r is string => Boolean(r))
    : null;
  const streak = currentStreak(history);
  const last5 = lastN(history, 5);
  const divRanks = ranks.filter((r) => !r.divisionKey.endsWith('p4p'));
  const p4p = ranks.filter((r) => r.divisionKey.endsWith('p4p'));
  const stats = f.stats;
  const shown = METRICS.filter((m) => stats && stats[m.key] != null);
  const missing = METRICS.filter((m) => !stats || stats[m.key] == null);
  const timeline =
    history.length > 0
      ? history
          .filter((h) => h.result)
          .map((h) => ({
            key: `h${h.id}`,
            date: h.date,
            result: h.result,
            opponent: h.opponentName,
            method: h.method,
            methodDetail: h.methodDetail,
            round: h.round,
            time: h.time,
            event: h.eventName,
            league: h.league,
            title: h.titleFight,
          }))
      : bouts
          .filter((b) => b.result)
          .map((b) => {
            const opp = b.fighterAId === f.id ? b.fighterB : b.fighterA;
            const r = b.result!;
            const res = r.outcome === 'win' ? (r.winnerId === f.id ? 'W' : 'L') : r.outcome === 'draw' ? 'D' : 'NC';
            return {
              key: `b${b.id}`,
              date: b.event.startsAt,
              result: res,
              opponent: opp?.fullName ?? null,
              method: r.method,
              methodDetail: r.methodDetail,
              round: r.round,
              time: r.time,
              event: b.event.name,
              league: 'UFC',
              title: b.isTitleFight,
            };
          });

  const bio = (
    <section className="card p-4">
            <h2 className="sr-only">
              {t('fighter.record')}
            </h2>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              {(
                [
                  ['age', age != null ? t('common.years', { count: age }) : null],
                  ['height', formatHeight(f.heightIn, locale)],
                  ['reach', formatReach(f.reachIn, locale)],
                  ['stance', stanceName(f.stance, locale)],
                  ['weightClass', f.weightDivisionId ? divisionName(f.weightDivisionId, locale) : null],
                  ['style', styleName(f.fightingStyle, locale)],
                  ['team', f.association],
                  ['nationality', country],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className={k === 'team' ? 'col-span-2' : undefined}>
                  <dt className="text-[11px] text-muted">{t(`fighter.${k}`)}</dt>
                  <dd className="mt-0.5 text-ink">{v ? <bdi>{v}</bdi> : <span className="text-faint">{t('common.notAvailable')}</span>}</dd>
                </div>
              ))}
            </dl>
            <Freshness className="mt-4" source="ESPN" updatedAt={f.profileSyncedAt} staleAfterHours={24 * 7} />
          </section>
  );

  return (
    <div>
      <RecordView fighterId={f.id} />
      <nav className="mb-4 text-xs text-muted">
        <Link href="/fighters" className="hover:text-ink">
          ← {t('common.backTo', { page: t('nav.fighters') })}
        </Link>
      </nav>

      <header className="card relative mb-8 overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-accent/70" aria-hidden />
        <div className="grid gap-6 p-5 md:grid-cols-[auto_1fr] md:p-7">
          <div className="relative mx-auto size-44 overflow-hidden rounded-xl bg-surface-2 md:size-52">
            {f.headshotUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={f.headshotUrl} alt={f.fullName} referrerPolicy="no-referrer" className="h-full w-full object-cover object-top" />
            ) : (
              <div className="display flex h-full w-full items-center justify-center text-5xl text-faint">
                {f.fullName
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')}
              </div>
            )}
          </div>
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              {divRanks.map((r) =>
                r.isChampion ? (
                  <Badge key={r.divisionKey} tone="gold">
                    <Trophy className="size-3" aria-hidden />
                    {r.isInterimChampion
                      ? t('fighter.interimOf', { division: divisionName(r.divisionKey, locale) })
                      : t('fighter.championOf', { division: divisionName(r.divisionKey, locale) })}
                  </Badge>
                ) : (
                  <Badge key={r.divisionKey} tone="outline">
                    {t('fighter.rankIn', { rank: r.rank, division: divisionName(r.divisionKey, locale) })}
                  </Badge>
                ),
              )}
              {p4p.map((r) => (
                <Badge key={r.divisionKey} tone="neutral">
                  {t('fighter.rankIn', { rank: r.rank, division: divisionName(r.divisionKey, locale) })}
                </Badge>
              ))}
            </div>
            <h1 className="display display-caps text-3xl font-bold leading-tight text-ink md:text-5xl">
              <bdi>{f.fullName}</bdi>
            </h1>
            {f.nickname && (
              <p className="mt-1 text-sm text-muted">
                <bdi>“{f.nickname}”</bdi>
              </p>
            )}
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
              {country && (
                <span className="flex items-center gap-1.5">
                  <Flag src={f.flagUrl} label={country} />
                  {country}
                </span>
              )}
              {f.weightDivisionId && <span>{divisionName(f.weightDivisionId, locale)}</span>}
            </p>

            <div className="mt-5 flex flex-wrap items-end gap-6">
              {rec ? (
                <dl className="flex gap-5" aria-label={t('fighter.record')}>
                  {(
                    [
                      ['wins', rec.wins],
                      ['losses', rec.losses],
                      ['draws', rec.draws],
                      ...(rec.noContests ? [['noContests', rec.noContests] as const] : []),
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-[11px] text-muted">{t(`fighter.${k}`)}</dt>
                      <dd className="display text-4xl font-bold leading-none text-ink">{formatNumber(v, locale)}</dd>
                    </div>
                  ))}
                </dl>
              ) : listedRecord ? (
                <div>
                  <p className="text-[11px] text-muted">{t('fighter.record')}</p>
                  <p className="display text-4xl font-bold leading-none text-ink" dir="ltr">
                    {listedRecord}
                  </p>
                  <p className="mt-1 text-[11px] text-faint">{t('fighter.recordFromCard')}</p>
                </div>
              ) : null}
              {streak && (
                <div>
                  <p className="text-[11px] text-muted">{t('fighter.streak')}</p>
                  <p className={streak.kind === 'W' ? 'text-sm font-semibold text-win' : 'text-sm font-semibold text-loss'}>
                    {streak.kind === 'W' ? t('fighter.winStreak', { count: streak.count }) : t('fighter.lossStreak', { count: streak.count })}
                  </p>
                </div>
              )}
              {last5.length > 0 && (
                <div>
                  <p className="mb-1 text-[11px] text-muted">{t('fighter.lastFive')}</p>
                  <div className="flex gap-1">
                    {last5.map((h) => (
                      <ResultChip key={h.id} result={h.result} />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              <ToggleButton kind="fighter" id={f.id} initial={user.favoriteFighters.has(f.id)} labelOn={t('common.following')} labelOff={t('common.follow')} />
              <Link href={`/compare?a=${f.slug}`} className={buttonClass('outline')}>
                <Swords className="size-4" aria-hidden />
                {t('fighter.compareWith')}
              </Link>
              {f.sourceUrl && (
                <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" className={buttonClass('ghost')}>
                  {t('fighter.viewOnSource')}
                  <ExternalLink className="size-3.5" aria-hidden />
                </a>
              )}
            </div>
          </div>
        </div>
        {!f.profileSyncedAt && <p className="border-t border-line px-5 py-2.5 text-xs text-warn md:px-7">{t('fighter.profilePending')}</p>}
      </header>

      <div className="grid gap-10 lg:grid-cols-3 lg:gap-8">
        <div className="min-w-0 space-y-10 lg:col-span-2">
          <div className="lg:hidden">{bio}</div>
          {upcoming.length > 0 && (
            <section aria-labelledby="h-up">
              <SectionHeader title={<span id="h-up">{t('fighter.upcoming')}</span>} />
              <div className="space-y-2">
                {upcoming.map((b) => (
                  <div key={b.id}>
                    <p className="mb-1 text-xs text-muted">
                      <Link href={`/events/${b.event.slug}`} className="hover:text-ink">
                        <bdi>{b.event.name}</bdi>
                      </Link>{' '}
                      · <span className="tabular">{formatDate(b.event.startsAt, locale)}</span>
                    </p>
                    <FightRow fight={b} inWatchlist={user.watchlist.has(b.id)} />
                  </div>
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="h-stats">
            <SectionHeader title={<span id="h-stats">{t('fighter.stats')}</span>} />
            <div className="card p-4 md:p-5">
              {rec && rec.wins > 0 && (
                <div className="mb-5 border-b border-line pb-5">
                  <RecordBreakdown wins={rec.wins} ko={rec.koTkoWins} sub={rec.submissionWins} dec={rec.decisionWins} />
                  {rec.decisionWins != null && <p className="mt-2 text-[11px] text-faint">{t('fighter.decWins')}: {t('fighter.decisionDerived')}</p>}
                </div>
              )}
              {shown.length ? (
                <div className="grid gap-x-8 md:grid-cols-2">
                  {(['striking', 'grappling', 'finishing'] as const).map((g) => {
                    const rows = shown.filter((m) => m.group === g);
                    if (!rows.length) return null;
                    return (
                      <div key={g}>
                        <h3 className="mb-1 mt-2 text-xs font-semibold text-ink-2">{t(`fighter.${g}`)}</h3>
                        <dl className="divide-y divide-line/70">
                          {rows.map((m) => (
                            <StatRow key={m.key} label={t(`fighter.${m.label}` as 'fighter.slpm')} value={stats![m.key]!} kind={m.kind} />
                          ))}
                        </dl>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-muted">{t('common.notProvided')}</p>
              )}
              <p className="mt-4 text-[11px] text-faint">{t('fighter.statsSource', { source: 'ESPN' })}</p>
              {missing.length > 0 && (
                <p className="mt-1 text-[11px] text-faint">{t('fighter.unavailableStats', { list: missing.map((m) => t(`fighter.${m.label}` as 'fighter.slpm')).join(locale === 'ar' ? '، ' : ', ') })}</p>
              )}
            </div>
          </section>

          <section aria-labelledby="h-career">
            <SectionHeader title={<span id="h-career">{t('fighter.career')}</span>} note={history.length ? t('fighter.careerNote') : undefined} />
            {timeline.length ? (
              <div className="card overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-xs text-muted">
                      <th scope="col" className="px-4 py-2.5 text-start font-medium">{t('common.result')}</th>
                      <th scope="col" className="px-3 py-2.5 text-start font-medium">{t('fighter.opponent')}</th>
                      <th scope="col" className="px-3 py-2.5 text-start font-medium">{t('common.method')}</th>
                      <th scope="col" className="hidden px-3 py-2.5 text-start font-medium sm:table-cell">{t('common.round')}</th>
                      <th scope="col" className="hidden px-4 py-2.5 text-start font-medium md:table-cell">{t('common.event')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {timeline.map((h) => (
                      <tr key={h.key} className="border-b border-line/70 last:border-0">
                        <td className="px-4 py-2.5 align-top">
                          <ResultChip result={h.result} />
                          <div className="mt-1 whitespace-nowrap text-[11px] text-faint tabular">{formatShortDate(h.date, locale)}</div>
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <bdi className="font-medium text-ink">{h.opponent ?? '—'}</bdi>
                          {h.title && <Trophy className="ms-1.5 inline size-3 text-gold" aria-label={t('common.titleFight')} />}
                        </td>
                        <td className="px-3 py-2.5 align-top text-xs">
                          <span className="text-ink-2">{h.method ? t(`methods.${h.method}` as 'methods.other') : '—'}</span>
                          {h.methodDetail && (
                            <span className="block text-[11px] text-faint" dir="ltr">
                              {h.methodDetail}
                            </span>
                          )}
                          <span className="mt-0.5 block text-[11px] text-faint sm:hidden tabular">
                            {h.round != null ? `R${h.round} ${h.time ?? ''}` : ''}
                          </span>
                        </td>
                        <td className="hidden whitespace-nowrap px-3 py-2.5 align-top text-xs text-ink-2 sm:table-cell tabular">
                          {h.round != null ? `R${formatNumber(h.round, locale)} ${h.time ?? ''}` : '—'}
                        </td>
                        <td className="hidden max-w-[260px] px-4 py-2.5 align-top text-xs text-muted md:table-cell">
                          <bdi className="line-clamp-2">{h.event}</bdi>
                          {h.league && !/^\d+$/.test(h.league) && h.league.toUpperCase() !== 'UFC' && <span className="block text-[11px] text-faint">{h.league}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title={t('common.noData')} body={t('fighter.profilePending')} />
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-10">
          <div className="hidden lg:block">{bio}</div>

          <section aria-labelledby="h-vid">
            <SectionHeader title={<span id="h-vid">{t('fighter.videos')}</span>} />
            {videos.length ? (
              <div className="space-y-5">
                {videos.slice(0, 4).map((v) => (
                  <VideoCard key={v.id} video={v} />
                ))}
              </div>
            ) : (
              <EmptyState title={t('fighter.noVideos')} />
            )}
          </section>

          <section aria-labelledby="h-news">
            <SectionHeader title={<span id="h-news">{t('fighter.news')}</span>} />
            {news.length ? (
              <div className="card divide-y divide-line px-4">
                {news.map((n) => (
                  <div key={n.id} className="py-3">
                    <NewsItem item={{ ...n, sourceName: names[n.sourceId] }} compact />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title={t('fighter.noNews')} />
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
