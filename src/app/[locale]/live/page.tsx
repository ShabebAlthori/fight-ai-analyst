import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Info, Radio } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { getLiveEvent, getNextEvent, latestCompletedEvents } from '@/lib/data/events';
import { sourceStatus } from '@/lib/data/sources';
import { getUserState } from '@/lib/user/data';
import { formatDateLong, formatDateTime, formatTime } from '@/lib/format';
import { PageHeader, SectionHeader, EmptyState } from '@/components/ui/section';
import { Freshness } from '@/components/ui/freshness';
import { buttonClass } from '@/components/ui/button';
import { FightRow } from '@/components/events/fight-row';
import { FightCard } from '@/components/events/fight-card';
import { Countdown } from '@/components/events/countdown';
import { AutoRefresh } from '@/components/events/auto-refresh';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'live' });
  return { title: t('title') };
}

export default async function LivePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const [live, user, espn] = await Promise.all([getLiveEvent(), getUserState(), sourceStatus('espn')]);

  const limitation = (
    <div className="flex gap-3 rounded-lg border border-line bg-surface px-4 py-3 text-xs text-muted">
      <Info className="mt-0.5 size-4 shrink-0 text-faint" aria-hidden />
      <p>{t('live.limitation')}</p>
    </div>
  );

  if (!live) {
    const [next, [last]] = await Promise.all([getNextEvent(), latestCompletedEvents(1)]);
    return (
      <div>
        <PageHeader title={t('live.title')} subtitle={t('live.subtitle')} />
        <EmptyState icon={<Radio className="size-6" />} title={t('live.noLive')} className="mb-8" />
        {next && (
          <section className="card mb-8 p-5" aria-labelledby="h-next">
            <p className="mb-1 text-xs font-semibold text-accent-strong">{t('live.nextUp')}</p>
            <h2 id="h-next" className="display display-caps text-xl font-bold text-ink">
              <Link href={`/events/${next.slug}`} className="hover:text-accent-strong">
                <bdi>{next.name}</bdi>
              </Link>
            </h2>
            <p className="mt-1 text-sm text-muted tabular">
              {formatDateLong(next.startsAt, locale)} · {formatTime(next.startsAt, locale)} ({t('common.ksaTime')})
            </p>
            <div className="mt-4">
              <Countdown target={next.startsAt.toISOString()} serverNow={Date.now()} name={next.name} size="sm" />
            </div>
          </section>
        )}
        {last && (
          <section aria-labelledby="h-last" className="mb-8">
            <SectionHeader title={<span id="h-last">{t('live.lastEvent')}</span>} />
            <p className="mb-3 text-sm">
              <Link href={`/events/${last.slug}`} className="font-semibold text-ink hover:text-accent-strong" dir="ltr">
                {last.name}
              </Link>
              <span className="text-muted tabular"> · {formatDateLong(last.startsAt, locale)}</span>
            </p>
            <FightCard fights={last.fights} />
          </section>
        )}
        {limitation}
        <Freshness className="mt-4" source="ESPN" updatedAt={espn?.lastSuccessAt} error={espn?.lastError} staleAfterHours={2} />
      </div>
    );
  }

  const inProgress = live.fights.filter((f) => f.status === 'live');
  const done = live.fights.filter((f) => f.status === 'completed');
  const pending = live.fights.filter((f) => f.status === 'scheduled');
  const off = live.fights.filter((f) => f.status === 'cancelled' || f.status === 'postponed');

  return (
    <div>
      <PageHeader
        eyebrow={
          <span className="inline-flex items-center gap-2">
            <span className="relative flex size-2" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60 motion-reduce:hidden" />
              <span className="relative inline-flex size-2 rounded-full bg-accent" />
            </span>
            {t('status.live')}
          </span>
        }
        title={
          <Link href={`/events/${live.slug}`} className="hover:text-accent-strong" dir="ltr">
            {live.name}
          </Link>
        }
        subtitle={t('live.subtitle')}
        actions={<AutoRefresh label={t('live.autoRefresh')} />}
      />

      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        {live.sourceUpdatedAt && <span>{t('live.lastSourceUpdate', { time: formatDateTime(live.sourceUpdatedAt, locale) })}</span>}
        <Freshness source="ESPN" updatedAt={live.lastSyncedAt} error={espn?.lastError} staleAfterHours={0.25} />
      </div>

      <div className="space-y-8">
        {inProgress.length > 0 && (
          <section aria-labelledby="h-now">
            <SectionHeader title={<span id="h-now">{t('live.inProgress')}</span>} />
            <div className="space-y-2">
              {inProgress.map((f) => (
                <FightRow key={f.id} fight={f} inWatchlist={user.watchlist.has(f.id)} />
              ))}
            </div>
          </section>
        )}
        {pending.length > 0 && (
          <section aria-labelledby="h-up">
            <SectionHeader title={<span id="h-up">{t('live.upcoming')}</span>} note={t('events.fights', { count: pending.length })} />
            <div className="space-y-2">
              {[...pending].reverse().map((f) => (
                <FightRow key={f.id} fight={f} inWatchlist={user.watchlist.has(f.id)} />
              ))}
            </div>
          </section>
        )}
        {done.length > 0 && (
          <section aria-labelledby="h-done">
            <SectionHeader title={<span id="h-done">{t('live.completed')}</span>} note={t('events.fights', { count: done.length })} />
            <div className="space-y-2">
              {done.map((f) => (
                <FightRow key={f.id} fight={f} showStats />
              ))}
            </div>
          </section>
        )}
        {off.length > 0 && (
          <div className="space-y-2">
            {off.map((f) => (
              <FightRow key={f.id} fight={f} showActions={false} />
            ))}
          </div>
        )}
        {limitation}
        <Link href={`/events/${live.slug}`} className={buttonClass('outline')}>
          {t('home.fullCard')}
        </Link>
      </div>
    </div>
  );
}
