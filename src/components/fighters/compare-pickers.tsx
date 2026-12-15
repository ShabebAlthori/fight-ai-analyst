'use client';
import { useTranslations } from 'next-intl';
import { ArrowLeftRight } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';
import { FighterPicker, type PickedFighter } from './fighter-picker';

/** Two fighter pickers that keep the selection in the URL (?a=slug&b=slug), so comparisons are shareable. */
export function ComparePickers({ a, b, basePath = '/compare' }: { a: PickedFighter | null; b: PickedFighter | null; basePath?: string }) {
  const t = useTranslations('compare');
  const router = useRouter();
  const go = (x: PickedFighter | null, y: PickedFighter | null) => {
    const p = new URLSearchParams();
    if (x) p.set('a', x.slug);
    if (y) p.set('b', y.slug);
    const q = p.toString();
    router.push(q ? `${basePath}?${q}` : basePath);
  };
  return (
    <div className="grid items-center gap-3 md:grid-cols-[1fr_auto_1fr]">
      <FighterPicker label={t('pickA')} placeholder={t('pickA')} value={a} onPick={(f) => go(f, b)} onClear={() => go(null, b)} accent="var(--color-corner-a)" />
      <button
        type="button"
        onClick={() => go(b, a)}
        disabled={!a && !b}
        className="mx-auto inline-flex size-10 items-center justify-center rounded-full border border-line-strong text-muted hover:border-muted hover:text-ink disabled:opacity-40"
        aria-label={t('swap')}
        title={t('swap')}
      >
        <ArrowLeftRight className="size-4" aria-hidden />
      </button>
      <FighterPicker label={t('pickB')} placeholder={t('pickB')} value={b} onPick={(f) => go(a, f)} onClear={() => go(a, null)} accent="var(--color-corner-b)" />
    </div>
  );
}
