import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CheckCircle2, ExternalLink, ShieldCheck, TriangleAlert } from 'lucide-react';
import { coverageCounts, listSources, recentSyncRuns } from '@/lib/data/sources';
import { formatDateTime, formatNumber, formatRelative } from '@/lib/format';
import { features } from '@/lib/env';
import { PageHeader, SectionHeader } from '@/components/ui/section';
import { Badge } from '@/components/ui/badge';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'sources' });
  return { title: t('title'), description: t('subtitle') };
}

export default async function SourcesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const [sources, runs, cov] = await Promise.all([listSources(), recentSyncRuns(25), coverageCounts()]);

  return (
    <div>
      <PageHeader title={t('sources.title')} subtitle={t('sources.subtitle')} />

      <section aria-labelledby="h-principles" className="card mb-8 p-4 md:p-5">
        <h2 id="h-principles" className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
          <ShieldCheck className="size-4 text-win" aria-hidden />
          {t('sources.principles')}
        </h2>
        <ul className="grid gap-2 text-sm text-ink-2 md:grid-cols-2">
          {(['principle1', 'principle2', 'principle3', 'principle4'] as const).map((k) => (
            <li key={k} className="flex gap-2">
              <span className="mt-2 size-1 shrink-0 rounded-full bg-accent" aria-hidden />
              {t(`sources.${k}`)}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted">
          {t('sources.coverage')}: {t('sources.eventsCount', { count: formatNumber(cov.events, locale) })} · {t('sources.fightersCount', { count: formatNumber(cov.fighters, locale) })} ·{' '}
          {t('sources.resultsCount', { count: formatNumber(cov.results, locale) })}
        </p>
      </section>

      <div className="mb-10 grid gap-3 md:grid-cols-2">
        {sources.map((s) => {
          const failing = Boolean(s.lastError && (!s.lastSuccessAt || (s.lastAttemptAt && s.lastAttemptAt > s.lastSuccessAt)));
          return (
            <article key={s.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-ink">{s.name}</h3>
                  <a href={s.homepage} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink" dir="ltr">
                    {s.homepage.replace(/^https?:\/\//, '')}
                    <ExternalLink className="size-3" aria-hidden />
                  </a>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {s.id === 'youtube' && !features.youtubeApi() ? (
                    <Badge tone="outline">{t('sources.notConfigured')}</Badge>
                  ) : failing ? (
                    <Badge tone="warn">
                      <TriangleAlert className="size-3" aria-hidden />
                      {t('freshness.stale')}
                    </Badge>
                  ) : s.lastSuccessAt ? (
                    <Badge tone="green">
                      <CheckCircle2 className="size-3" aria-hidden />
                      {t('freshness.fresh')}
                    </Badge>
                  ) : (
                    <Badge tone="outline">{t('freshness.never')}</Badge>
                  )}
                  <Badge tone="neutral">{s.isOfficial ? t('sources.officialSource') : t('sources.mediaSource')}</Badge>
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <dt className="text-faint">{t('sources.lastSuccess')}</dt>
                  <dd className="text-ink-2">{s.lastSuccessAt ? formatRelative(s.lastSuccessAt, locale) : '—'}</dd>
                </div>
                <div>
                  <dt className="text-faint">{t('sources.lastAttempt')}</dt>
                  <dd className="text-ink-2">{s.lastAttemptAt ? formatRelative(s.lastAttemptAt, locale) : '—'}</dd>
                </div>
                {failing && s.lastError && (
                  <div className="col-span-2">
                    <dt className="text-faint">{t('sources.lastError')}</dt>
                    <dd className="break-words font-mono text-[11px] text-warn" dir="ltr">
                      {s.lastError.slice(0, 240)}
                    </dd>
                  </div>
                )}
                {s.licenseNote && (
                  <div className="col-span-2">
                    <dt className="text-faint">{t('sources.license')}</dt>
                    <dd className="text-muted" lang="en">
                      <bdi>{s.licenseNote}</bdi>
                    </dd>
                  </div>
                )}
              </dl>
            </article>
          );
        })}
      </div>

      <section aria-labelledby="h-runs">
        <SectionHeader title={<span id="h-runs">{t('sources.recentRuns')}</span>} />
        <div className="card overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th scope="col" className="px-4 py-2.5 text-start font-medium">{t('sources.started')}</th>
                <th scope="col" className="px-3 py-2.5 text-start font-medium">{t('sources.job')}</th>
                <th scope="col" className="px-3 py-2.5 text-start font-medium">{t('common.source')}</th>
                <th scope="col" className="px-3 py-2.5 text-start font-medium">{t('sources.status')}</th>
                <th scope="col" className="px-4 py-2.5 text-end font-medium">{t('sources.items')}</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className="border-b border-line/70 last:border-0">
                  <td className="whitespace-nowrap px-4 py-2 text-muted tabular">{formatDateTime(r.startedAt, locale)}</td>
                  <td className="px-3 py-2 font-mono text-ink-2" dir="ltr">
                    {r.job}
                  </td>
                  <td className="px-3 py-2 text-ink-2">{r.sourceId}</td>
                  <td className="px-3 py-2">
                    <Badge tone={r.status === 'success' ? 'green' : r.status === 'error' ? 'warn' : 'outline'}>
                      {['success', 'error', 'running', 'partial'].includes(r.status) ? t(`sources.runStatus.${r.status}` as 'sources.runStatus.success') : r.status}
                    </Badge>
                    {r.message && r.status !== 'success' && (
                      <span className="mt-0.5 block max-w-md truncate font-mono text-[10px] text-faint" dir="ltr" title={r.message}>
                        {r.message}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-end text-ink-2 tabular">{r.itemsUpserted ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
