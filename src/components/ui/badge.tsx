import { cn } from '@/lib/cn';
import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'red' | 'green' | 'gold' | 'warn' | 'outline' | 'live' | 'loss' | 'info';

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-3 text-ink-2',
  red: 'bg-accent-soft text-accent-strong',
  green: 'bg-win-soft text-win',
  loss: 'bg-loss-soft text-loss',
  gold: 'bg-gold-soft text-gold',
  warn: 'bg-warn-soft text-warn',
  info: 'bg-surface-3 text-info',
  outline: 'border border-line-strong text-muted',
  live: 'bg-accent text-white',
};

export function Badge({ tone = 'neutral', children, className, title }: { tone?: BadgeTone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold leading-4 whitespace-nowrap', tones[tone], className)}
    >
      {tone === 'live' && <span aria-hidden className="size-1.5 rounded-full bg-white" />}
      {children}
    </span>
  );
}
