'use client';
import { useState, useTransition } from 'react';
import { Check } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/cn';

/** Multi-select of favorite divisions, saved to the visitor's preferences. */
export function DivisionPicker({ options, initial, savedLabel }: { options: { id: string; label: string }[]; initial: string[]; savedLabel: string }) {
  const [sel, setSel] = useState(new Set(initial));
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toggle = async (id: string) => {
    const next = new Set(sel);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSel(next);
    setSaved(false);
    const r = await fetch('/api/me/preferences', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ favoriteDivisions: [...next] }),
    });
    if (r.ok) {
      setSaved(true);
      start(() => router.refresh());
    } else setSel(sel);
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = sel.has(o.id);
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={on}
              disabled={pending}
              onClick={() => toggle(o.id)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors',
                on ? 'border-accent/60 bg-accent-soft text-ink' : 'border-line-strong text-ink-2 hover:border-muted hover:text-ink',
              )}
            >
              {on && <Check className="size-3.5 text-accent-strong" aria-hidden />}
              {o.label}
            </button>
          );
        })}
      </div>
      <p className="mt-2 h-4 text-xs text-win" aria-live="polite">
        {saved ? savedLabel : ''}
      </p>
    </div>
  );
}
