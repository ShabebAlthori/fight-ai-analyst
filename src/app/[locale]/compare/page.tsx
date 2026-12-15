import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BrainCircuit, Swords } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { fighterHistory, getFighterBySlug, type FighterFull } from '@/lib/data/fighters';
import { rankedExternalIds, rankingsForFighters } from '@/lib/data/rankings';
import { headToHead } from '@/lib/data/results';
import { requestProfileSync } from '@/lib/sync/on-demand';
import { countryName } from '@/lib/countries';
import { divisionName, stanceName } from '@/lib/labels';
import { ageFrom, formatHeight, formatNumber, formatPercent, formatReach, formatShortDate } from '@/lib/format';
import { METRICS, currentStreak, edge, lastN, opponentQuality, rowScale } from '@/lib/fighter-metrics';
import { PageHeader, SectionHeader, EmptyState } from '@/components/ui/section';
import { buttonClass } from '@/components/ui/button';
import { FaceOff } from '@/components/events/face-off';
import { CompareBars, type CompareRow } from '@/components/fighters/compare-bars';
import { ComparePickers } from '@/components/fighters/compare-pickers';
import { ResultChip } from '@/components/fighters/result-chip';
import type { ReactNode } from 'react';

type SP = { a?: string; b?: string };

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }) {
  const { locale } = await params;
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: 'compare' });
  const [a, b] = await Promise.all([sp.a ? getFighterBySlug(sp.a) : null, sp.b ? getFighterBySlug(sp.b) : null]);
  return { title: a && b ? `${a.fullName} vs ${b.fullName}` : t('title') };
}

function picked(f: FighterFull | null | undefined) {
  return f ? { id: f.id, slug: f.slug, fullName: f.fullName, headshotUrl: f.headshotUrl } : null;
}

function Row({ label, a, b, edgeSide }: { label: ReactNode; a: ReactNode; b: ReactNode; edgeSide?: 'a' | 'b' | null }) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2.5">
      <div className={edgeSide === 'a' ? 'text-start text-sm font-bold text-ink' : 'text-start text-sm text-ink-2'}>{a ?? '—'}</div>
      <div className="text-center text-xs text-muted">{label}</div>
      <div className={edgeSide === 'b' ? 'text-end text-sm font-bold text-ink' : 'text-end text-sm text-ink-2'}>{b ?? '—'}</div>
    </div>
  );
}

export default async function ComparePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations();
  const [a, b] = await Promise.all([sp.a ? getFighterBySlug(sp.a.slice(0, 120)) : null, sp.b ? getFighterBySlug(sp.b.slice(0, 120)) : null]);

  const header = <PageHeader title={t('compare.title')} subtitle={t('compare.subtitle')} />;
  const pickers = <ComparePickers a={picked(a)} b={picked(b)} />;

  if (!a || !b || a.id === b.id) {
    return (
      <div>
        {header}
        {pickers}
        <EmptyState className="mt-8" icon={<Swords className="size-6" />} title={t('compare.prompt')} />
      </div>
    );
  }

  for (const f of [a, b]) if (!f.profileSyncedAt) requestProfileSync(f.id);
  const [histA, histB, ranks, rankedExt, h2h] = await Promise.all([
    fighterHistory(a.id),
    fighterHistory(b.id),
    rankingsForFighters([a.id, b.id]),
    rankedExternalIds(),
    headToHead(a.id, b.id),
  ]);
  const na = a.fullName;
  const nb = b.fullName;
  const rankText = (id: number) => {
    const r = ranks.filter((x) => x.fighterId === id && !x.divisionKey.endsWith('p4p')).sort((x, y) => x.rank - y.rank)[0];
    if (!r) return t('fighter.unranked');
    if (r.isChampion) return r.isInterimChampion ? t('fighter.interimOf', { division: divisionName(r.divisionKey, locale) }) : t('fighter.championOf', { division: divisionName(r.divisionKey, locale) });
    return t('fighter.rankIn', { rank: r.rank, division: divisionName(r.divisionKey, locale) });
  };
  const record = (f: FighterFull) => (f.record ? `${f.record.wins}-${f.record.losses}-${f.record.draws}` : null);
  const winPct = (f: FighterFull) => {
    const r = f.record;
    if (!r) return null;
    const total = r.wins + r.losses + r.draws;
    return total ? (r.wins / total) * 100 : null;
  };
  const ageA = ageFrom(a.birthDate);
  const ageB = ageFrom(b.birthDate);

  const statRows: CompareRow[] = METRICS.filter((m) => a.stats?.[m.key] != null || b.stats?.[m.key] != null).map((m) => {
    const va = a.stats?.[m.key] ?? null;
    const vb = b.stats?.[m.key] ?? null;
    const fmt = (v: number | null) => (v == null ? '—' : m.kind === 'pct' ? formatPercent(v, locale) : formatNumber(v, locale, 2));
    return { key: m.key, label: t(`fighter.${m.label}` as 'fighter.slpm'), a: va, b: vb, aText: fmt(va), bText: fmt(vb), scale: rowScale(m.kind, va, vb), edge: edge(m, va, vb), fixed: m.kind === 'pct' };
  });
  const unavailable = METRICS.filter((m) => a.stats?.[m.key] == null && b.stats?.[m.key] == null);

  const finishRows: CompareRow[] = [
    { key: 'ko', label: t('fighter.koWins'), get: (f: FighterFull) => f.record?.koTkoWins ?? null },
    { key: 'sub', label: t('fighter.subWins'), get: (f: FighterFull) => f.record?.submissionWins ?? null },
    { key: 'dec', label: t('fighter.decWins'), get: (f: FighterFull) => f.record?.decisionWins ?? null },
  ]
    .filter((r) => r.get(a) != null || r.get(b) != null)
    .map((r) => {
      const va = r.get(a);
      const vb = r.get(b);
      return { key: r.key, label: r.label, a: va, b: vb, aText: va == null ? '—' : formatNumber(va, locale), bText: vb == null ? '—' : formatNumber(vb, locale), scale: rowScale('rate', va, vb), edge: null };
    });

  const lastA = lastN(histA, 5);
  const lastB = lastN(histB, 5);
  const streakA = currentStreak(histA);
  const streakB = currentStreak(histB);
  const oqA = opponentQuality(lastA, rankedExt);
  const oqB = opponentQuality(lastB, rankedExt);
  const streakText = (s: ReturnType<typeof currentStreak>) => (s ? (s.kind === 'W' ? t('fighter.winStreak', { count: s.count }) : t('fighter.lossStreak', { count: s.count })) : '—');

  // Previous meetings: UFC bouts in our database plus anything in A's full professional history.
  const historyMeetings = histA.filter((h) => h.result && h.opponentExternalId === b.externalId);
  const meetings =
    h2h.length > 0
      ? h2h.map((m) => ({
          key: `f${m.fightId}`,
          date: m.date,
          winner: m.outcome === 'win' ? (m.winnerId === a.id ? na : nb) : null,
          method: m.method,
          round: m.round,
          time: m.time,
          event: m.eventName,
          href: `/events/${m.eventSlug}#fight-${m.fightId}`,
        }))
      : historyMeetings.map((h) => ({
          key: `h${h.id}`,
          date: h.date,
          winner: h.result === 'W' ? na : h.result === 'L' ? nb : null,
          method: h.method,
          round: h.round,
          time: h.time,
          event: h.eventName,
          href: null,
        }));

  return (
    <div>
      {header}
      {pickers}

      <section className="card mt-6 p-5 md:p-7" aria-label={`${na} vs ${nb}`}>
        <FaceOff a={a} b={b} recordA={record(a)} recordB={record(b)} />
        <div className="mt-4 grid grid-cols-2 gap-4 text-xs text-muted">
          <p className="text-start">
            {rankText(a.id)}
            {!a.profileSyncedAt && <span className="mt-1 block text-warn">{t('fighter.profilePending')}</span>}
          </p>
          <p className="text-end">
            {rankText(b.id)}
            {!b.profileSyncedAt && <span className="mt-1 block text-warn">{t('fighter.profilePending')}</span>}
          </p>
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href={`/analyst?a=${a.slug}&b=${b.slug}`} className={buttonClass('primary')}>
            <BrainCircuit className="size-4" aria-hidden />
            {t('compare.analyze')}
          </Link>
        </div>
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="h-phys" className="card px-4 py-2 md:px-5">
          <h2 id="h-phys" className="display display-caps pt-3 text-base font-semibold text-ink">
            {t('compare.physical')}
          </h2>
          <div className="divide-y divide-line/70">
            <Row label={t('fighter.age')} a={ageA != null ? t('common.years', { count: ageA }) : null} b={ageB != null ? t('common.years', { count: ageB }) : null} />
            <Row label={t('fighter.height')} a={a.heightIn ? formatHeight(a.heightIn, locale) : null} b={b.heightIn ? formatHeight(b.heightIn, locale) : null} />
            <Row label={t('fighter.reach')} a={a.reachIn ? formatReach(a.reachIn, locale) : null} b={b.reachIn ? formatReach(b.reachIn, locale) : null} />
            <Row label={t('fighter.stance')} a={stanceName(a.stance, locale)} b={stanceName(b.stance, locale)} />
            <Row label={t('fighter.weightClass')} a={a.weightDivisionId ? divisionName(a.weightDivisionId, locale) : null} b={b.weightDivisionId ? divisionName(b.weightDivisionId, locale) : null} />
            <Row label={t('fighter.nationality')} a={countryName(a.countryCode, a.country, locale)} b={countryName(b.countryCode, b.country, locale)} />
          </div>
        </section>

        <section aria-labelledby="h-career" className="card px-4 py-2 md:px-5">
          <h2 id="h-career" className="display display-caps pt-3 text-base font-semibold text-ink">
            {t('compare.career')}
          </h2>
          <div className="divide-y divide-line/70">
            <Row label={t('common.record')} a={record(a) && <span dir="ltr" className="tabular">{record(a)}</span>} b={record(b) && <span dir="ltr" className="tabular">{record(b)}</span>} />
            <Row
              label={t('compare.winRate')}
              a={winPct(a) != null ? formatPercent(Math.round(winPct(a)!), locale) : null}
              b={winPct(b) != null ? formatPercent(Math.round(winPct(b)!), locale) : null}
              edgeSide={edge({}, winPct(a), winPct(b))}
            />
            <Row label={t('compare.streak')} a={streakText(streakA)} b={streakText(streakB)} />
            <Row
              label={t('compare.lastFive')}
              a={lastA.length ? <span className="inline-flex gap-1">{lastA.map((h) => <ResultChip key={h.id} result={h.result} />)}</span> : null}
              b={lastB.length ? <span className="inline-flex gap-1">{lastB.map((h) => <ResultChip key={h.id} result={h.result} />)}</span> : null}
            />
            <Row
              label={
                <span title={t('compare.opponentQualityNote')}>
                  {t('compare.opponentQuality')}
                </span>
              }
              a={oqA ? t('compare.rankedOpponents', { count: oqA.ranked, total: oqA.total }) : null}
              b={oqB ? t('compare.rankedOpponents', { count: oqB.ranked, total: oqB.total }) : null}
            />
          </div>
          <p className="pb-3 text-[11px] text-faint">{t('compare.opponentQualityNote')}</p>
        </section>
      </div>

      <section aria-labelledby="h-stats" className="card mt-8 p-4 md:p-5">
        <SectionHeader title={<span id="h-stats">{t('fighter.stats')}</span>} note={t('compare.chartNote')} />
        {statRows.length ? (
          <CompareBars rows={statRows} nameA={na} nameB={nb} edgeLabel={t('compare.advantage')} missingNote={t('common.notProvided')} />
        ) : (
          <p className="text-sm text-muted">{t('common.notProvided')}</p>
        )}
        {finishRows.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-2 text-xs font-semibold text-ink-2">{t('fighter.record')}</h3>
            <CompareBars rows={finishRows} nameA={na} nameB={nb} edgeLabel={t('compare.advantage')} missingNote={t('common.notProvided')} />
          </div>
        )}
        <p className="mt-4 text-[11px] text-faint">{t('fighter.statsSource', { source: 'ESPN' })}</p>
        {unavailable.length > 0 && (
          <p className="mt-1 text-[11px] text-faint">{t('fighter.unavailableStats', { list: unavailable.map((m) => t(`fighter.${m.label}` as 'fighter.slpm')).join(locale === 'ar' ? '، ' : ', ') })}</p>
        )}
      </section>

      <section aria-labelledby="h-h2h" className="mt-8">
        <SectionHeader title={<span id="h-h2h">{t('analyst.history')}</span>} />
        {meetings.length ? (
          <div className="card divide-y divide-line px-4">
            {meetings.map((m) => (
              <div key={m.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
                <span className="text-xs text-muted tabular">{formatShortDate(m.date, locale)}</span>
                <span className="font-semibold text-ink">{m.winner ? <bdi>{m.winner}</bdi> : t('methods.draw')}</span>
                <span className="text-xs text-ink-2">
                  {m.method ? t(`methods.${m.method}` as 'methods.other') : ''} {m.round != null ? `R${m.round} ${m.time ?? ''}` : ''}
                </span>
                {m.href ? (
                  <Link href={m.href} className="ms-auto text-xs text-muted hover:text-ink">
                    <bdi>{m.event}</bdi>
                  </Link>
                ) : (
                  <span className="ms-auto text-xs text-muted">
                    <bdi>{m.event}</bdi>
                  </span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title={t('analyst.noHistory')} />
        )}
      </section>
    </div>
  );
}
