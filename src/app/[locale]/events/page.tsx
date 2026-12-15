import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CalendarDays, Download, Search } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { listPastEvents, listUpcomingEvents } from '@/lib/data/events';
import { sourceStatus } from '@/lib/data/sources';
import { getUserState } from '@/lib/user/data';
import { env } from '@/lib/env';
import { googleCalendarUrl, toCalendarEvent } from '@/lib/ics';
import { formatMonthYear, riyadhParts } from '@/lib/format';
import { PageHeader, EmptyState } from '@/components/ui/section';
import { ChipTabs } from '@/components/ui/chip-tabs';
import { Pagination } from '@/components/ui/pagination';
import { Freshness } from '@/components/ui/freshness';
import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { EventCard } from '@/components/events/event-card';
import { ToggleButton } from '@/components/personal/toggle-button';

type SP = { tab?: string; q?: string; from?: string; to?: string; page?: string };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'events' });
  return { title: t('title'), description: t('subtitle') };
}

export default async function EventsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations();
  const tab = sp.tab === 'past' ? 'past' : 'upcoming';
  const filters = {
    q: sp.q?.slice(0, 80),
    from: sp.from && DATE_RE.test(sp.from) ? sp.from : undefined,
    to: sp.to && DATE_RE.test(sp.to) ? sp.to : undefined,
    page: Math.max(1, Number(sp.page) || 1),
  };
  const [user, espn] = await Promise.all([getUserState(), sourceStatus('espn')]);
  const upcoming = tab === 'upcoming' ? await listUpcomingEvents({ ...filters, pageSize: 100 }) : [];
  const past = tab === 'past' ? await listPastEvents({ ...filters, pageSize: 18 }) : null;
  const list = tab === 'upcoming' ? upcoming : (past?.events ?? []);

  // Group by Riyadh calendar month.
  const groups: { key: string; label: string; items: typeof list }[] = [];
  for (const e of list) {
    const p = riyadhParts(e.startsAt);
    const key = `${p.year}-${p.month}`;
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, label: formatMonthYear(e.startsAt, locale), items: [] }));
    g.items.push(e);
  }
  const hasFilters = Boolean(filters.q || filters.from || filters.to);
  const qs = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    if (filters.q) p.set('q', filters.q);
    if (filters.from) p.set('from', filters.from);
    if (filters.to) p.set('to', filters.to);
    Object.entries(extra).forEach(([k, v]) => v && p.set(k, v));
    const s = p.toString();
    return s ? `?${s}` : '';
  };

  return (
    <div>
      <PageHeader
        title={t('events.title')}
        subtitle={t('events.subtitle')}
        actions={
          <>
            <Link href="/calendar" className={buttonClass('outline', 'sm')}>
              <CalendarDays className="size-4" aria-hidden />
              {t('nav.calendar')}
            </Link>
            <a href={`/api/calendar.ics?locale=${locale}`} className={buttonClass('outline', 'sm')} download>
              <Download className="size-4" aria-hidden />
              {t('calendar.exportAll')}
            </a>
          </>
        }
      />

      <ChipTabs
        label={t('events.title')}
        active={tab}
        items={[
          { key: 'upcoming', label: t('events.upcoming'), href: `/events${qs({})}` },
          { key: 'past', label: t('events.past'), href: `/events${qs({ tab: 'past' })}` },
        ]}
      />

      <form className="mb-5 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]" role="search">
        {tab === 'past' && <input type="hidden" name="tab" value="past" />}
        <label className="relative">
          <span className="sr-only">{t('common.search')}</span>
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <input name="q" defaultValue={filters.q} placeholder={t('events.searchPlaceholder')} className="field ps-9" />
        </label>
        <label className="flex items-center gap-2 text-xs text-muted">
          {t('events.from')}
          <input type="date" name="from" defaultValue={filters.from} className="field w-auto" />
        </label>
        <label className="flex items-center gap-2 text-xs text-muted">
          {t('events.to')}
          <input type="date" name="to" defaultValue={filters.to} className="field w-auto" />
        </label>
        <div className="flex gap-2">
          <button type="submit" className={buttonClass('secondary')}>
            {t('common.apply')}
          </button>
          {hasFilters && (
            <Link href={tab === 'past' ? '/events?tab=past' : '/events'} className={buttonClass('ghost')}>
              {t('common.clearFilters')}
            </Link>
          )}
        </div>
      </form>

      <div className="mb-5 flex flex-col gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-xs text-muted">
        <p>{t('events.listingNote')}</p>
        <div className="flex flex-wrap items-center gap-1.5" aria-label={t('events.statusLegend')}>
          <Badge tone="outline">{t('status.scheduled')}</Badge>
          <Badge tone="live">{t('status.live')}</Badge>
          <Badge tone="warn">{t('status.postponed')}</Badge>
          <Badge tone="loss">{t('status.cancelled')}</Badge>
          <span className="ms-auto">{t('common.timesInKsa')}</span>
        </div>
      </div>

      {groups.length === 0 ? (
        <EmptyState title={hasFilters ? t('events.noEvents') : tab === 'upcoming' ? t('home.noUpcoming') : t('events.noEvents')} />
      ) : (
        <div className="space-y-8">
          {groups.map((g) => (
            <section key={g.key} aria-label={g.label}>
              <h2 className="display display-caps mb-3 text-sm font-semibold text-muted">{g.label}</h2>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {g.items.map((e) => (
                  <div key={e.id} className="relative">
                    <EventCard event={e} className="h-full pe-24" />
                    {tab === 'upcoming' && e.status !== 'cancelled' && (
                      <div className="absolute end-2 top-2 flex items-center gap-0.5">
                        <a
                          href={googleCalendarUrl(toCalendarEvent(e, env.siteUrl, locale))}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex size-8 items-center justify-center rounded-md text-faint hover:bg-surface-3 hover:text-ink"
                          aria-label={`${t('events.addToCalendar')}: ${e.name}`}
                          title={t('events.addToCalendar')}
                        >
                          <CalendarDays className="size-4" aria-hidden />
                        </a>
                        <ToggleButton
                          kind="event"
                          id={e.id}
                          initial={user.savedEvents.has(e.id)}
                          labelOn={t('events.eventSaved')}
                          labelOff={t('events.saveEvent')}
                          variant="icon"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {past && <Pagination page={past.page} total={past.total} pageSize={past.pageSize} basePath="/events" params={{ tab: 'past', q: filters.q, from: filters.from, to: filters.to }} />}

      <Freshness className="mt-8" source="ESPN" updatedAt={espn?.lastSuccessAt} error={espn?.lastError} />
    </div>
  );
}
