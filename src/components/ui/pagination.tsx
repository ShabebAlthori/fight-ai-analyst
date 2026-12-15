import { useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { buttonClass } from './button';

export function Pagination({ page, total, pageSize, basePath, params }: { page: number; total: number; pageSize: number; basePath: string; params: Record<string, string | undefined> }) {
  const t = useTranslations('common');
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const href = (p: number) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v && k !== 'page' && q.set(k, v));
    if (p > 1) q.set('page', String(p));
    const s = q.toString();
    return `${basePath}${s ? `?${s}` : ''}`;
  };
  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center justify-between gap-3">
      {page > 1 ? (
        <Link href={href(page - 1)} className={buttonClass('outline', 'sm')}>
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
          {t('previous')}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-xs text-muted tabular">{t('page', { page, total: pages })}</span>
      {page < pages ? (
        <Link href={href(page + 1)} className={buttonClass('outline', 'sm')}>
          {t('next')}
          <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
