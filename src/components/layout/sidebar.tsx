import { getTranslations } from 'next-intl/server';
import { NAV_GROUPS } from './nav-items';
import { NavLink } from './nav-link';
import { Logo } from './logo';

export async function Sidebar({ unread }: { unread: number }) {
  const t = await getTranslations('nav');
  return (
    <aside className="fixed inset-y-0 start-0 z-30 hidden w-60 flex-col border-e border-line bg-bg lg:flex">
      <div className="flex h-16 items-center px-5">
        <Logo />
      </div>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-6">
        {NAV_GROUPS.map((g) => (
          <div key={g.key} className="mt-4 first:mt-1">
            <div className="px-3 pb-1.5 text-[11px] font-medium text-faint">{t(g.key)}</div>
            <div className="flex flex-col gap-0.5">
              {g.items.map((it) => (
                <NavLink key={it.key} href={it.href} icon={<it.icon className="size-4" aria-hidden />} label={t(it.key)} badge={it.key === 'notifications' ? unread : undefined} />
              ))}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}
