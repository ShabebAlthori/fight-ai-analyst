import { useTranslations } from 'next-intl';
import { CalendarPlus, Download } from 'lucide-react';
import { buttonClass } from '@/components/ui/button';

export function CalendarButtons({ googleUrl, icsUrl }: { googleUrl: string; icsUrl: string }) {
  const t = useTranslations('events');
  return (
    <>
      <a href={googleUrl} target="_blank" rel="noopener noreferrer" className={buttonClass('outline', 'md')}>
        <CalendarPlus className="size-4" aria-hidden />
        {t('googleCalendar')}
      </a>
      <a href={icsUrl} className={buttonClass('outline', 'md')} download>
        <Download className="size-4" aria-hidden />
        {t('downloadIcs')}
      </a>
    </>
  );
}
