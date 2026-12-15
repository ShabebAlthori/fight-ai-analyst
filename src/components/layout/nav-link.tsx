'use client';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/cn';
import type { ReactNode } from 'react';

export function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

/** `icon` is a rendered element (components cannot cross the server/client boundary). */
export function NavLink({ href, icon, label, badge }: { href: string; icon: ReactNode; label: string; badge?: number }) {
  const pathname = usePathname();
  const active = isActive(pathname, href);
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex h-9 items-center gap-3 rounded-md px-3 text-sm transition-colors',
        active ? 'bg-surface-2 text-ink' : 'text-muted hover:bg-surface hover:text-ink',
      )}
    >
      {active && <span aria-hidden className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-accent" />}
      <span className={cn('flex shrink-0', active ? 'text-accent-strong' : 'text-faint group-hover:text-ink-2')}>{icon}</span>
      <span className="truncate">{label}</span>
      {badge ? (
        <span className="ms-auto rounded bg-accent px-1.5 text-[10px] font-bold leading-4 text-white tabular">{badge > 99 ? '99+' : badge}</span>
      ) : null}
    </Link>
  );
}
