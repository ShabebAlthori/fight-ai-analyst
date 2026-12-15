import { useLocale, useTranslations } from 'next-intl';
import { MapPin } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { FighterAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from './status-badge';
import { formatDate, formatTime, riyadhParts } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { FightLike } from './fight-row';

export type EventLike = {
  id: number;
  slug: string;
  name: string;
  startsAt: Date;
  status: string;
  detailLevel: string;
  venue: { name: string; city: string | null; state: string | null; country: string | null } | null;
  fights: FightLike[];
};

function venueLine(v: EventLike['venue']) {
  if (!v) return null;
  return [v.name, v.city, v.country].filter(Boolean).join(', ');
}

/** Compact event card for listings: date block, title, venue, headline bout. */
export function EventCard({ event, className }: { event: EventLike; className?: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const main = event.fights.find((f) => f.isMainEvent) ?? event.fights[0];
  const active = event.fights.filter((f) => f.status !== 'cancelled' && f.status !== 'postponed');
  const titles = active.filter((f) => f.isTitleFight).length;
  const { day } = riyadhParts(event.startsAt);
  const month = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-US', { month: 'short', timeZone: 'Asia/Riyadh' }).format(event.startsAt);
  return (
    <Link
      href={`/events/${event.slug}`}
      className={cn('card group flex gap-4 p-4 transition-colors hover:border-line-strong hover:bg-surface-2', className)}
    >
      <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-md border border-line bg-bg py-2">
        <span className="text-[11px] font-medium text-accent-strong">{month}</span>
        <span className="display text-2xl font-bold leading-none tabular">{day}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {event.status !== 'scheduled' && <StatusBadge status={event.status} />}
          {titles > 0 && <Badge tone="gold">{t('common.titleFight')}</Badge>}
        </div>
        <h3 className="bidi-isolate mt-1 truncate text-[15px] font-semibold text-ink group-hover:text-accent-strong">
          <bdi>{event.name}</bdi>
        </h3>
        <p className="mt-0.5 text-xs text-muted tabular">
          {formatDate(event.startsAt, locale)} · {formatTime(event.startsAt, locale)} <span className="text-faint">({t('common.ksaTime')})</span>
        </p>
        {venueLine(event.venue) && (
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-faint">
            <MapPin className="size-3 shrink-0" aria-hidden />
            <span className="truncate" dir="ltr">{venueLine(event.venue)}</span>
          </p>
        )}
        {main?.fighterA && main?.fighterB && (
          <div className="mt-3 flex items-center gap-2">
            <FighterAvatar name={main.fighterA.fullName} src={main.fighterA.headshotUrl} size={26} />
            <FighterAvatar name={main.fighterB.fullName} src={main.fighterB.headshotUrl} size={26} className="-ms-3 ring-2 ring-surface" />
            <span className="truncate text-xs text-ink-2" dir="ltr">
              {main.fighterA.fullName} vs {main.fighterB.fullName}
            </span>
          </div>
        )}
        <p className="mt-2 text-[11px] text-faint">{t('events.fights', { count: active.length })}</p>
      </div>
    </Link>
  );
}
