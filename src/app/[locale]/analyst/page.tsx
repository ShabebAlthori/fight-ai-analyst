import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BrainCircuit, ChevronRight } from 'lucide-react';
import { Link, redirect } from '@/i18n/navigation';
import { upcomingFights } from '@/lib/data/events';
import { getFighterBySlug } from '@/lib/data/fighters';
import { buildMatchupFacts } from '@/lib/ai/facts';
import { getCachedAnalysis } from '@/lib/ai/analyst';
import { features } from '@/lib/env';
import { requestProfileSync } from '@/lib/sync/on-demand';
import { divisionName } from '@/lib/labels';
import { formatDate } from '@/lib/format';
import { PageHeader, SectionHeader, EmptyState } from '@/components/ui/section';
import { Badge } from '@/components/ui/badge';
import { FighterAvatar } from '@/components/ui/avatar';
import { ComparePickers } from '@/components/fighters/compare-pickers';
import { MatchupView } from '@/components/analyst/matchup-view';

type SP = { a?: string; b?: string };

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }) {
  const { locale } = await params;
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: 'analyst' });
  const [a, b] = await Promise.all([sp.a ? getFighterBySlug(sp.a.slice(0, 120)) : null, sp.b ? getFighterBySlug(sp.b.slice(0, 120)) : null]);
  return { title: a && b ? `${a.fullName} vs ${b.fullName} — ${t('title')}` : t('title') };
}

export default async function AnalystPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations();
  const configured = features.ai();

  const [a, b] = await Promise.all([sp.a ? getFighterBySlug(sp.a.slice(0, 120)) : null, sp.b ? getFighterBySlug(sp.b.slice(0, 120)) : null]);
  const fights = await upcomingFights(60);

  if (a && b && a.id !== b.id) {
    // If the two are actually booked against each other, analyze that bout (with its context).
    const booked = fights.find(
      (f) => (f.fighterA?.id === a.id && f.fighterB?.id === b.id) || (f.fighterA?.id === b.id && f.fighterB?.id === a.id),
    );
    if (booked) redirect({ href: `/analyst/${booked.id}`, locale });
    const facts = await buildMatchupFacts({ aId: a.id, bId: b.id });
    if (facts) {
      const cached = await getCachedAnalysis(facts, locale);
      for (const f of [facts.a, facts.b]) if (!f.profileSyncedAt) requestProfileSync(f.id);
      return (
        <div>
          <PageHeader eyebrow={t('analyst.title')} title={<><bdi>{a.fullName}</bdi> {t('common.vs')} <bdi>{b.fullName}</bdi></>} />
          <MatchupView facts={facts} locale={locale} request={{ a: a.slug, b: b.slug }} cached={cached} configured={configured} />
        </div>
      );
    }
  }

  const byEvent = new Map<number, typeof fights>();
  for (const f of fights) {
    if (!f.fighterA || !f.fighterB) continue;
    const list = byEvent.get(f.event.id) ?? [];
    list.push(f);
    byEvent.set(f.event.id, list);
  }

  return (
    <div>
      <PageHeader title={t('analyst.title')} subtitle={t('analyst.subtitle')} />
      {!configured && <p className="mb-6 rounded-lg border border-line bg-surface-2 p-4 text-sm text-ink-2">{t('analyst.notConfigured')}</p>}

      <section aria-labelledby="pick-h">
        <SectionHeader title={<span id="pick-h">{t('analyst.pick')}</span>} note={t('analyst.interpretationNote')} />
        {byEvent.size === 0 ? (
          <EmptyState icon={<BrainCircuit className="size-6" />} title={t('analyst.noUpcoming')} />
        ) : (
          <div className="space-y-6">
            {[...byEvent.values()].map((list) => {
              const ev = list[0].event;
              return (
                <div key={ev.id} className="card overflow-hidden">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line bg-surface-2 px-4 py-3">
                    <Link href={`/events/${ev.slug}`} className="display display-caps font-semibold text-ink hover:text-accent-strong">
                      <bdi>{ev.name}</bdi>
                    </Link>
                    <span className="text-xs text-muted">{formatDate(ev.startsAt, locale)}</span>
                  </div>
                  <ul className="divide-y divide-line">
                    {list.map((f) => (
                      <li key={f.id}>
                        <Link href={`/analyst/${f.id}`} className="group flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                          <span className="flex min-w-0 flex-1 items-center gap-2">
                            <FighterAvatar src={f.fighterA!.headshotUrl} name={f.fighterA!.fullName} size={32} />
                            <bdi className="truncate text-sm font-medium text-ink">{f.fighterA!.fullName}</bdi>
                          </span>
                          <span className="shrink-0 text-xs text-muted">{t('common.vs')}</span>
                          <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
                            <bdi className="truncate text-end text-sm font-medium text-ink">{f.fighterB!.fullName}</bdi>
                            <FighterAvatar src={f.fighterB!.headshotUrl} name={f.fighterB!.fullName} size={32} />
                          </span>
                          <span className="hidden w-40 shrink-0 items-center justify-end gap-1.5 text-xs text-muted md:flex">
                            {f.isTitleFight && <Badge tone="gold">{t('common.titleFight')}</Badge>}
                            {!f.isTitleFight && f.isMainEvent && <Badge tone="red">{t('common.mainEvent')}</Badge>}
                            {!f.isTitleFight && !f.isMainEvent && <span className="truncate">{divisionName(f.weightDivisionId, locale, f.weightClassLabel)}</span>}
                          </span>
                          <ChevronRight className="size-4 shrink-0 text-faint group-hover:text-ink rtl:rotate-180" aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="pair-h" className="mt-10">
        <SectionHeader title={<span id="pair-h">{t('analyst.orPair')}</span>} note={t('analyst.pairNote')} />
        <ComparePickers basePath="/analyst" a={a ? { id: a.id, slug: a.slug, fullName: a.fullName, headshotUrl: a.headshotUrl } : null} b={b ? { id: b.id, slug: b.slug, fullName: b.fullName, headshotUrl: b.headshotUrl } : null} />
      </section>
    </div>
  );
}
