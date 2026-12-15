'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/cn';

export type PickedFighter = { id: number; slug: string; fullName: string; headshotUrl: string | null; wins?: number | null; losses?: number | null; draws?: number | null };

/** Accessible fighter combobox backed by /api/fighters/search. */
export function FighterPicker({
  label,
  placeholder,
  value,
  onPick,
  onClear,
  accent,
}: {
  label: string;
  placeholder: string;
  value: PickedFighter | null;
  onPick: (f: PickedFighter) => void;
  onClear?: () => void;
  accent?: string;
}) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<PickedFighter[]>([]);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const id = useId();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) {
      setItems([]);
      return;
    }
    const ctrl = new AbortController();
    const tm = setTimeout(async () => {
      try {
        const r = await fetch(`/api/fighters/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (r.ok) {
          setItems((await r.json()).items);
          setHi(0);
          setOpen(true);
        }
      } catch {
        /* aborted */
      }
    }, 180);
    return () => {
      clearTimeout(tm);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const pick = (f: PickedFighter) => {
    onPick(f);
    setQ('');
    setOpen(false);
  };

  if (value) {
    return (
      <div className="flex h-14 items-center gap-3 rounded-lg border border-line-strong bg-surface px-3">
        {accent && <span className="h-8 w-1 rounded-full" style={{ background: accent }} aria-hidden />}
        {value.headshotUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value.headshotUrl} alt="" referrerPolicy="no-referrer" className="size-9 rounded-full bg-surface-3 object-cover object-top" />
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-faint">{label}</div>
          <div className="truncate text-sm font-semibold text-ink">
            <bdi>{value.fullName}</bdi>
          </div>
        </div>
        {onClear && (
          <button type="button" onClick={onClear} className="inline-flex size-8 items-center justify-center rounded-md text-faint hover:bg-surface-3 hover:text-ink" aria-label={`${label}: ×`}>
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
    );
  }

  return (
    <div ref={box} className="relative">
      <label htmlFor={`${id}-input`} className="sr-only">
        {label}
      </label>
      <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
      <input
        id={`${id}-input`}
        role="combobox"
        aria-expanded={open && items.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && items[hi] ? `${id}-o${hi}` : undefined}
        autoComplete="off"
        value={q}
        placeholder={placeholder}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => items.length && setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHi((h) => Math.min(h + 1, items.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHi((h) => Math.max(h - 1, 0));
          } else if (e.key === 'Enter' && items[hi]) {
            e.preventDefault();
            pick(items[hi]);
          } else if (e.key === 'Escape') setOpen(false);
        }}
        className="field h-14 ps-9"
        style={accent ? { borderInlineStartColor: accent, borderInlineStartWidth: 3 } : undefined}
      />
      {open && items.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-lg border border-line-strong bg-surface-2 p-1 shadow-xl">
          {items.map((f, i) => (
            <li
              key={f.id}
              id={`${id}-o${i}`}
              role="option"
              aria-selected={i === hi}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(f);
              }}
              onMouseEnter={() => setHi(i)}
              className={cn('flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm', i === hi ? 'bg-surface-3 text-ink' : 'text-ink-2')}
            >
              {f.headshotUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f.headshotUrl} alt="" referrerPolicy="no-referrer" className="size-7 rounded-full bg-surface-3 object-cover object-top" />
              ) : (
                <span className="size-7 rounded-full bg-surface-3" />
              )}
              <bdi className="flex-1 truncate">{f.fullName}</bdi>
              {f.wins != null && (
                <span className="text-xs text-faint tabular" dir="ltr">
                  {f.wins}-{f.losses}-{f.draws}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
