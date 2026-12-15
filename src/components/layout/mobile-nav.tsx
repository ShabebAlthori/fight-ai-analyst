'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/cn';
import { MOBILE_TABS, NAV_GROUPS } from './nav-items';
import { isActive } from './nav-link';

export function MobileNav({ unread }: { unread: number }) {
  const t = useTranslations('nav');
  const tc = useTranslations('common');
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const moreActive = !MOBILE_TABS.some((tab) => isActive(pathname, tab.href));

  return (
    <>
      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <ul className="grid grid-cols-5">
          {MOBILE_TABS.map((tab) => {
            const active = isActive(pathname, tab.href);
            return (
              <li key={tab.key}>
                <Link
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn('flex h-14 flex-col items-center justify-center gap-1 text-[10px] font-medium', active ? 'text-ink' : 'text-faint')}
                >
                  <tab.icon className={cn('size-5', active && 'text-accent-strong')} aria-hidden />
                  {t(tab.key)}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              aria-controls="mobile-more"
              className={cn('relative flex h-14 w-full flex-col items-center justify-center gap-1 text-[10px] font-medium', moreActive ? 'text-ink' : 'text-faint')}
            >
              <Menu className={cn('size-5', moreActive && 'text-accent-strong')} aria-hidden />
              {tc('more')}
              {unread > 0 && <span className="absolute end-[30%] top-2.5 size-2 rounded-full bg-accent" />}
            </button>
          </li>
        </ul>
      </nav>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" id="mobile-more" aria-label={tc('menu')}>
          <button type="button" aria-label={tc('close')} className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-line-strong bg-surface pb-[calc(env(safe-area-inset-bottom)+1rem)]">
            <div className="sticky top-0 flex items-center justify-between border-b border-line bg-surface px-5 py-3">
              <span className="display display-caps text-base font-semibold">{tc('menu')}</span>
              <button type="button" onClick={() => setOpen(false)} className="rounded p-1.5 text-muted hover:text-ink" aria-label={tc('close')}>
                <X className="size-5" />
              </button>
            </div>
            {NAV_GROUPS.map((g) => (
              <div key={g.key} className="px-3 pt-3">
                <div className="px-2 pb-1 text-[11px] font-medium text-faint">{t(g.key)}</div>
                <div className="grid grid-cols-2 gap-1">
                  {g.items.map((it) => {
                    const active = isActive(pathname, it.href);
                    return (
                      <Link
                        key={it.key}
                        href={it.href}
                        className={cn('flex h-11 items-center gap-2.5 rounded-md px-3 text-sm', active ? 'bg-surface-3 text-ink' : 'text-ink-2 hover:bg-surface-2')}
                      >
                        <it.icon className={cn('size-4', active ? 'text-accent-strong' : 'text-faint')} aria-hidden />
                        <span className="truncate">{t(it.key)}</span>
                        {it.key === 'notifications' && unread > 0 && (
                          <span className="ms-auto rounded bg-accent px-1.5 text-[10px] font-bold text-white tabular">{unread}</span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
