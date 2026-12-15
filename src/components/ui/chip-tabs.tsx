import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/cn';

/** Link-based filter chips (works without JavaScript, keeps state in the URL). */
export function ChipTabs({ items, active, label }: { items: { key: string; label: string; href: string; count?: number }[]; active: string; label: string }) {
  return (
    <nav aria-label={label} className="scrollbar-none -mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          aria-current={active === it.key ? 'page' : undefined}
          className={cn(
            'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors',
            active === it.key ? 'border-ink bg-ink text-bg' : 'border-line-strong text-ink-2 hover:border-muted hover:text-ink',
          )}
        >
          {it.label}
          {it.count != null && <span className={cn('tabular', active === it.key ? 'text-bg/60' : 'text-faint')}>{it.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
