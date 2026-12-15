import { useLocale } from 'next-intl';
import { formatNumber, formatPercent } from '@/lib/format';

/** One row of a meter list: name, a same-ramp bar (for percentages), and the figure. */
export function StatRow({ label, value, kind }: { label: string; value: number; kind: 'pct' | 'rate' }) {
  const locale = useLocale();
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 py-2 sm:grid-cols-[minmax(0,12rem)_1fr_auto]">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="order-3 col-span-2 sm:order-none sm:col-span-1">
        {kind === 'pct' ? (
          <span className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-3" aria-hidden>
            <span className="block h-full rounded-full bg-ink-2" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
          </span>
        ) : null}
      </dd>
      <dd className="text-end text-sm font-semibold text-ink tabular">{kind === 'pct' ? formatPercent(value, locale) : formatNumber(value, locale, 2)}</dd>
    </div>
  );
}
