import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';

const TONE: Record<string, string> = {
  W: 'bg-win-soft text-win',
  L: 'bg-loss-soft text-loss',
  D: 'bg-surface-3 text-draw',
  NC: 'bg-surface-3 text-muted',
};

/** W / L / D / NC chip. The letter carries the meaning; color only reinforces it. */
export function ResultChip({ result, className }: { result: string | null; className?: string }) {
  const t = useTranslations('outcome');
  if (!result) return null;
  return (
    <span
      title={t(result as 'W')}
      className={cn('inline-flex h-6 min-w-6 items-center justify-center rounded px-1 text-[11px] font-bold tabular', TONE[result] ?? TONE.NC, className)}
    >
      <span aria-hidden>{result}</span>
      <span className="sr-only">{t(result as 'W')}</span>
    </span>
  );
}
