'use client';
import { useState, useTransition } from 'react';
import { Bookmark, BookmarkCheck, Eye, EyeOff, Star } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/cn';

type Kind = 'fighter' | 'event' | 'fight' | 'watchlist';

const icons = {
  fighter: [Star, Star],
  event: [Bookmark, BookmarkCheck],
  fight: [Bookmark, BookmarkCheck],
  watchlist: [Eye, EyeOff],
} as const;

/** Optimistic toggle for favorites, saved items and the watchlist. */
export function ToggleButton({
  kind,
  id,
  initial,
  labelOn,
  labelOff,
  variant = 'button',
  className,
}: {
  kind: Kind;
  id: number;
  initial: boolean;
  labelOn: string;
  labelOff: string;
  variant?: 'button' | 'icon';
  className?: string;
}) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const [err, setErr] = useState(false);
  const router = useRouter();
  const [IconOff, IconOn] = icons[kind];
  const Icon = on ? IconOn : IconOff;

  const toggle = async () => {
    const next = !on;
    setOn(next);
    setErr(false);
    const url = kind === 'watchlist' ? '/api/me/watchlist' : '/api/me/favorites';
    const body = kind === 'watchlist' ? { fightId: id, on: next } : { entityType: kind, entityId: id, on: next };
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(String(r.status));
      start(() => router.refresh());
    } catch {
      setOn(!next);
      setErr(true);
    }
  };

  const label = on ? labelOn : labelOff;
  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={on}
        aria-label={label}
        title={label}
        className={cn('inline-flex size-8 items-center justify-center rounded-md transition-colors hover:bg-surface-3', on ? 'text-gold' : 'text-faint hover:text-ink', err && 'text-loss', className)}
      >
        <Icon className={cn('size-4', on && kind === 'fighter' && 'fill-current')} aria-hidden />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={on}
      className={cn(
        'inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors',
        on ? 'border-gold/40 bg-gold-soft text-gold' : 'border-line-strong text-ink-2 hover:border-muted hover:text-ink',
        err && 'border-loss text-loss',
        className,
      )}
    >
      <Icon className={cn('size-4', on && kind === 'fighter' && 'fill-current')} aria-hidden />
      {label}
    </button>
  );
}
