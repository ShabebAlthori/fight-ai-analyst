'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';
import { CalendarDays, Clock, Newspaper, PlayCircle, Search, Swords, User, X } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/cn';
import { formatShortDate } from '@/lib/format';

type Results = {
  fighters: { id: number; slug: string; fullName: string; nickname: string | null; headshotUrl: string | null; wins: number | null; losses: number | null; draws: number | null }[];
  events: { id: number; slug: string; name: string; startsAt: string; status: string }[];
  fights: { id: number; eventSlug: string; eventName: string; date: string; a: string; b: string; status: string }[];
  videos: { id: number; title: string; url: string; thumbnailUrl: string | null; publishedAt: string }[];
  news: { id: number; headline: string; url: string; publishedAt: string; sourceId: string }[];
};

const RECENT_KEY = 'ufchub:recent-searches';

export function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}
export function pushRecent(q: string) {
  const list = [q, ...readRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable */
  }
}

export function GlobalSearch({ className, autoFocus, initial = '' }: { className?: string; autoFocus?: boolean; initial?: string }) {
  const t = useTranslations('search');
  const locale = useLocale();
  const router = useRouter();
  const [q, setQ] = useState(initial);
  const [open, setOpen] = useState(false);
  const [res, setRes] = useState<Results | null>(null);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => setRecent(readRecent()), [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setRes(null);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(term)}&limit=5`, { signal: ctrl.signal });
        if (r.ok) setRes(await r.json());
      } catch {
        /* aborted or offline */
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);

  type Item = { key: string; label: string; sub?: string; icon: typeof User; go: () => void };
  const items: Item[] = [];
  if (res) {
    res.fighters.forEach((f) =>
      items.push({
        key: `f${f.id}`,
        label: f.fullName,
        sub: f.wins != null ? `${f.wins}-${f.losses}-${f.draws}` : (f.nickname ?? undefined),
        icon: User,
        go: () => router.push(`/fighters/${f.slug}`),
      }),
    );
    res.events.forEach((e) =>
      items.push({ key: `e${e.id}`, label: e.name, sub: formatShortDate(e.startsAt, locale), icon: CalendarDays, go: () => router.push(`/events/${e.slug}`) }),
    );
    res.fights.forEach((f) =>
      items.push({ key: `b${f.id}`, label: `${f.a} vs ${f.b}`, sub: f.eventName, icon: Swords, go: () => router.push(`/events/${f.eventSlug}#fight-${f.id}`) }),
    );
    res.videos.slice(0, 3).forEach((v) => items.push({ key: `v${v.id}`, label: v.title, icon: PlayCircle, go: () => router.push(`/videos?v=${v.id}`) }));
    res.news.slice(0, 3).forEach((n) => items.push({ key: `n${n.id}`, label: n.headline, icon: Newspaper, go: () => window.open(n.url, '_blank', 'noopener') }));
  }

  const submit = (term = q) => {
    const v = term.trim();
    if (v.length < 2) return;
    pushRecent(v);
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(v)}`);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(-1, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (active >= 0 && items[active]) {
        pushRecent(q.trim());
        setOpen(false);
        items[active].go();
      } else submit();
    } else if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  const showRecent = open && q.trim().length < 2 && recent.length > 0;
  const showResults = open && q.trim().length >= 2;

  return (
    <div ref={boxRef} className={cn('relative', className)}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
        <input
          ref={inputRef}
          type="search"
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={t('placeholder')}
          aria-label={t('title')}
          aria-expanded={showResults || showRecent}
          aria-controls={listId}
          aria-autocomplete="list"
          role="combobox"
          className="field h-10 ps-9 pe-9"
        />
        {q && (
          <button type="button" onClick={() => setQ('')} className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-1 text-faint hover:text-ink" aria-label="Clear">
            <X className="size-4" />
          </button>
        )}
      </form>

      {(showRecent || showResults) && (
        <div id={listId} role="listbox" className="absolute inset-x-0 top-full z-50 mt-1 max-h-[70vh] overflow-auto rounded-lg border border-line-strong bg-surface p-1 shadow-2xl shadow-black/60">
          {showRecent && (
            <div>
              <div className="flex items-center justify-between px-2 py-1.5 text-[11px] font-medium text-faint">
                <span>{t('recent')}</span>
                <button
                  type="button"
                  className="hover:text-ink"
                  onClick={() => {
                    localStorage.removeItem(RECENT_KEY);
                    setRecent([]);
                  }}
                >
                  {t('clearRecent')}
                </button>
              </div>
              {recent.map((r) => (
                <button key={r} type="button" onClick={() => { setQ(r); submit(r); }} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-start text-sm text-ink-2 hover:bg-surface-2">
                  <Clock className="size-3.5 text-faint" aria-hidden />
                  <span className="bidi-isolate truncate">{r}</span>
                </button>
              ))}
            </div>
          )}
          {showResults && (
            <>
              {loading && !res && <div className="px-3 py-3 text-xs text-muted">…</div>}
              {res && items.length === 0 && <div className="px-3 py-3 text-sm text-muted">{t('noResults', { q: q.trim() })}</div>}
              {items.map((it, i) => (
                <button
                  key={it.key}
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => {
                    pushRecent(q.trim());
                    setOpen(false);
                    it.go();
                  }}
                  className={cn('flex w-full items-center gap-2.5 rounded px-2 py-2 text-start text-sm', i === active ? 'bg-surface-2 text-ink' : 'text-ink-2')}
                >
                  <it.icon className="size-4 shrink-0 text-faint" aria-hidden />
                  <span className="bidi-isolate min-w-0 flex-1 truncate" dir="auto">{it.label}</span>
                  {it.sub && <span className="bidi-isolate shrink-0 text-xs text-faint tabular" dir="auto">{it.sub}</span>}
                </button>
              ))}
              {res && items.length > 0 && (
                <button type="button" onClick={() => submit()} className="mt-1 w-full rounded px-2 py-2 text-start text-xs font-medium text-accent-strong hover:bg-surface-2">
                  {t('resultsFor', { q: q.trim() })}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
