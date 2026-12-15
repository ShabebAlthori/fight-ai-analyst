import { useLocale, useTranslations } from 'next-intl';
import { Trophy } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { FighterAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { divisionName } from '@/lib/labels';
import { formatShortDate, formatNumber } from '@/lib/format';
import { cn } from '@/lib/cn';

type Side = { id: number | null; slug: string | null; fullName: string | null; headshotUrl: string | null } | null;

export type ResultLineData = {
  fightId: number;
  eventName: string;
  eventSlug: string;
  date: Date;
  division: string | null;
  weightClassLabel: string | null;
  isTitleFight: boolean;
  a: Side;
  b: Side;
  outcome: string;
  winnerId: number | null;
  method: string;
  methodDetail: string | null;
  round: number | null;
  time: string | null;
  isOfficial: boolean;
};

function Name({ f, strong }: { f: Side; strong: boolean }) {
  if (!f?.slug || !f.fullName) return <span className="text-muted">—</span>;
  return (
    <Link href={`/fighters/${f.slug}`} className={cn('bidi-isolate truncate hover:text-accent-strong', strong ? 'font-semibold text-ink' : 'text-ink-2')} dir="ltr">
      {f.fullName}
    </Link>
  );
}

/** One-line result: "Winner def. Loser · Method R1 0:58 · Event". */
export function ResultLine({ r, showEvent = true, className }: { r: ResultLineData; showEvent?: boolean; className?: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const aWon = r.outcome === 'win' && r.winnerId != null && r.winnerId === r.a?.id;
  const winner = aWon ? r.a : r.outcome === 'win' ? r.b : r.a;
  const other = aWon ? r.b : r.outcome === 'win' ? r.a : r.b;
  const verb = r.outcome === 'win' ? t('results.def') : r.outcome === 'draw' ? t('results.drawWith') : t('results.ncWith');
  return (
    <div className={cn('flex items-center gap-3 py-2.5', className)}>
      <div className="flex shrink-0">
        <FighterAvatar name={winner?.fullName ?? '?'} src={winner?.headshotUrl} size={34} ring={r.outcome === 'win' ? 'gold' : null} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-sm">
          <Name f={winner} strong={r.outcome === 'win'} />
          <span className="text-xs text-faint">{verb}</span>
          <Name f={other} strong={false} />
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
          <span className="font-medium text-ink-2">{t(`methods.${r.method}` as 'methods.other')}</span>
          {r.round != null && (
            <span className="tabular">
              R{formatNumber(r.round, locale)}
              {r.time ? ` ${r.time}` : ''}
            </span>
          )}
          <span aria-hidden>·</span>
          <span>{divisionName(r.division, locale, r.weightClassLabel)}</span>
          {r.isTitleFight && <Trophy className="size-3 text-gold" aria-label={t('common.titleFight')} />}
          {!r.isOfficial && <Badge tone="warn">{t('status.unofficial')}</Badge>}
        </p>
        {showEvent && (
          <p className="mt-0.5 truncate text-[11px] text-faint">
            <Link href={`/events/${r.eventSlug}#fight-${r.fightId}`} className="hover:text-ink" dir="ltr">
              {r.eventName}
            </Link>
            <span className="tabular"> · {formatShortDate(r.date, locale)}</span>
          </p>
        )}
      </div>
    </div>
  );
}
