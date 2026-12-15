import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { FighterAvatar, Flag } from '@/components/ui/avatar';
import { divisionName } from '@/lib/labels';
import { countryName } from '@/lib/countries';
import { cn } from '@/lib/cn';
import type { ReactNode } from 'react';

export type FighterCardData = {
  id: number;
  slug: string;
  fullName: string;
  nickname: string | null;
  headshotUrl: string | null;
  flagUrl: string | null;
  country: string | null;
  countryCode: string | null;
  weightDivisionId: string | null;
  wins?: number | null;
  losses?: number | null;
  draws?: number | null;
};

export function FighterCard({ f, badge, className }: { f: FighterCardData; badge?: ReactNode; className?: string }) {
  const locale = useLocale();
  const country = countryName(f.countryCode, f.country, locale);
  return (
    <Link href={`/fighters/${f.slug}`} className={cn('card group flex items-center gap-3 p-3 transition-colors hover:border-line-strong hover:bg-surface-2', className)}>
      <FighterAvatar name={f.fullName} src={f.headshotUrl} size={52} />
      <div className="min-w-0 flex-1">
        <div className="bidi-isolate truncate text-sm font-semibold text-ink group-hover:text-accent-strong">
          <bdi>{f.fullName}</bdi>
        </div>
        {f.nickname && (
          <div className="truncate text-xs text-muted">
            <bdi>“{f.nickname}”</bdi>
          </div>
        )}
        <div className="mt-1 flex items-center gap-1.5 text-xs text-faint">
          <Flag src={f.flagUrl} label={country} />
          {f.wins != null && (
            <span className="font-medium text-ink-2 tabular" dir="ltr">
              {f.wins}-{f.losses}-{f.draws}
            </span>
          )}
          <span className="truncate">{divisionName(f.weightDivisionId, locale)}</span>
        </div>
      </div>
      {badge}
    </Link>
  );
}
