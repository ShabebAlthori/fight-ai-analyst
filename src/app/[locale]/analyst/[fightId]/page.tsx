import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { buildMatchupFacts } from '@/lib/ai/facts';
import { getCachedAnalysis } from '@/lib/ai/analyst';
import { features } from '@/lib/env';
import { requestProfileSync } from '@/lib/sync/on-demand';
import { PageHeader } from '@/components/ui/section';
import { MatchupView } from '@/components/analyst/matchup-view';

type Props = { params: Promise<{ locale: string; fightId: string }> };

function parseId(v: string) {
  return /^\d{1,9}$/.test(v) ? Number(v) : null;
}

export async function generateMetadata({ params }: Props) {
  const { locale, fightId } = await params;
  const id = parseId(fightId);
  const facts = id ? await buildMatchupFacts({ fightId: id }) : null;
  const t = await getTranslations({ locale, namespace: 'analyst' });
  return { title: facts ? `${facts.a.name} vs ${facts.b.name} — ${t('title')}` : t('title') };
}

export default async function FightAnalysisPage({ params }: Props) {
  const { locale, fightId } = await params;
  setRequestLocale(locale);
  const id = parseId(fightId);
  const facts = id ? await buildMatchupFacts({ fightId: id }) : null;
  if (!id || !facts) notFound();
  const t = await getTranslations();
  const cached = await getCachedAnalysis(facts, locale);
  for (const f of [facts.a, facts.b]) if (!f.profileSyncedAt) requestProfileSync(f.id);
  return (
    <div>
      <PageHeader eyebrow={t('analyst.title')} title={<><bdi>{facts.a.name}</bdi> {t('common.vs')} <bdi>{facts.b.name}</bdi></>} />
      <MatchupView facts={facts} locale={locale} request={{ fightId: id }} cached={cached} configured={features.ai()} />
    </div>
  );
}
