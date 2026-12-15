import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Trophy } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { METHOD_FILTERS, searchResults, type ResultFilters } from '@/lib/data/results';
import { eventCoverage } from '@/lib/data/events';
import { sourceStatus } from '@/lib/data/sources';
import { DIVISIONS } from '@/lib/divisions';
import { divisionName } from '@/lib/labels';
import { formatMonthYear, formatShortDate, formatNumber } from '@/lib/format';
import { PageHeader, EmptyState } from '@/components/ui/section';
import { Pagination } from '@/components/ui/pagination';
import { Freshness } from '@/components/ui/freshness';
import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { FighterAvatar } from '@/components/ui/avatar';
import { ResultLine } from '@/components/events/result-line';

type SP = { fighter?: string; division?: string; event?: string; method?: string; from?: string; to?: string; sort?: string; page?: string };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SORTS = ['date_desc', 'date_asc', 'round_asc', 'round_desc'] as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'results' });
  return { title: t('title'), description: t('subtitle') };
}

export default async function ResultsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations();
  const f: ResultFilters = {
    fighter: sp.fighter?.slice(0, 60) || undefined,
    event: sp.event?.slice(0, 60) || undefined,
    division: DIVISIONS.some((d) => d.id === sp.division) ? sp.division : undefined,
    method: (METHOD_FILTERS as readonly string[]).includes(sp.method ?? '') ? sp.method : undefined,
    from: sp.from && DATE_RE.test(sp.from) ? sp.from : undefined,
    to: sp.to && DATE_RE.test(sp.to) ? sp.to : undefined,
    sort: (SORTS as readonly string[]).includes(sp.sort ?? '') ? (sp.sort as ResultFilters['sort']) : 'date_desc',
    page: Math.max(1, Number(sp.page) || 1),
    pageSize: 25,
  };
  const [res, cov, espn] = await Promise.all([searchResults(f), eventCoverage(), sourceStatus('espn')]);
  const hasFilters = Boolean(f.fighter || f.event || f.division || f.method || f.from || f.to);
  const sortLabels: Record<string, string> = {
    date_desc: `${t('results.sortDate')} — ${t('common.newest')}`,
    date_asc: `${t('results.sortDate')} — ${t('common.oldest')}`,
    round_asc: `${t('results.sortRound')} ↑`,
    round_desc: `${t('results.sortRound')} ↓`,
  };

  return (
    <div>
      <PageHeader title={t('results.title')} subtitle={t('results.subtitle')} />

      <form className="card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4" role="search" aria-label={t('common.filters')}>
        <label className="grid gap-1 text-xs text-muted">
          {t('results.fighter')}
          <input name="fighter" defaultValue={f.fighter} className="field" autoComplete="off" />
        </label>
        <label className="grid gap-1 text-xs text-muted">
          {t('results.event')}
          <input name="event" defaultValue={f.event} className="field" autoComplete="off" placeholder="UFC 3…" />
        </label>
        <label className="grid gap-1 text-xs text-muted">
          {t('results.division')}
          <select name="division" defaultValue={f.division ?? ''} className="field">
            <option value="">{t('results.anyDivision')}</option>
            {DIVISIONS.map((d) => (
              <option key={d.id} value={d.id}>
                {divisionName(d.id, locale)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted">
          {t('results.method')}
          <select name="method" defaultValue={f.method ?? ''} className="field">
            <option value="">{t('results.anyMethod')}</option>
            {METHOD_FILTERS.map((m) => (
              <option key={m} value={m}>
                {t(`methods.${m}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted">
          {t('results.dateFrom')}
          <input type="date" name="from" defaultValue={f.from} className="field" />
        </label>
        <label className="grid gap-1 text-xs text-muted">
          {t('results.dateTo')}
          <input type="date" name="to" defaultValue={f.to} className="field" />
        </label>
        <label className="grid gap-1 text-xs text-muted">
          {t('common.sort')}
          <select name="sort" defaultValue={f.sort} className="field">
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {sortLabels[s]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <button type="submit" className={buttonClass('primary', 'md', 'flex-1')}>
            {t('common.apply')}
          </button>
          {hasFilters && (
            <Link href="/results" className={buttonClass('ghost')}>
              {t('common.clearFilters')}
            </Link>
          )}
        </div>
      </form>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="font-medium text-ink-2" aria-live="polite">
          {t('results.count', { count: res.total })}
        </span>
        {cov?.min && cov?.max && (
          <span>{t('results.coverage', { from: formatMonthYear(new Date(cov.min), locale), to: formatMonthYear(new Date(cov.max), locale) })}</span>
        )}
      </div>

      {res.rows.length === 0 ? (
        <EmptyState title={t('results.noResults')} />
      ) : (
        <>
          {/* Mobile list */}
          <div className="card divide-y divide-line px-4 md:hidden">
            {res.rows.map((r) => (
              <ResultLine key={r.fightId} r={r} />
            ))}
          </div>
          {/* Desktop table */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-start text-xs text-muted">
                  <th scope="col" className="px-4 py-2.5 text-start font-medium">{t('common.date')}</th>
                  <th scope="col" className="px-3 py-2.5 text-start font-medium">{t('common.winner')}</th>
                  <th scope="col" className="px-3 py-2.5 text-start font-medium">{t('common.loser')}</th>
                  <th scope="col" className="px-3 py-2.5 text-start font-medium">{t('common.method')}</th>
                  <th scope="col" className="px-3 py-2.5 text-start font-medium">{t('common.round')}</th>
                  <th scope="col" className="px-3 py-2.5 text-start font-medium">{t('results.division')}</th>
                  <th scope="col" className="px-4 py-2.5 text-start font-medium">{t('common.event')}</th>
                </tr>
              </thead>
              <tbody>
                {res.rows.map((r) => {
                  const aWon = r.outcome === 'win' && r.winnerId === r.a?.id;
                  const w = r.outcome === 'win' ? (aWon ? r.a : r.b) : r.a;
                  const l = r.outcome === 'win' ? (aWon ? r.b : r.a) : r.b;
                  const cell = (x: typeof w, win: boolean) =>
                    x?.slug ? (
                      <Link href={`/fighters/${x.slug}`} className="flex items-center gap-2 hover:text-accent-strong">
                        <FighterAvatar name={x.fullName ?? ''} src={x.headshotUrl} size={26} ring={win ? 'gold' : null} />
                        <span className={win ? 'font-semibold text-ink' : 'text-ink-2'} dir="ltr">
                          {x.fullName}
                        </span>
                      </Link>
                    ) : (
                      '—'
                    );
                  return (
                    <tr key={r.fightId} className="border-b border-line/70 last:border-0 hover:bg-surface-2/60">
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted tabular">{formatShortDate(r.date, locale)}</td>
                      <td className="px-3 py-2.5">
                        {cell(w, r.outcome === 'win')}
                        {r.outcome !== 'win' && <span className="mt-0.5 block text-[11px] text-faint">{t(`methods.${r.method}` as 'methods.other')}</span>}
                      </td>
                      <td className="px-3 py-2.5">{cell(l, false)}</td>
                      <td className="px-3 py-2.5 text-xs">
                        <span className="font-medium text-ink-2">{t(`methods.${r.method}` as 'methods.other')}</span>
                        {r.methodDetail && (
                          <span className="block text-[11px] text-faint" dir="ltr">
                            {r.methodDetail}
                          </span>
                        )}
                        {!r.isOfficial && <Badge tone="warn" className="mt-1">{t('status.unofficial')}</Badge>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs text-ink-2 tabular">
                        {r.round != null ? `R${formatNumber(r.round, locale)}` : '—'} {r.time ?? ''}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-muted">
                        <span className="inline-flex items-center gap-1">
                          {divisionName(r.division, locale, r.weightClassLabel)}
                          {r.isTitleFight && <Trophy className="size-3 text-gold" aria-label={t('common.titleFight')} />}
                        </span>
                      </td>
                      <td className="max-w-[220px] px-4 py-2.5 text-xs">
                        <Link href={`/events/${r.eventSlug}#fight-${r.fightId}`} className="line-clamp-2 text-ink-2 hover:text-ink" dir="ltr">
                          {r.eventName}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Pagination
        page={res.page}
        total={res.total}
        pageSize={res.pageSize}
        basePath="/results"
        params={{ fighter: f.fighter, event: f.event, division: f.division, method: f.method, from: f.from, to: f.to, sort: f.sort === 'date_desc' ? undefined : f.sort }}
      />
      <Freshness className="mt-8" source="ESPN" updatedAt={espn?.lastSuccessAt} error={espn?.lastError} />
    </div>
  );
}
