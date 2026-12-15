import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { Flag } from '@/components/ui/avatar';
import { countryName } from '@/lib/countries';
import { cn } from '@/lib/cn';
import type { FighterSide } from './fight-row';

function Portrait({ f, record, align }: { f: NonNullable<FighterSide>; record: string | null; align: 'start' | 'end' }) {
  const locale = useLocale();
  const country = countryName(f.countryCode, f.country, locale);
  return (
    <Link href={`/fighters/${f.slug}`} className={cn('group flex min-w-0 flex-col', align === 'end' ? 'items-end text-end' : 'items-start text-start')}>
      <div className="relative h-32 w-32 overflow-hidden sm:h-44 sm:w-44 md:h-52 md:w-52">
        {f.headshotUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={f.headshotUrl}
            alt={f.fullName}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-full bg-surface-3 display text-4xl text-muted">
            {f.fullName
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')}
          </div>
        )}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-surface to-transparent" aria-hidden />
      </div>
      <span className="display display-caps mt-2 max-w-full truncate text-lg font-bold leading-tight text-ink group-hover:text-accent-strong sm:text-2xl" dir="ltr">
        {f.fullName}
      </span>
      <span className={cn('mt-1 flex items-center gap-1.5 text-xs text-muted', align === 'end' && 'flex-row-reverse')}>
        <Flag src={f.flagUrl} label={country} />
        {record && (
          <span className="tabular text-ink-2" dir="ltr">
            {record}
          </span>
        )}
        {country && <span className="hidden sm:inline">{country}</span>}
      </span>
    </Link>
  );
}

/** Main-event face-off: two fighter portraits facing each other. */
export function FaceOff({ a, b, recordA, recordB }: { a: FighterSide; b: FighterSide; recordA: string | null; recordB: string | null }) {
  const t = useTranslations('common');
  if (!a || !b) return null;
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      <Portrait f={a} record={recordA} align="start" />
      <span className="display text-2xl font-bold text-accent sm:text-4xl" aria-label={t('vs')}>
        VS
      </span>
      <Portrait f={b} record={recordB} align="end" />
    </div>
  );
}
