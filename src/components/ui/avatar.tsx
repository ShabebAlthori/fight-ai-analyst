import { cn } from '@/lib/cn';

/** Fighter headshot hot-linked from the source CDN, with an initials fallback. */
export function FighterAvatar({
  name,
  src,
  size = 40,
  className,
  ring,
}: {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
  ring?: 'gold' | 'red' | null;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-end justify-center overflow-hidden rounded-full bg-surface-3',
        ring === 'gold' && 'ring-2 ring-gold',
        ring === 'red' && 'ring-2 ring-accent',
        className,
      )}
      style={{ width: size, height: size }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover object-top" />
      ) : (
        <span className="self-center text-[0.7em] font-semibold text-muted" style={{ fontSize: Math.max(10, size * 0.34) }} aria-hidden>
          {initials}
        </span>
      )}
    </span>
  );
}

export function Flag({ src, label, className }: { src?: string | null; label?: string | null; className?: string }) {
  if (!src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={label ?? ''} title={label ?? undefined} loading="lazy" referrerPolicy="no-referrer" className={cn('inline-block h-3 w-[18px] rounded-[2px] object-cover', className)} />
  );
}
