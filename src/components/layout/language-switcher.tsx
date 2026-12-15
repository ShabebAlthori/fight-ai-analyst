'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { Languages } from 'lucide-react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/cn';

export function LanguageSwitcher({ className, compact }: { className?: string; compact?: boolean }) {
  const t = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const next = locale === 'ar' ? 'en' : 'ar';

  const onClick = () => {
    const qs = params.toString();
    start(() => {
      router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { locale: next });
    });
    // Remember the choice on the profile as well (best effort; the locale cookie is set by the router).
    fetch('/api/me/preferences', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ locale: next }),
    }).catch(() => {});
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      lang={next}
      aria-label={`${t('language')}: ${t('switchTo')}`}
      className={cn(
        'inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm text-ink-2 transition-colors hover:border-line-strong hover:text-ink disabled:opacity-60',
        className,
      )}
    >
      <Languages className="size-4" aria-hidden />
      {!compact && <span className={cn('hidden sm:inline', next === 'ar' && 'font-[family-name:var(--font-arabic)]')}>{t('switchTo')}</span>}
    </button>
  );
}
