import { useLocale, useTranslations } from 'next-intl';
import { formatNumber } from '@/lib/format';

type Part = { key: string; label: string; value: number; color: string };

/**
 * Wins by method: a thin segmented bar (no text) above a list that carries every figure.
 * Methods the source does not break down are grouped as "other", never guessed.
 */
export function RecordBreakdown({ wins, ko, sub, dec }: { wins: number; ko: number | null; sub: number | null; dec: number | null }) {
  const t = useTranslations();
  const locale = useLocale();
  if (!wins || ko == null || sub == null) return null;
  const parts: Part[] = [
    { key: 'ko', label: t('fighter.koWins'), value: ko, color: 'var(--color-series-1)' },
    { key: 'sub', label: t('fighter.subWins'), value: sub, color: 'var(--color-series-2)' },
  ];
  if (dec != null) parts.push({ key: 'dec', label: t('fighter.decWins'), value: dec, color: 'var(--color-series-3)' });
  const rest = wins - parts.reduce((n, p) => n + p.value, 0);
  if (rest > 0) parts.push({ key: 'other', label: t('methods.other'), value: rest, color: 'var(--color-faint)' });
  const visible = parts.filter((p) => p.value > 0);
  const summary = visible.map((p) => `${p.label}: ${p.value}`).join(', ');
  return (
    <div>
      <div role="img" aria-label={summary} className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full">
        {visible.map((p) => (
          <span key={p.key} title={`${p.label}: ${p.value}`} className="h-full first:rounded-s-full last:rounded-e-full" style={{ width: `${(p.value / wins) * 100}%`, background: p.color }} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-4">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-sm" style={{ background: p.color }} aria-hidden />
            <span className="text-muted">{p.label}</span>
            <span className="ms-auto font-semibold text-ink tabular">
              {formatNumber(p.value, locale)}
              <span className="ms-1 font-normal text-faint">({formatNumber(Math.round((p.value / wins) * 100), locale)}%)</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
