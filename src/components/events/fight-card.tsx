import { useTranslations } from 'next-intl';
import { FightRow, type FightLike } from './fight-row';

const ORDER = ['main', 'prelims', 'early_prelims', null] as const;

/** Full card grouped by segment (main card, prelims, early prelims). */
export function FightCard({ fights, watchlist, showStats }: { fights: FightLike[]; watchlist?: Set<number>; showStats?: boolean }) {
  const t = useTranslations('segments');
  const hasSegments = fights.some((f) => f.cardSegment);
  const groups = hasSegments
    ? ORDER.map((seg) => ({ seg, fights: fights.filter((f) => (f.cardSegment ?? null) === seg) })).filter((g) => g.fights.length)
    : [{ seg: null, fights }];
  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <section key={g.seg ?? 'all'} aria-label={t(g.seg ?? 'unassigned')}>
          {hasSegments && (
            <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-muted">
              <span className="h-px w-4 bg-accent" aria-hidden />
              {t(g.seg ?? 'unassigned')}
              <span className="text-faint tabular">({g.fights.length})</span>
            </h3>
          )}
          <div className="space-y-2">
            {g.fights.map((f) => (
              <FightRow key={f.id} fight={f} inWatchlist={watchlist?.has(f.id)} showStats={showStats} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
