import { getTranslations } from 'next-intl/server';
import { Bell, Search } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { GlobalSearch } from './global-search';
import { LanguageSwitcher } from './language-switcher';
import { Logo } from './logo';

export async function TopBar({ unread }: { unread: number }) {
  const t = await getTranslations('nav');
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur supports-[backdrop-filter]:bg-bg/75">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 md:h-16 md:px-6">
        <div className="lg:hidden">
          <Logo />
        </div>
        <GlobalSearch className="hidden w-full max-w-xl md:block" />
        <div className="ms-auto flex items-center gap-2">
          <Link href="/search" className="inline-flex size-9 items-center justify-center rounded-md text-ink-2 hover:bg-surface-2 hover:text-ink md:hidden" aria-label={t('search')}>
            <Search className="size-5" />
          </Link>
          <Link
            href="/notifications"
            className="relative inline-flex size-9 items-center justify-center rounded-md text-ink-2 hover:bg-surface-2 hover:text-ink"
            aria-label={unread ? `${t('notifications')} (${unread})` : t('notifications')}
          >
            <Bell className="size-5" />
            {unread > 0 && <span className="absolute end-1.5 top-1.5 size-2 rounded-full bg-accent ring-2 ring-bg" />}
          </Link>
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}
