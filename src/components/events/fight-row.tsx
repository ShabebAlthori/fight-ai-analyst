import { useLocale, useTranslations } from 'next-intl';
import { Crown, Trophy } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { FighterAvatar, Flag } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from './status-badge';
import { ToggleButton } from '@/components/personal/toggle-button';
import { divisionName } from '@/lib/labels';
import { countryName } from '@/lib/countries';
import { cn } from '@/lib/cn';
import { formatNumber, formatTime } from '@/lib/format';

export type FighterSide = {
  id: number;
  slug: string;
  fullName: string;
  headshotUrl: string | null;
  flagUrl: string | null;
  country?: string | null;
  countryCode?: string | null;
} | null;

export type FightLike = {
  id: number;
  status: string;
  note: string | null;
  weightDivisionId: string | null;
  weightClassLabel: string | null;
  isTitleFight: boolean;
  isMainEvent: boolean;
  scheduledRounds: number | null;
  scheduledAt: Date | null;
  boutOrder: number | null;
  cardSegment: string | null;
  fighterARecord: string | null;
  fighterBRecord: string | null;
  liveRound?: number | null;
  liveClock?: string | null;
  fighterA: FighterSide;
  fighterB: FighterSide;
  result: {
    outcome: string;
    winnerId: number | null;
    method: string;
    methodDetail: string | null;
    round: number | null;
    time: string | null;
    isOfficial: boolean;
    scorecards: unknown;
  } | null;
  stats?: {
    fighterId: number;
    knockdowns: number | null;
    sigStrikesLanded: number | null;
    sigStrikesAttempted: number | null;
    totalStrikesLanded: number | null;
    totalStrikesAttempted: number | null;
    takedownsLanded: number | null;
    takedownsAttempted: number | null;
    submissionAttempts: number | null;
    controlSeconds: number | null;
  }[];
};

function Side({ f, record, won, lost, align, locale }: { f: FighterSide; record: string | null; won: boolean; lost: boolean; align: 'start' | 'end'; locale: string }) {
  const tc = useTranslations('common');
  if (!f) return <div className="text-sm text-muted">{tc('tbd')}</div>;
  const country = countryName(f.countryCode, f.country, locale);
  return (
    <Link
      href={`/fighters/${f.slug}`}
      className={cn('group flex min-w-0 items-center gap-3', align === 'end' && 'flex-row-reverse text-end', lost && 'opacity-55')}
    >
      <FighterAvatar name={f.fullName} src={f.headshotUrl} size={44} ring={won ? 'gold' : null} />
      <div className="min-w-0">
        <div className={cn('flex items-center gap-1.5', align === 'end' && 'flex-row-reverse')}>
          <span className="bidi-isolate truncate text-sm font-semibold text-ink group-hover:text-accent-strong md:text-[15px]" dir="ltr">
            {f.fullName}
          </span>
          {won && (
            <span className="rounded bg-win-soft px-1 text-[10px] font-bold text-win" aria-label="winner">
              W
            </span>
          )}
        </div>
        <div className={cn('mt-0.5 flex items-center gap-1.5 text-xs text-muted', align === 'end' && 'flex-row-reverse')}>
          <Flag src={f.flagUrl} label={country} />
          {record && <span className="tabular" dir="ltr">{record}</span>}
          {country && <span className="hidden truncate sm:inline">{country}</span>}
        </div>
      </div>
    </Link>
  );
}

function fmtControl(sec: number | null) {
  if (sec == null) return '—';
  return `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
}

export function FightRow({
  fight,
  inWatchlist,
  showActions = true,
  showStats = false,
  compact = false,
}: {
  fight: FightLike;
  inWatchlist?: boolean;
  showActions?: boolean;
  showStats?: boolean;
  compact?: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const r = fight.result;
  const aWon = r?.outcome === 'win' && r.winnerId === fight.fighterA?.id;
  const bWon = r?.outcome === 'win' && r.winnerId === fight.fighterB?.id;
  const dead = fight.status === 'cancelled' || fight.status === 'postponed';
  const division = divisionName(fight.weightDivisionId, locale, fight.weightClassLabel);
  const statA = fight.stats?.find((s) => s.fighterId === fight.fighterA?.id);
  const statB = fight.stats?.find((s) => s.fighterId === fight.fighterB?.id);
  const scorecards = (r?.scorecards as { scores?: string[]; judges?: string[] } | null) ?? null;

  return (
    <div id={`fight-${fight.id}`} className={cn('scroll-mt-24 rounded-lg border border-line bg-surface px-3 py-3 md:px-4', dead && 'opacity-70')}>
      <div className="mb-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
        {fight.isMainEvent && <Badge tone="red">{t('common.mainEvent')}</Badge>}
        {fight.isTitleFight && (
          <Badge tone="gold">
            <Trophy className="size-3" aria-hidden />
            {t('common.titleFight')}
          </Badge>
        )}
        <span className="font-medium text-ink-2">{division}</span>
        {fight.scheduledRounds && <span>· {t('common.rounds', { count: fight.scheduledRounds })}</span>}
        {!compact && fight.scheduledAt && fight.status === 'scheduled' && (
          <span className="tabular">· {formatTime(fight.scheduledAt, locale)}</span>
        )}
        <span className="ms-auto flex items-center gap-1">
          {fight.status !== 'completed' && fight.status !== 'scheduled' && <StatusBadge status={fight.status} note={fight.note} />}
          {r && !r.isOfficial && <Badge tone="warn">{t('status.unofficial')}</Badge>}
          {showActions && fight.status === 'scheduled' && (
            <ToggleButton kind="watchlist" id={fight.id} initial={!!inWatchlist} labelOn={t('common.inWatchlist')} labelOff={t('common.addToWatchlist')} variant="icon" />
          )}
        </span>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 md:gap-4">
        <Side f={fight.fighterA} record={fight.fighterARecord} won={aWon} lost={bWon} align="start" locale={locale} />
        <div className="flex flex-col items-center px-1 text-center">
          {fight.status === 'live' ? (
            <span className="text-[11px] font-semibold text-accent-strong tabular">
              {fight.liveRound ? `R${fight.liveRound}` : ''} {fight.liveClock ?? ''}
            </span>
          ) : (
            <span className="display text-xs font-semibold uppercase text-faint">{t('common.vs')}</span>
          )}
        </div>
        <Side f={fight.fighterB} record={fight.fighterBRecord} won={bWon} lost={aWon} align="end" locale={locale} />
      </div>

      {showActions && fight.status === 'scheduled' && fight.fighterA && fight.fighterB && !compact && (
        <div className="mt-2 flex items-center justify-center gap-3 text-[11px]">
          <Link href={`/compare?a=${fight.fighterA.slug}&b=${fight.fighterB.slug}`} className="text-muted hover:text-ink">
            {t('event.compare')}
          </Link>
          <span className="text-line-strong" aria-hidden>|</span>
          <Link href={`/analyst/${fight.id}`} className="text-muted hover:text-ink">
            {t('event.analyze')}
          </Link>
        </div>
      )}

      {r && (
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t border-line pt-2.5 text-xs">
          <span className="font-semibold text-ink">{t(`methods.${r.method}` as 'methods.other')}</span>
          {r.methodDetail && <span className="text-muted" dir="ltr">({r.methodDetail})</span>}
          {r.round != null && (
            <span className="text-muted tabular">
              · {t('common.round')} {formatNumber(r.round, locale)}
              {r.time ? `, ${r.time}` : ''}
            </span>
          )}
          {scorecards?.scores?.length ? <span className="text-muted tabular" dir="ltr">· {scorecards.scores.join(' · ')}</span> : null}
        </div>
      )}

      {showStats && (statA || statB) && (
        <details className="group mt-2 border-t border-line pt-2">
          <summary className="cursor-pointer list-none text-center text-xs font-medium text-muted hover:text-ink">
            {t('event.fightStats')}
          </summary>
          <table className="mt-2 w-full text-xs tabular">
            <tbody>
              {[
                [t('event.knockdowns'), statA?.knockdowns, statB?.knockdowns],
                [t('event.sigStrikes'), statA ? `${statA.sigStrikesLanded ?? '—'}/${statA.sigStrikesAttempted ?? '—'}` : '—', statB ? `${statB.sigStrikesLanded ?? '—'}/${statB.sigStrikesAttempted ?? '—'}` : '—'],
                [t('event.totalStrikes'), statA ? `${statA.totalStrikesLanded ?? '—'}/${statA.totalStrikesAttempted ?? '—'}` : '—', statB ? `${statB.totalStrikesLanded ?? '—'}/${statB.totalStrikesAttempted ?? '—'}` : '—'],
                [t('event.takedowns'), statA ? `${statA.takedownsLanded ?? '—'}/${statA.takedownsAttempted ?? '—'}` : '—', statB ? `${statB.takedownsLanded ?? '—'}/${statB.takedownsAttempted ?? '—'}` : '—'],
                [t('event.subAttempts'), statA?.submissionAttempts, statB?.submissionAttempts],
                [t('event.control'), fmtControl(statA?.controlSeconds ?? null), fmtControl(statB?.controlSeconds ?? null)],
              ].map(([label, a, b]) => (
                <tr key={String(label)} className="border-b border-line/60 last:border-0">
                  <td className="w-1/3 py-1.5 text-start font-medium text-ink">
                    <bdi>{a ?? '—'}</bdi>
                  </td>
                  <td className="w-1/3 py-1.5 text-center text-muted">{label}</td>
                  <td className="w-1/3 py-1.5 text-end font-medium text-ink">
                    <bdi>{b ?? '—'}</bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {scorecards?.judges?.length ? (
            <p className="mt-2 text-center text-[11px] text-faint">
              {t('event.scorecards')}: <span dir="ltr">{scorecards.judges.map((j, i) => `${j} ${scorecards.scores?.[i] ?? ''}`).join(' · ')}</span>
            </p>
          ) : null}
        </details>
      )}
    </div>
  );
}

export function ChampionMark() {
  return <Crown className="size-3.5 text-gold" aria-hidden />;
}
