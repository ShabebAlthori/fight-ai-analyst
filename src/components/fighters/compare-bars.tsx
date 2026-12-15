'use client';
import { useState } from 'react';
import { cn } from '@/lib/cn';

export type CompareRow = {
  key: string;
  label: string;
  a: number | null;
  b: number | null;
  aText: string;
  bText: string;
  scale: number;
  edge: 'a' | 'b' | null;
  /** Fixed scale (e.g. 0–100%) stays meaningful when one side is missing; relative scales do not. */
  fixed?: boolean;
};

/**
 * Paired bars growing out from a shared center baseline: fighter A toward the start side,
 * fighter B toward the end side. Each row has its own scale; the figures are always printed,
 * the hover/focus readout only repeats them.
 */
export function CompareBars({ rows, nameA, nameB, edgeLabel, missingNote }: { rows: CompareRow[]; nameA: string; nameB: string; edgeLabel: string; missingNote: string }) {
  const [active, setActive] = useState<string | null>(null);
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-4 text-xs text-muted" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: 'var(--color-corner-a)' }} />
          <bdi className="text-ink-2">{nameA}</bdi>
        </span>
        <span className="flex items-center gap-1.5">
          <bdi className="text-ink-2">{nameB}</bdi>
          <span className="size-2.5 rounded-sm" style={{ background: 'var(--color-corner-b)' }} />
        </span>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const pa = r.a != null ? Math.max(2, (r.a / r.scale) * 100) : 0;
          const pb = r.b != null ? Math.max(2, (r.b / r.scale) * 100) : 0;
          const on = active === r.key;
          const drawBars = r.fixed || (r.a != null && r.b != null);
          const edgeName = r.edge === 'a' ? nameA : r.edge === 'b' ? nameB : null;
          return (
            <li
              key={r.key}
              tabIndex={0}
              onPointerEnter={() => setActive(r.key)}
              onPointerLeave={() => setActive((k) => (k === r.key ? null : k))}
              onFocus={() => setActive(r.key)}
              onBlur={() => setActive((k) => (k === r.key ? null : k))}
              aria-label={`${r.label}: ${nameA} ${r.aText}, ${nameB} ${r.bText}${edgeName ? `. ${edgeLabel}: ${edgeName}` : ''}`}
              className={cn('relative py-2.5 outline-none transition-colors focus-visible:bg-surface-2', on && 'bg-surface-2/60')}
            >
              <div className="mb-1.5 text-center text-xs text-muted">{r.label}</div>
              <div className="grid grid-cols-[3.5rem_1fr_1fr_3.5rem] items-center gap-2" aria-hidden>
                <span className={cn('text-start text-sm tabular', r.edge === 'a' ? 'font-bold text-ink' : 'text-ink-2')}>{r.aText}</span>
                <span className="flex h-2.5 justify-end">
                  {drawBars && r.a != null && (
                    <span className="h-full rounded-s" style={{ width: `${pa}%`, background: 'var(--color-corner-a)', opacity: on || !active ? 1 : 0.55 }} />
                  )}
                </span>
                <span className="flex h-2.5 justify-start border-s border-line-strong">
                  {drawBars && r.b != null && (
                    <span className="h-full rounded-e" style={{ width: `${pb}%`, background: 'var(--color-corner-b)', opacity: on || !active ? 1 : 0.55 }} />
                  )}
                </span>
                <span className={cn('text-end text-sm tabular', r.edge === 'b' ? 'font-bold text-ink' : 'text-ink-2')}>{r.bText}</span>
              </div>
              {on && (
                <div role="tooltip" className="pointer-events-none absolute start-1/2 top-0 z-10 -translate-x-1/2 -translate-y-full rounded-md border border-line-strong bg-surface-3 px-2.5 py-1.5 text-xs shadow-lg rtl:translate-x-1/2">
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <span className="h-0.5 w-3 rounded" style={{ background: 'var(--color-corner-a)' }} />
                    <span className="font-semibold text-ink tabular">{r.aText}</span>
                    <bdi className="text-muted">{nameA}</bdi>
                  </div>
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <span className="h-0.5 w-3 rounded" style={{ background: 'var(--color-corner-b)' }} />
                    <span className="font-semibold text-ink tabular">{r.bText}</span>
                    <bdi className="text-muted">{nameB}</bdi>
                  </div>
                  {r.a == null || r.b == null ? <div className="mt-1 text-faint">{missingNote}</div> : null}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
