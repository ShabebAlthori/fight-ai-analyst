import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Info } from 'lucide-react';
import { listNews, newsCategoryCounts } from '@/lib/data/media';
import { listSources } from '@/lib/data/sources';
import { NEWS_CATEGORIES } from '@/lib/classify';
import { PageHeader, EmptyState } from '@/components/ui/section';
import { ChipTabs } from '@/components/ui/chip-tabs';
import { Pagination } from '@/components/ui/pagination';
import { Freshness } from '@/components/ui/freshness';
import { Badge } from '@/components/ui/badge';
import { NewsItem } from '@/components/media/news-item';

type SP = { category?: string; page?: string };

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'news' });
  return { title: t('title'), description: t('subtitle') };
}

export default async function NewsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations();
  const category = (NEWS_CATEGORIES as readonly string[]).includes(sp.category ?? '') ? sp.category : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const [res, counts, sources] = await Promise.all([listNews({ category, page, pageSize: 20 }), newsCategoryCounts(), listSources()]);
  const newsSources = sources.filter((s) => s.kind === 'news');
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div>
      <PageHeader title={t('news.title')} subtitle={t('news.subtitle')} />
      <ChipTabs
        label={t('news.title')}
        active={category ?? 'all'}
        items={[
          { key: 'all', label: t('news.categories.all'), href: '/news', count: total },
          ...NEWS_CATEGORIES.filter((c) => counts[c]).map((c) => ({
            key: c,
            label: t(`news.categories.${c}` as 'news.categories.general'),
            href: `/news?category=${c}`,
            count: counts[c],
          })),
        ]}
      />

      <div className="mb-5 flex gap-3 rounded-lg border border-line bg-surface px-4 py-3 text-xs text-muted">
        <Info className="mt-0.5 size-4 shrink-0 text-faint" aria-hidden />
        <div>
          <p>{t('news.legend')}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone="red">{t('news.confirmation.official')}</Badge>
            <Badge tone="green">{t('news.confirmation.confirmed')}</Badge>
            <Badge tone="warn">{t('news.confirmation.report')}</Badge>
            <Badge tone="outline">{t('news.confirmation.coverage')}</Badge>
          </div>
        </div>
      </div>

      {res.rows.length ? (
        <div className="space-y-3">
          {res.rows.map((n) => (
            <NewsItem key={n.id} item={n} />
          ))}
        </div>
      ) : (
        <EmptyState title={t('news.noNews')} />
      )}
      <Pagination page={res.page} total={res.total} pageSize={res.pageSize} basePath="/news" params={{ category }} />

      <div className="mt-8 space-y-1.5">
        {newsSources.map((s) => (
          <Freshness key={s.id} source={s.name} updatedAt={s.lastSuccessAt} error={s.lastError} staleAfterHours={6} />
        ))}
      </div>
    </div>
  );
}
