import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { buttonClass } from '@/components/ui/button';

export default function NotFound() {
  const t = useTranslations('errors');
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <p className="display text-6xl font-bold text-accent">404</p>
      <h1 className="display display-caps mt-3 text-2xl font-semibold">{t('notFoundTitle')}</h1>
      <p className="mt-2 max-w-md text-sm text-muted">{t('notFoundBody')}</p>
      <Link href="/" className={buttonClass('primary', 'md', 'mt-6')}>
        {t('goHome')}
      </Link>
    </div>
  );
}
