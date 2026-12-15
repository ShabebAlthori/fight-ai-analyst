import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowDown, ArrowUp, Crown, Minus, Sparkles } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { getRankings, type RankingRow } from '@/lib/data/rankings';
import { sourceStatus } from '@/lib/data/sources';
import { getUserState } from '@/lib/user/data';
import { getDivision } from '@/lib/divisions';
import { divisionName } from '@/lib/labels';
import { formatDateLong } from '@/lib/format';
import { PageHeader, EmptyState } from '@/components/ui/section';
import { ChipTabs } from '@/components/ui/chip-tabs';
import { Freshness } from '@/components/ui/freshness';
import { Badge } from '@/components/ui/badge';
import { FighterAvatar, Flag } from '@/components/ui/avatar';
import { cn } from '@/lib/cn';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'rankings' });
  return { title: t('title'), description: t('subtitle') };
}

type T = Awaited<ReturnType<typeof getTranslations>>;

function Movement({ r, t }: { r: RankingRow; t: T }) {
  if (r.movement === 'up')
    return (
      <span className="inline-flex items-center gap-0.5 text-xs text-win" title={r.movementBy ? t('rankings.up', { n: r.movementBy }) : t('rankings.legendUp')}>
        <ArrowUp className="size-3" aria-hidden />
        {r.movementBy ? <span className="tabular">{r.movementBy}</span> : null}
        <span className="sr-only">{r.movementBy ? t('rankings.up', { n: r.movementBy }) : t('rankings.legendUp')}</span>
      </span>
    );
  if (r.movement === 'down')
    return (
      <span className="inline-flex items-center gap-0.5 text-xs text-loss" title={r.movementBy ? t('rankings.down', { n: r.movementBy }) : t('rankings.legendDown')}>
        <ArrowDown className="size-3" aria-hidden />
        {r.movementBy ? <span className="tabular">{r.movementBy}</span> : null}
        <span className="sr-only">{r.movementBy ? t('rankings.down', { n: r.movementBy }) : t('rankings.legendDown')}</span>
      </span>
    );
  if (r.movement === 'new')
    return (
      <span className="inline-flex items-center gap-0.5 text-xs text-info" title={t('rankings.new')}>
        <Sparkles className="size-3" aria-hidden />
        <span className="sr-only">{t('rankings.new')}</span>
      </span>
    );
  if (r.movement !== 'steady') return null;
  return (
    <span className="inline-flex text-faint" title={t('rankings.steady')}>
      <Minus className="size-3" aria-hidden />
      <span className="sr-only">{t('rankings.steady')}</span>
    </span>
  );
}

function Name({ r }: { r: RankingRow }) {
  const inner = <bdi className="truncate font-medium text-ink">{r.fighterName}</bdi>;
  return r.slug ? (
    <Link href={`/fighters/${r.slug}`} className="min-w-0 truncate hover:text-accent-strong">
      {inner}
    </Link>
  ) : (
    <span className="min-w-0 truncate">{inner}</span>
  );
}

function DivisionCard({ divisionKey, entries, locale, t, favorite, detailed }: { divisionKey: string; entries: RankingRow[]; locale: string; t: T; favorite: boolean; detailed?: boolean }) {
  const champs = entries.filter((e) => e.isChampion);
  const ranked = entries.filter((e) => !e.isChampion);
  const isP4P = divisionKey.endsWith('p4p');
  return (
    <section aria-labelledby={`rk-${divisionKey}`} className={cn('card overflow-hidden', favorite && 'border-accent/40')}>
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 id={`rk-${divisionKey}`} className="display display-caps text-base font-semibold text-ink">
          <Link href={`/rankings?d=${divisionKey}`} className="hover:text-accent-strong">
            {divisionName(divisionKey, locale)}
          </Link>
        </h2>
        {!isP4P && getDivision(divisionKey)?.limitLbs && (
          <span className="text-[11px] text-faint tabular" dir="ltr">
            {getDivision(divisionKey)!.limitLbs} lb
          </span>
        )}
      </header>
      {champs.map((c) => (
        <div key={c.fighterName} className="flex items-center gap-3 border-b border-line bg-gold-soft/40 px-4 py-3">
          <FighterAvatar name={c.fighterName} src={c.headshotUrl} size={detailed ? 56 : 44} ring="gold" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-gold">
              <Crown className="size-3" aria-hidden />
              {c.isInterimChampion ? t('common.interimChampion') : t('common.champion')}
            </div>
            <div className="flex min-w-0 items-center gap-2 text-[15px]">
              <Name r={c} />
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <Flag src={c.flagUrl} label={c.countryName} />
              {c.record && (
                <span className="tabular" dir="ltr">
                  {c.record}
                </span>
              )}
            </div>
          </div>
        </div>
      ))}
      {!isP4P && champs.length === 0 && <div className="border-b border-line px-4 py-2.5 text-xs text-muted">{t('common.champion')}: {t('rankings.vacant')}</div>}
      <ol className="divide-y divide-line/70">
        {(detailed ? ranked : ranked.slice(0, 15)).map((r) => (
          <li key={`${r.rank}-${r.fighterName}`} className="flex items-center gap-3 px-4 py-2">
            <span className="w-6 shrink-0 text-end text-sm font-semibold text-muted tabular">{r.rank}</span>
            {detailed && <FighterAvatar name={r.fighterName} src={r.headshotUrl} size={32} />}
            <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
              <Flag src={r.flagUrl} label={r.countryName} />
              <Name r={r} />
              {detailed && r.record && (
                <span className="hidden text-xs text-faint sm:inline tabular" dir="ltr">
                  {r.record}
                </span>
              )}
            </div>
            {detailed && r.previousRank != null && r.previousRank !== r.rank && (
              <span className="hidden text-[11px] text-faint sm:inline">{t('rankings.previous', { rank: r.previousRank })}</span>
            )}
            <span className="w-8 shrink-0 text-end">
              <Movement r={r} t={t} />
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default async function RankingsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ d?: string; g?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations();
  const [{ snapshot, divisions }, wiki, user] = await Promise.all([getRankings(), sourceStatus('wikipedia'), getUserState()]);
  const fav = new Set(user.favoriteDivisions);
  const selected = divisions.find((d) => d.key === sp.d);
  const gender = sp.g === 'women' ? 'women' : sp.g === 'men' ? 'men' : 'all';
  const isWomen = (k: string) => k === 'womens-p4p' || getDivision(k)?.gender === 'female';
  const list = divisions
    .filter((d) => gender === 'all' || (gender === 'women' ? isWomen(d.key) : !isWomen(d.key)))
    .sort((a, b) => Number(fav.has(b.key)) - Number(fav.has(a.key)));

  return (
    <div>
      <PageHeader
        title={t('rankings.title')}
        subtitle={t('rankings.subtitle')}
        actions={snapshot?.releasedOn ? <Badge tone="neutral">{t('rankings.released', { date: formatDateLong(new Date(`${snapshot.releasedOn}T12:00:00Z`), locale) })}</Badge> : undefined}
      />
      {!snapshot ? (
        <EmptyState title={t('rankings.noRankings')} />
      ) : (
        <>
          <ChipTabs
            label={t('rankings.division')}
            active={selected ? selected.key : gender}
            items={[
              { key: 'all', label: t('common.all'), href: '/rankings' },
              { key: 'men', label: t('rankings.men'), href: '/rankings?g=men' },
              { key: 'women', label: t('rankings.women'), href: '/rankings?g=women' },
              ...divisions.map((d) => ({ key: d.key, label: divisionName(d.key, locale), href: `/rankings?d=${d.key}` })),
            ]}
          />
          {selected ? (
            <div className="max-w-3xl">
              <DivisionCard divisionKey={selected.key} entries={selected.entries} locale={locale} t={t} favorite={fav.has(selected.key)} detailed />
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {list.map((d) => (
                <DivisionCard key={d.key} divisionKey={d.key} entries={d.entries} locale={locale} t={t} favorite={fav.has(d.key)} />
              ))}
            </div>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1">
              <ArrowUp className="size-3 text-win" aria-hidden /> {t('rankings.legendUp')}
            </span>
            <span className="inline-flex items-center gap-1">
              <ArrowDown className="size-3 text-loss" aria-hidden /> {t('rankings.legendDown')}
            </span>
            <span className="inline-flex items-center gap-1">
              <Sparkles className="size-3 text-info" aria-hidden /> {t('rankings.new')}
            </span>
            <span className="inline-flex items-center gap-1">
              <Minus className="size-3 text-faint" aria-hidden /> {t('rankings.steady')}
            </span>
          </div>
          <p className="mt-3 max-w-3xl text-xs text-faint">{t('rankings.sourceNote')}</p>
          {snapshot.releaseNote && (
            <p className="mt-1 text-xs text-faint" lang="en">
              <bdi>{snapshot.releaseNote}</bdi>
            </p>
          )}
          <Freshness className="mt-3" source="Wikipedia" updatedAt={wiki?.lastSuccessAt} error={wiki?.lastError} staleAfterHours={48} />
        </>
      )}
    </div>
  );
}
