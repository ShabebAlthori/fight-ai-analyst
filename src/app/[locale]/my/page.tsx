import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Star } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { eventsByIds } from '@/lib/data/events';
import { fightersByIds } from '@/lib/data/fighters';
import { getUserState, recentlyViewedIds, savedEventsAndFights } from '@/lib/user/data';
import { features } from '@/lib/env';
import { DIVISIONS } from '@/lib/divisions';
import { divisionName } from '@/lib/labels';
import { formatDate } from '@/lib/format';
import { PageHeader, SectionHeader, EmptyState } from '@/components/ui/section';
import { buttonClass } from '@/components/ui/button';
import { EventCard } from '@/components/events/event-card';
import { FightRow } from '@/components/events/fight-row';
import { FighterCard } from '@/components/fighters/fighter-card';
import { ToggleButton } from '@/components/personal/toggle-button';
import { DivisionPicker } from '@/components/personal/division-picker';
import { ClearRecent } from '@/components/personal/clear-recent';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'my' });
  return { title: t('title'), robots: { index: false } };
}

export default async function MyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const user = await getUserState();
  const [favorites, saved, recentIds] = await Promise.all([
    fightersByIds([...user.favoriteFighters]),
    user.userId ? savedEventsAndFights(user.userId) : Promise.resolve({ events: [], savedFights: [], watchlist: [] }),
    user.userId ? recentlyViewedIds(user.userId, 12) : Promise.resolve([]),
  ]);
  const [events, recent] = await Promise.all([eventsByIds(saved.events.map((e) => e.id)), fightersByIds(recentIds)]);
  const now = Date.now();
  const upcomingEvents = events.filter((e) => e.startsAt.getTime() > now - 12 * 3600e3).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const pastEvents = events.filter((e) => e.startsAt.getTime() <= now - 12 * 3600e3);
  const toCard = (f: (typeof favorites)[number]) => ({ ...f, wins: f.record?.wins, losses: f.record?.losses, draws: f.record?.draws });

  return (
    <div>
      <PageHeader title={t('my.title')} subtitle={t('my.subtitle')} />
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3 text-xs text-muted">
        <p>{user.kind === 'account' && user.email ? t('my.accountNote', { email: user.email }) : t('my.guestNote')}</p>
        {user.kind !== 'account' && features.auth() && (
          <Link href="/settings" className={buttonClass('outline', 'sm')}>
            {t('my.signInToSync')}
          </Link>
        )}
      </div>

      <div className="grid gap-10 lg:grid-cols-3 lg:gap-8">
        <div className="min-w-0 space-y-10 lg:col-span-2">
          <section aria-labelledby="h-fav">
            <SectionHeader title={<span id="h-fav">{t('my.favorites')}</span>} />
            {favorites.length ? (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {favorites.map((f) => (
                  <div key={f.id} className="relative">
                    <FighterCard f={toCard(f)} className="pe-12" />
                    <ToggleButton kind="fighter" id={f.id} initial labelOn={t('common.following')} labelOff={t('common.follow')} variant="icon" className="absolute end-2 top-1/2 -translate-y-1/2" />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Star className="size-6" />}
                title={t('home.noFavorites')}
                action={
                  <Link href="/fighters" className={buttonClass('outline', 'sm')}>
                    {t('nav.fighters')}
                  </Link>
                }
              />
            )}
          </section>

          <section aria-labelledby="h-events">
            <SectionHeader title={<span id="h-events">{t('my.savedEvents')}</span>} />
            {events.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {[...upcomingEvents, ...pastEvents].map((e) => (
                  <div key={e.id} className="relative">
                    <EventCard event={e} className="h-full pe-12" />
                    <ToggleButton kind="event" id={e.id} initial labelOn={t('events.eventSaved')} labelOff={t('events.saveEvent')} variant="icon" className="absolute end-2 top-2" />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title={t('my.empty')} />
            )}
          </section>

          <section aria-labelledby="h-watch">
            <SectionHeader title={<span id="h-watch">{t('my.watchlist')}</span>} />
            {saved.watchlist.length ? (
              <div className="space-y-3">
                {saved.watchlist.map((f) => (
                  <div key={f.id}>
                    <p className="mb-1 text-xs text-muted">
                      <Link href={`/events/${f.event.slug}#fight-${f.id}`} className="hover:text-ink">
                        <bdi>{f.event.name}</bdi>
                      </Link>{' '}
                      · <span className="tabular">{formatDate(f.event.startsAt, locale)}</span>
                    </p>
                    <FightRow fight={f} inWatchlist />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title={t('my.empty')} />
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-10">
          <section aria-labelledby="h-div" className="card p-4">
            <h2 id="h-div" className="display display-caps text-base font-semibold text-ink">
              {t('my.divisions')}
            </h2>
            <p className="mb-3 mt-1 text-xs text-muted">{t('my.divisionsHelp')}</p>
            <DivisionPicker options={DIVISIONS.map((d) => ({ id: d.id, label: divisionName(d.id, locale) }))} initial={user.favoriteDivisions} savedLabel={t('notifications.saved')} />
          </section>

          <section aria-labelledby="h-recent">
            <div className="mb-3 flex items-end justify-between">
              <h2 id="h-recent" className="display display-caps text-lg font-semibold text-ink">
                {t('my.recent')}
              </h2>
              {recent.length > 0 && <ClearRecent label={t('search.clearRecent')} />}
            </div>
            {recent.length ? (
              <div className="space-y-2">
                {recent.map((f) => (
                  <FighterCard key={f.id} f={toCard(f)} />
                ))}
              </div>
            ) : (
              <EmptyState title={t('home.noRecent')} />
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
