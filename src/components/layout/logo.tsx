import { Link } from '@/i18n/navigation';

/** Wordmark: an original octagon mark plus the product name (no third-party logos). */
export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="UFC HUB">
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
        <path d="M11 2h10l9 9v10l-9 9H11l-9-9V11z" fill="none" stroke="var(--color-accent)" strokeWidth="2.5" />
        <path d="M12 10v8a4 4 0 0 0 8 0v-8" fill="none" stroke="var(--color-ink)" strokeWidth="2.5" strokeLinecap="square" />
      </svg>
      <span className="display whitespace-nowrap text-[17px] font-bold uppercase leading-none tracking-[0.06em] text-ink" dir="ltr">
        UFC<span className="text-accent"> </span>HUB
      </span>
    </Link>
  );
}
