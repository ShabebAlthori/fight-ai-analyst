import { getTranslations } from 'next-intl/server';
import { Database, GitCompareArrows } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { FighterFacts, MatchupFacts, Side } from '@/lib/ai/facts';
import type { FactKey, StoredAnalysis } from '@/lib/ai/analyst';
import { METRICS, edge } from '@/lib/fighter-metrics';
import { divisionName, stanceName } from '@/lib/labels';
import { formatDateTime, formatHeight, formatNumber, formatPercent, formatReach, formatShortDate } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { FaceOff } from '@/components/events/face-off';
import { ResultChip } from '@/components/fighters/result-chip';
import { AnalysisPanel, type FactTable, type MatchupRequestBody } from './analysis-panel';
import type { ReactNode } from 'react';

function Row({ label, a, b, edgeSide }: { label: ReactNode; a: ReactNode; b: ReactNode; edgeSide?: Side | null }) {
  if ((a == null || a === '') && (b == null || b === '')) return null;
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2.5">
      <div className={edgeSide === 'a' ? 'text-start text-sm font-bold text-ink' : 'text-start text-sm text-ink-2'}>{a ?? '—'}</div>
      <div className="max-w-40 text-center text-xs text-muted">{label}</div>
      <div className={edgeSide === 'b' ? 'text-end text-sm font-bold text-ink' : 'text-end text-sm text-ink-2'}>{b ?? '—'}</div>
    </div>
  );
}

export async function MatchupView({
  facts,
  locale,
  request,
  cached,
  configured,
}: {
  facts: MatchupFacts;
  locale: string;
  request: MatchupRequestBody;
  cached: StoredAnalysis | null;
  configured: boolean;
}) {
  const t = await getTranslations();
  const { a, b, fight } = facts;
  const sep = locale === 'ar' ? '، ' : ', ';

  const record = (f: FighterFacts) => (f.record ? `${f.record.wins}-${f.record.losses}-${f.record.draws}` : f.cardRecord);
  const rankText = (f: FighterFacts) => {
    const r = f.ranking.find((x) => !x.division.endsWith('p4p'));
    const p4p = f.ranking.find((x) => x.division.endsWith('p4p'));
    const main = !r
      ? t('fighter.unranked')
      : r.champion
        ? r.interim
          ? t('fighter.interimOf', { division: divisionName(r.division, locale) })
          : t('fighter.championOf', { division: divisionName(r.division, locale) })
        : t('fighter.rankIn', { rank: r.rank, division: divisionName(r.division, locale) });
    return p4p ? `${main}${sep}${t('fighter.rankIn', { rank: p4p.rank, division: divisionName(p4p.division, locale) })}` : main;
  };
  const streakText = (f: FighterFacts) =>
    f.streak ? (f.streak.kind === 'W' ? t('fighter.winStreak', { count: f.streak.count }) : t('fighter.lossStreak', { count: f.streak.count })) : null;
  const ageText = (f: FighterFacts) => (f.age != null ? t('common.years', { count: f.age }) : null);
  const oq = (f: FighterFacts) => (f.recentRankedOpponents ? t('compare.rankedOpponents', { count: f.recentRankedOpponents.ranked, total: f.recentRankedOpponents.total }) : null);
  const n = (v: number | null | undefined) => (v == null ? null : formatNumber(v, locale));
  const lastFive = (f: FighterFacts) => (f.lastFights.length ? f.lastFights.map((h) => h.result).join(' ') : null);

  // Display strings for every fact the AI may cite. Values come from the database, not the model.
  const table: FactTable = {
    record: { label: t('common.record'), a: record(a), b: record(b) },
    koTkoWins: { label: t('fighter.koWins'), a: n(a.finishes?.koTkoWins), b: n(b.finishes?.koTkoWins) },
    submissionWins: { label: t('fighter.subWins'), a: n(a.finishes?.submissionWins), b: n(b.finishes?.submissionWins) },
    decisionWins: { label: t('fighter.decWins'), a: n(a.finishes?.decisionWins), b: n(b.finishes?.decisionWins) },
    koTkoLosses: { label: t('analyst.koLosses'), a: n(a.finishes?.koTkoLosses), b: n(b.finishes?.koTkoLosses) },
    submissionLosses: { label: t('analyst.subLosses'), a: n(a.finishes?.submissionLosses), b: n(b.finishes?.submissionLosses) },
    age: { label: t('fighter.age'), a: ageText(a), b: ageText(b) },
    height: { label: t('fighter.height'), a: a.heightIn != null ? formatHeight(a.heightIn, locale) : null, b: b.heightIn != null ? formatHeight(b.heightIn, locale) : null },
    reach: { label: t('fighter.reach'), a: a.reachIn != null ? formatReach(a.reachIn, locale) : null, b: b.reachIn != null ? formatReach(b.reachIn, locale) : null },
    stance: { label: t('fighter.stance'), a: stanceName(a.stance, locale), b: stanceName(b.stance, locale) },
    ranking: { label: t('fighter.ranking'), a: rankText(a), b: rankText(b) },
    streak: { label: t('fighter.streak'), a: streakText(a), b: streakText(b) },
    lastFights: { label: t('fighter.lastFive'), a: lastFive(a), b: lastFive(b) },
    recentOpponents: { label: t('compare.opponentQuality'), a: oq(a), b: oq(b) },
    previousMeetings: {
      label: t('analyst.history'),
      a: facts.previousMeetings.length ? String(facts.previousMeetings.filter((m) => m.winner === a.name).length) : '0',
      b: facts.previousMeetings.length ? String(facts.previousMeetings.filter((m) => m.winner === b.name).length) : '0',
    },
  };
  for (const m of METRICS) {
    const fmt = (v: number | undefined) => (v == null ? null : m.kind === 'pct' ? formatPercent(v, locale) : formatNumber(v, locale, 2));
    table[m.key as FactKey] = { label: t(`fighter.${m.label}` as 'fighter.slpm'), a: fmt(a.stats[m.key]), b: fmt(b.stats[m.key]) };
  }

  const statMetrics = METRICS.filter((m) => a.stats[m.key] != null || b.stats[m.key] != null);
  const missingBoth = METRICS.filter((m) => a.stats[m.key] == null && b.stats[m.key] == null);
  const finishKeys = ['koTkoWins', 'submissionWins', 'decisionWins', 'koTkoLosses', 'submissionLosses'] as const;

  return (
    <div>
      {/* Bout header */}
      <section className="card p-5 md:p-7" aria-label={`${a.name} vs ${b.name}`}>
        {fight ? (
          <div className="mb-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center text-xs text-muted">
            <Link href={`/events/${fight.eventSlug}`} className="font-medium text-ink-2 hover:text-ink">
              <bdi>{fight.event}</bdi>
            </Link>
            <span>{formatDateTime(fight.date, locale)}</span>
            {fight.division && <span>{divisionName(fight.division, locale, fight.weightClassLabel)}</span>}
            {fight.scheduledRounds && <span>{t('common.rounds', { count: fight.scheduledRounds })}</span>}
            {fight.titleFight && <Badge tone="gold">{t('common.titleFight')}</Badge>}
            {fight.mainEvent && <Badge tone="red">{t('common.mainEvent')}</Badge>}
            <Badge tone={fight.confirmation === 'official' ? 'red' : fight.confirmation === 'reported' ? 'warn' : 'outline'}>
              {t(`status.${fight.confirmation as 'listed'}`)}
            </Badge>
          </div>
        ) : (
          <div className="mb-5 text-center">
            <Badge tone="warn">{t('analyst.pairTitle')}</Badge>
            <p className="mt-2 text-xs text-muted">{t('analyst.pairNote')}</p>
          </div>
        )}
        <FaceOff
          a={{ id: a.id, slug: a.slug, fullName: a.name, headshotUrl: a.headshotUrl, flagUrl: a.flagUrl, country: a.country, countryCode: a.countryCode }}
          b={{ id: b.id, slug: b.slug, fullName: b.name, headshotUrl: b.headshotUrl, flagUrl: b.flagUrl, country: b.country, countryCode: b.countryCode }}
          recordA={record(a)}
          recordB={record(b)}
        />
        <div className="mt-4 grid grid-cols-2 gap-4 text-xs text-muted">
          <p className="text-start">
            {rankText(a)}
            {!a.profileSyncedAt && <span className="mt-1 block text-warn">{t('fighter.profilePending')}</span>}
          </p>
          <p className="text-end">
            {rankText(b)}
            {!b.profileSyncedAt && <span className="mt-1 block text-warn">{t('fighter.profilePending')}</span>}
          </p>
        </div>
      </section>

      {facts.completeness === 'limited' && (
        <p className="mt-4 rounded-lg bg-warn-soft p-3 text-sm text-warn" role="note">
          {t('analyst.insufficient')}
        </p>
      )}

      <div className="mt-8 grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Facts: database only */}
        <section aria-labelledby="facts-h" className="card self-start px-4 py-2 md:px-5">
          <div className="flex items-start justify-between gap-3 pt-3">
            <div>
              <h2 id="facts-h" className="display display-caps flex items-center gap-2 text-lg font-semibold text-ink md:text-xl">
                <Database className="size-4 text-muted" aria-hidden />
                {t('analyst.facts')}
              </h2>
              <p className="mt-1 text-xs text-muted">{t('analyst.factsNote')}</p>
            </div>
            <Link href={`/compare?a=${a.slug}&b=${b.slug}`} className={buttonClass('ghost', 'sm', 'shrink-0')}>
              <GitCompareArrows className="size-3.5" aria-hidden />
              {t('analyst.fullComparison')}
            </Link>
          </div>

          <div className="mt-2 grid grid-cols-[1fr_auto_1fr] gap-3 border-b border-line pb-2 text-xs font-medium">
            <span className="flex items-center gap-1.5 text-ink">
              <span className="size-2 shrink-0 rounded-full bg-corner-a" aria-hidden />
              <bdi className="truncate">{a.name}</bdi>
            </span>
            <span />
            <span className="flex items-center justify-end gap-1.5 text-ink">
              <bdi className="truncate">{b.name}</bdi>
              <span className="size-2 shrink-0 rounded-full bg-corner-b" aria-hidden />
            </span>
          </div>

          <div className="divide-y divide-line/70">
            <Row label={t('common.record')} a={record(a) && <span dir="ltr" className="tabular">{record(a)}</span>} b={record(b) && <span dir="ltr" className="tabular">{record(b)}</span>} />
            {finishKeys
              .filter((k) => a.finishes?.[k] != null || b.finishes?.[k] != null)
              .map((k) => (
                <Row key={k} label={table[k]!.label} a={table[k]!.a} b={table[k]!.b} />
              ))}
            <Row label={t('fighter.streak')} a={streakText(a)} b={streakText(b)} />
            <Row
              label={t('fighter.lastFive')}
              a={a.lastFights.length ? <span className="inline-flex gap-1">{a.lastFights.map((h, i) => <ResultChip key={i} result={h.result} />)}</span> : null}
              b={b.lastFights.length ? <span className="inline-flex gap-1">{b.lastFights.map((h, i) => <ResultChip key={i} result={h.result} />)}</span> : null}
            />
            <Row label={t('compare.opponentQuality')} a={oq(a)} b={oq(b)} />
            <Row label={t('fighter.age')} a={ageText(a)} b={ageText(b)} />
            <Row label={t('fighter.height')} a={table.height!.a} b={table.height!.b} />
            <Row label={t('fighter.reach')} a={table.reach!.a} b={table.reach!.b} edgeSide={edge({}, a.reachIn, b.reachIn)} />
            <Row label={t('fighter.stance')} a={table.stance!.a} b={table.stance!.b} />
            {statMetrics.map((m) => (
              <Row key={m.key} label={table[m.key as FactKey]!.label} a={table[m.key as FactKey]!.a} b={table[m.key as FactKey]!.b} edgeSide={edge(m, a.stats[m.key], b.stats[m.key])} />
            ))}
            <Row
              label={t('analyst.proBouts')}
              a={a.profileSyncedAt ? formatNumber(a.proBoutsOnFile, locale) : null}
              b={b.profileSyncedAt ? formatNumber(b.proBoutsOnFile, locale) : null}
            />
          </div>

          <div className="border-t border-line py-3">
            <h3 className="text-xs font-semibold text-ink-2">{t('analyst.history')}</h3>
            {facts.previousMeetings.length ? (
              <ul className="mt-2 space-y-1.5 text-xs">
                {facts.previousMeetings.map((m, i) => (
                  <li key={i} className="flex flex-wrap gap-x-2 text-ink-2">
                    <span className="tabular text-muted">{formatShortDate(m.date, locale)}</span>
                    <span className="font-medium text-ink">{m.winner ? <bdi>{m.winner}</bdi> : t('methods.draw')}</span>
                    <bdi className="text-muted">{m.event}</bdi>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-xs text-muted">{t('analyst.noHistory')}</p>
            )}
          </div>

          <div className="space-y-1 border-t border-line py-3 text-[11px] text-faint">
            <p>{t('fighter.statsSource', { source: 'ESPN' })}</p>
            {missingBoth.length > 0 && <p>{t('analyst.notAvailable', { list: missingBoth.map((m) => t(`fighter.${m.label}` as 'fighter.slpm')).join(sep) })}</p>}
            {facts.rankingsDate && <p>{t('analyst.rankingsAsOf', { date: formatShortDate(facts.rankingsDate, locale) })}</p>}
            <p>
              <Link href="/sources" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
                {t('common.sources')}
              </Link>
            </p>
          </div>
        </section>

        <AnalysisPanel request={request} configured={configured} initial={cached} nameA={a.name} nameB={b.name} facts={table} />
      </div>
    </div>
  );
}
