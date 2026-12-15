import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Search } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { listFighters } from '@/lib/data/fighters';
import { rankingsForFighters } from '@/lib/data/rankings';
import { sourceStatus } from '@/lib/data/sources';
import { DIVISIONS } from '@/lib/divisions';
import { divisionName } from '@/lib/labels';
import { PageHeader, EmptyState } from '@/components/ui/section';
import { Pagination } from '@/components/ui/pagination';
import { Freshness } from '@/components/ui/freshness';
import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { FighterCard } from '@/components/fighters/fighter-card';

type SP = { q?: string; division?: string; ranked?: string; upcoming?: string; sort?: string; page?: string };

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'fighters' });
  return { title: t('title'), description: t('subtitle') };
}

export default async function FightersPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations();
  const f = {
    q: sp.q?.slice(0, 60) || undefined,
    division: DIVISIONS.some((d) => d.id === sp.division) ? sp.division : undefined,
    ranked: sp.ranked === '1',
    upcoming: sp.upcoming === '1',
    sort: sp.sort === 'name' ? ('name' as const) : ('recent' as const),
    page: Math.max(1, Number(sp.page) || 1),
    pageSize: 36,
  };
  const [res, espn] = await Promise.all([listFighters(f), sourceStatus('espn')]);
  const ranks = await rankingsForFighters(res.rows.map((r) => r.id));
  const rankBadge = (id: number) => {
    const r = ranks.filter((x) => x.fighterId === id && !x.divisionKey.endsWith('p4p'));
    const best = r.sort((a, b) => a.rank - b.rank)[0];
    if (!best) return null;
    if (best.isChampion) return <Badge tone="gold">{best.isInterimChampion ? t('common.interimChampion') : t('common.champion')}</Badge>;
    return <Badge tone="outline">#{best.rank}</Badge>;
  };
  const hasFilters = Boolean(f.q || f.division || f.ranked || f.upcoming);

  return (
    <div>
      <PageHeader title={t('fighters.title')} subtitle={t('fighters.subtitle')} />
      <form className="card mb-5 grid gap-3 p-4 md:grid-cols-[1fr_auto_auto_auto_auto]" role="search">
        <label className="relative">
          <span className="sr-only">{t('common.search')}</span>
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <input name="q" defaultValue={f.q} placeholder={t('fighters.searchPlaceholder')} className="field ps-9" autoComplete="off" />
        </label>
        <label>
          <span className="sr-only">{t('results.division')}</span>
          <select name="division" defaultValue={f.division ?? ''} className="field">
            <option value="">{t('fighters.allDivisions')}</option>
            {DIVISIONS.map((d) => (
              <option key={d.id} value={d.id}>
                {divisionName(d.id, locale)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">{t('common.sort')}</span>
          <select name="sort" defaultValue={f.sort} className="field">
            <option value="recent">{t('fighters.sortRecent')}</option>
            <option value="name">{t('fighters.sortName')}</option>
          </select>
        </label>
        <div className="flex items-center gap-4 text-sm text-ink-2">
          <label className="flex items-center gap-2">
            <input type="checkbox" name="ranked" value="1" defaultChecked={f.ranked} className="size-4 accent-[var(--color-accent)]" />
            {t('fighters.rankedOnly')}
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="upcoming" value="1" defaultChecked={f.upcoming} className="size-4 accent-[var(--color-accent)]" />
            {t('fighters.withUpcoming')}
          </label>
        </div>
        <div className="flex gap-2">
          <button type="submit" className={buttonClass('primary')}>
            {t('common.apply')}
          </button>
          {hasFilters && (
            <Link href="/fighters" className={buttonClass('ghost')}>
              {t('common.clearFilters')}
            </Link>
          )}
        </div>
      </form>

      <p className="mb-3 text-xs font-medium text-ink-2" aria-live="polite">
        {t('fighters.count', { count: res.total })}
      </p>

      {res.rows.length ? (
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {res.rows.map((r) => (
            <FighterCard key={r.id} f={r} badge={rankBadge(r.id)} />
          ))}
        </div>
      ) : (
        <EmptyState title={t('fighters.noFighters')} />
      )}

      <Pagination
        page={res.page}
        total={res.total}
        pageSize={res.pageSize}
        basePath="/fighters"
        params={{ q: f.q, division: f.division, ranked: f.ranked ? '1' : undefined, upcoming: f.upcoming ? '1' : undefined, sort: f.sort === 'name' ? 'name' : undefined }}
      />
      <Freshness className="mt-8" source="ESPN" updatedAt={espn?.lastSuccessAt} error={espn?.lastError} />
    </div>
  );
}
