import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CalendarDays, ExternalLink, Newspaper, PlayCircle, Search, Swords } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { globalSearch } from '@/lib/data/search';
import { sourceNames } from '@/lib/data/media';
import { formatShortDate } from '@/lib/format';
import { divisionName } from '@/lib/labels';
import { PageHeader, SectionHeader, EmptyState } from '@/components/ui/section';
import { FighterAvatar } from '@/components/ui/avatar';
import { StatusBadge } from '@/components/events/status-badge';
import { buttonClass } from '@/components/ui/button';

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string }> }) {
  const { locale } = await params;
  const { q } = await searchParams;
  const t = await getTranslations({ locale, namespace: 'search' });
  return { title: q ? t('resultsFor', { q: q.slice(0, 60) }) : t('title'), robots: { index: false } };
}

export default async function SearchPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const q = ((await searchParams).q ?? '').slice(0, 80).trim();
  const [res, names] = await Promise.all([globalSearch(q, 12), sourceNames()]);
  const count = res.fighters.length + res.events.length + res.fights.length + res.videos.length + res.news.length;

  return (
    <div>
      <PageHeader title={q ? t('search.resultsFor', { q }) : t('search.title')} />
      <form role="search" className="mb-8 flex max-w-2xl gap-2">
        <label className="relative flex-1">
          <span className="sr-only">{t('search.placeholder')}</span>
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <input name="q" defaultValue={q} placeholder={t('search.placeholder')} className="field h-11 ps-9" autoFocus={!q} autoComplete="off" enterKeyHint="search" />
        </label>
        <button type="submit" className={buttonClass('primary', 'md', 'h-11')}>
          {t('common.search')}
        </button>
      </form>

      {q.length < 2 ? (
        <EmptyState title={t('search.minChars')} />
      ) : count === 0 ? (
        <EmptyState title={t('search.noResults', { q })} body={t('search.tryAgain')} />
      ) : (
        <div className="grid gap-10 lg:grid-cols-2">
          {res.fighters.length > 0 && (
            <section aria-labelledby="s-f">
              <SectionHeader title={<span id="s-f">{t('search.fighters')}</span>} />
              <ul className="card divide-y divide-line">
                {res.fighters.map((f) => (
                  <li key={f.id}>
                    <Link href={`/fighters/${f.slug}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                      <FighterAvatar name={f.fullName} src={f.headshotUrl} size={36} />
                      <span className="min-w-0 flex-1">
                        <bdi className="block truncate text-sm font-medium text-ink">{f.fullName}</bdi>
                        <span className="text-xs text-muted">
                          {f.wins != null && (
                            <span className="tabular" dir="ltr">
                              {f.wins}-{f.losses}-{f.draws}
                            </span>
                          )}{' '}
                          {divisionName(f.weightDivisionId, locale)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {res.events.length > 0 && (
            <section aria-labelledby="s-e">
              <SectionHeader title={<span id="s-e">{t('search.events')}</span>} />
              <ul className="card divide-y divide-line">
                {res.events.map((e) => (
                  <li key={e.id}>
                    <Link href={`/events/${e.slug}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                      <CalendarDays className="size-4 shrink-0 text-faint" aria-hidden />
                      <bdi className="min-w-0 flex-1 truncate text-sm text-ink">{e.name}</bdi>
                      {e.status !== 'scheduled' && e.status !== 'completed' && <StatusBadge status={e.status} />}
                      <span className="text-xs text-muted tabular">{formatShortDate(e.startsAt, locale)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {res.fights.length > 0 && (
            <section aria-labelledby="s-b">
              <SectionHeader title={<span id="s-b">{t('search.fights')}</span>} />
              <ul className="card divide-y divide-line">
                {res.fights.map((f) => (
                  <li key={f.id}>
                    <Link href={`/events/${f.eventSlug}#fight-${f.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                      <Swords className="size-4 shrink-0 text-faint" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <bdi className="block truncate text-sm text-ink">
                          {f.a} vs {f.b}
                        </bdi>
                        <bdi className="block truncate text-xs text-muted">{f.eventName}</bdi>
                      </span>
                      <span className="text-xs text-muted tabular">{formatShortDate(f.date, locale)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {res.videos.length > 0 && (
            <section aria-labelledby="s-v">
              <SectionHeader title={<span id="s-v">{t('search.videos')}</span>} />
              <ul className="card divide-y divide-line">
                {res.videos.map((v) => (
                  <li key={v.id}>
                    <Link href={`/videos?v=${v.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                      <PlayCircle className="size-4 shrink-0 text-faint" aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-sm text-ink" dir="auto">
                        {v.title}
                      </span>
                      <span className="text-xs text-muted tabular">{formatShortDate(v.publishedAt, locale)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {res.news.length > 0 && (
            <section aria-labelledby="s-n">
              <SectionHeader title={<span id="s-n">{t('search.news')}</span>} />
              <ul className="card divide-y divide-line">
                {res.news.map((n) => (
                  <li key={n.id}>
                    <a href={n.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                      <Newspaper className="size-4 shrink-0 text-faint" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <bdi className="block truncate text-sm text-ink">{n.headline}</bdi>
                        <span className="text-xs text-muted">{names[n.sourceId] ?? n.sourceId}</span>
                      </span>
                      <ExternalLink className="size-3.5 text-faint" aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
