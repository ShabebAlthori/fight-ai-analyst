import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { eventsBetween } from '@/lib/data/events';
import { env } from '@/lib/env';
import { addDays, dayKey, dayOfInstant, monthGrid, parseDay, range, shiftMonth, todayRiyadh, weekOf, type Day } from '@/lib/calendar';
import { formatDateLong, formatMonthYear, formatTime, intlLocale, riyadhMidnight } from '@/lib/format';
import { PageHeader, EmptyState } from '@/components/ui/section';
import { ChipTabs } from '@/components/ui/chip-tabs';
import { CopyField } from '@/components/ui/copy-field';
import { buttonClass } from '@/components/ui/button';
import { StatusBadge } from '@/components/events/status-badge';
import { cn } from '@/lib/cn';

type SP = { view?: string; date?: string };

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'calendar' });
  return { title: t('title'), description: t('subtitle') };
}

const asDate = (x: Day) => riyadhMidnight(x.y, x.m, x.d);

export default async function CalendarPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations();
  const view = sp.view === 'week' ? 'week' : 'month';
  const today = todayRiyadh();
  const focus = parseDay(sp.date, today);

  const weeks = view === 'month' ? monthGrid(focus) : [weekOf(focus).map((d) => ({ ...d, inMonth: true }))];
  const first = weeks[0][0];
  const last = weeks[weeks.length - 1][6];
  const { from, to } = range(first, addDays(last, 1));
  const events = await eventsBetween(from, to);
  const byDay = new Map<string, typeof events>();
  for (const e of events) {
    const k = dayKey(dayOfInstant(e.startsAt));
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  const prev = view === 'month' ? shiftMonth(focus, -1) : addDays(focus, -7);
  const next = view === 'month' ? shiftMonth(focus, 1) : addDays(focus, 7);
  const href = (v: string, d: Day) => `/calendar?view=${v}&date=${dayKey(d)}`;
  const wdFmt = new Intl.DateTimeFormat(intlLocale(locale), { weekday: 'short', timeZone: 'UTC' });
  const weekdays = weeks[0].map((d) => wdFmt.format(new Date(Date.UTC(d.y, d.m - 1, d.d))));
  const title = view === 'month' ? formatMonthYear(asDate({ ...focus, d: 15 }), locale) : `${formatDateLong(asDate(first), locale)} – ${formatDateLong(asDate(last), locale)}`;
  const visible = events.filter((e) => view === 'week' || dayOfInstant(e.startsAt).m === focus.m);
  const icsHttp = `${env.siteUrl.replace(/\/$/, '')}/api/calendar.ics?locale=${locale}`;
  const icsWebcal = icsHttp.replace(/^https?:/, 'webcal:');

  return (
    <div>
      <PageHeader
        title={t('calendar.title')}
        subtitle={t('calendar.subtitle')}
        actions={
          <a href={`/api/calendar.ics?locale=${locale}`} download className={buttonClass('outline', 'sm')}>
            <Download className="size-4" aria-hidden />
            {t('calendar.exportAll')}
          </a>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={href(view, prev)} className={buttonClass('outline', 'sm', 'w-9 px-0')} aria-label={t('calendar.prev')}>
            <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
          </Link>
          <Link href={href(view, today)} className={buttonClass('outline', 'sm')}>
            {t('calendar.today')}
          </Link>
          <Link href={href(view, next)} className={buttonClass('outline', 'sm', 'w-9 px-0')} aria-label={t('calendar.next')}>
            <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
          </Link>
          <h2 className="display display-caps ms-2 text-lg font-semibold text-ink" aria-live="polite">
            {title}
          </h2>
        </div>
        <ChipTabs
          label={t('calendar.title')}
          active={view}
          items={[
            { key: 'month', label: t('calendar.month'), href: href('month', focus) },
            { key: 'week', label: t('calendar.week'), href: href('week', focus) },
          ]}
        />
      </div>

      {view === 'month' ? (
        <div className="card overflow-hidden" role="grid" aria-label={title}>
          <div className="grid grid-cols-7 border-b border-line" role="row">
            {weekdays.map((w) => (
              <div key={w} role="columnheader" className="px-2 py-2 text-center text-[11px] font-medium text-muted">
                {w}
              </div>
            ))}
          </div>
          {weeks.map((week, i) => (
            <div key={i} className="grid grid-cols-7 border-b border-line last:border-0" role="row">
              {week.map((d) => {
                const k = dayKey(d);
                const evs = byDay.get(k) ?? [];
                const isToday = k === dayKey(today);
                return (
                  <div key={k} role="gridcell" className={cn('min-h-16 border-e border-line p-1.5 last:border-e-0 md:min-h-28', !d.inMonth && 'bg-bg/50')}>
                    <div className={cn('mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs tabular', isToday ? 'bg-accent font-bold text-white' : d.inMonth ? 'text-ink-2' : 'text-faint')}>{d.d}</div>
                    <div className="space-y-1">
                      {evs.map((e) => (
                        <Link
                          key={e.id}
                          href={`/events/${e.slug}`}
                          title={e.name}
                          className={cn(
                            'block rounded border-s-2 bg-surface-2 px-1.5 py-1 text-[11px] leading-tight hover:bg-surface-3',
                            e.status === 'postponed' ? 'border-warn' : e.status === 'completed' ? 'border-line-strong' : 'border-accent',
                          )}
                        >
                          <span className="hidden text-faint tabular md:block">{formatTime(e.startsAt, locale)}</span>
                          <bdi className="line-clamp-2 hidden text-ink md:block">{e.name.replace(/^UFC Fight Night:\s*/i, 'UFN: ')}</bdi>
                          <span className="block size-1.5 rounded-full bg-accent md:hidden" aria-label={e.name} />
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}

      <section aria-label={t('calendar.title')} className={cn(view === 'month' && 'mt-6')}>
        {view === 'week' ? (
          <div className="card divide-y divide-line">
            {weeks[0].map((d) => {
              const evs = byDay.get(dayKey(d)) ?? [];
              const isToday = dayKey(d) === dayKey(today);
              return (
                <div key={dayKey(d)} className="flex gap-4 px-4 py-3">
                  <div className={cn('w-28 shrink-0 text-xs', isToday ? 'font-semibold text-accent-strong' : 'text-muted')}>{formatDateLong(asDate(d), locale)}</div>
                  <div className="min-w-0 flex-1 space-y-2">
                    {evs.length ? (
                      evs.map((e) => (
                        <Link key={e.id} href={`/events/${e.slug}`} className="flex flex-wrap items-center gap-2 text-sm hover:text-accent-strong">
                          <span className="text-xs text-muted tabular">{formatTime(e.startsAt, locale)}</span>
                          <bdi className="font-medium text-ink">{e.name}</bdi>
                          {e.status !== 'scheduled' && <StatusBadge status={e.status} />}
                        </Link>
                      ))
                    ) : (
                      <span className="text-xs text-faint">—</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : visible.length ? (
          <ul className="card divide-y divide-line">
            {visible.map((e) => (
              <li key={e.id}>
                <Link href={`/events/${e.slug}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-surface-2">
                  <span className="w-40 text-xs text-muted tabular">
                    {formatDateLong(e.startsAt, locale)} · {formatTime(e.startsAt, locale)}
                  </span>
                  <bdi className="text-sm font-medium text-ink">{e.name}</bdi>
                  {e.status !== 'scheduled' && <StatusBadge status={e.status} />}
                  {e.venue && (
                    <span className="ms-auto text-xs text-faint">
                      <bdi>{[e.venue.city, e.venue.country].filter(Boolean).join(', ')}</bdi>
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={t('calendar.noEvents')} />
        )}
        <p className="mt-3 text-xs text-faint">{t('common.timesInKsa')}</p>
      </section>

      <section aria-labelledby="h-sub" className="card mt-8 max-w-2xl p-4 md:p-5">
        <h2 id="h-sub" className="display display-caps text-base font-semibold text-ink">
          {t('calendar.subscribe')}
        </h2>
        <p className="mb-3 mt-1 text-xs text-muted">{t('calendar.subscribeHelp')}</p>
        <CopyField value={icsHttp} label={t('common.copyLink')} copiedLabel={t('common.copied')} />
        <a href={icsWebcal} className="mt-3 inline-block text-xs text-ink-2 underline-offset-2 hover:underline">
          {t('calendar.subscribe')} (webcal)
        </a>
      </section>
    </div>
  );
}
