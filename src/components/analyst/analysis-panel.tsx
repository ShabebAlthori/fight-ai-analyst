'use client';
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AlertTriangle, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import type { FactKey, StoredAnalysis } from '@/lib/ai/analyst';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { ReactNode } from 'react';

export type MatchupRequestBody = { fightId: number } | { a: string; b: string };
export type FactTable = Partial<Record<FactKey, { label: string; a: string | null; b: string | null }>>;

const KNOWN_ERRORS = ['refused', 'upstream_busy', 'upstream_auth', 'insufficient_data', 'not_found'] as const;

function Names({ children }: { children: ReactNode }) {
  return <bdi>{children}</bdi>;
}

function TwoColumns({ title, a, b, nameA, nameB }: { title: string; a: ReactNode; b: ReactNode; nameA: string; nameB: string }) {
  return (
    <section className="border-t border-line pt-5">
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <div className="mt-3 grid gap-5 md:grid-cols-2">
        <div>
          <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-muted">
            <span className="size-2 shrink-0 rounded-full bg-corner-a" aria-hidden />
            <Names>{nameA}</Names>
          </div>
          {a}
        </div>
        <div>
          <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-muted">
            <span className="size-2 shrink-0 rounded-full bg-corner-b" aria-hidden />
            <Names>{nameB}</Names>
          </div>
          {b}
        </div>
      </div>
    </section>
  );
}

function Bullets({ items }: { items: string[] }) {
  if (!items.length) return <p className="text-sm text-faint">—</p>;
  return (
    <ul className="space-y-2">
      {items.map((x, i) => (
        <li key={i} className="flex gap-2 text-sm leading-relaxed text-ink-2">
          <span className="mt-2 size-1 shrink-0 rounded-full bg-muted" aria-hidden />
          <span>{x}</span>
        </li>
      ))}
    </ul>
  );
}

export function AnalysisPanel({
  request,
  configured,
  initial,
  nameA,
  nameB,
  facts,
}: {
  request: MatchupRequestBody;
  configured: boolean;
  initial: StoredAnalysis | null;
  nameA: string;
  nameB: string;
  facts: FactTable;
}) {
  const t = useTranslations('analyst');
  const locale = useLocale();
  const [data, setData] = useState<StoredAnalysis | null>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function generate(regenerate: boolean) {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch('/api/analyst', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...request, locale, ...(regenerate ? { regenerate: true } : {}) }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) setData(body as StoredAnalysis);
      else if (res.status === 429) setErr(t('rateLimited'));
      else if (body.error === 'not_configured') setErr(t('notConfigured'));
      else if ((KNOWN_ERRORS as readonly string[]).includes(body.error)) setErr(t(`errors.${body.error as (typeof KNOWN_ERRORS)[number]}`));
      else setErr(t('error'));
    } catch {
      setErr(t('error'));
    } finally {
      setBusy(false);
    }
  }

  const header = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h2 className="display display-caps flex items-center gap-2 text-lg font-semibold text-ink md:text-xl">
          <Sparkles className="size-4 text-accent-strong" aria-hidden />
          {t('interpretation')}
        </h2>
        <p className="mt-1 max-w-2xl text-xs text-muted">{t('interpretationNote')}</p>
      </div>
      {configured && data && (
        <Button size="sm" variant="outline" onClick={() => generate(true)} disabled={busy}>
          <RefreshCw className={cn('size-3.5', busy && 'animate-spin')} aria-hidden />
          {t('regenerate')}
        </Button>
      )}
    </div>
  );

  if (!configured) {
    return (
      <section className="card p-5 md:p-6" aria-labelledby="ai-h">
        {header}
        <p className="mt-4 rounded-lg border border-line bg-surface-2 p-4 text-sm text-ink-2">{t('notConfigured')}</p>
      </section>
    );
  }

  const status = (
    <div aria-live="polite">
      {busy && (
        <p className="mt-4 flex items-center gap-2 text-sm text-ink-2">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {t('generating')}
        </p>
      )}
      {err && !busy && (
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-warn-soft p-3 text-sm text-warn">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {err}
        </p>
      )}
    </div>
  );

  if (!data) {
    return (
      <section className="card p-5 md:p-6">
        {header}
        <div className="mt-5 flex flex-col items-start gap-3 rounded-lg border border-dashed border-line p-5">
          <p className="text-sm text-ink-2">{t('noAnalysisYet')}</p>
          <Button variant="primary" onClick={() => generate(false)} disabled={busy}>
            <Sparkles className="size-4" aria-hidden />
            {t('generate')}
          </Button>
          <p className="text-xs text-muted">{t('cachedNote')}</p>
        </div>
        {status}
      </section>
    );
  }

  const a = data.analysis;
  const p = a.prediction;
  const pickName = p.pick === 'a' ? nameA : p.pick === 'b' ? nameB : null;
  const probA = p.probability != null && p.pick !== 'none' ? (p.pick === 'a' ? p.probability : 100 - p.probability) : null;
  const confTone = p.confidence === 'high' ? 'green' : p.confidence === 'medium' ? 'neutral' : 'warn';
  const sideName = (s: 'a' | 'b') => (s === 'a' ? nameA : nameB);

  return (
    <section className="card p-5 md:p-6">
      {header}
      {status}

      {/* Prediction */}
      <div className="mt-5 rounded-lg border border-line bg-surface-2 p-4 md:p-5">
        <div className="text-xs font-medium text-muted">{t('prediction')}</div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="display display-caps text-xl font-bold text-ink md:text-2xl">{pickName ? <Names>{pickName}</Names> : t('tooClose')}</span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted">{t('confidence')}</span>
          <Badge tone={confTone}>{t(`confidenceLevels.${p.confidence}`)}</Badge>
          {p.method !== 'unclear' && (
            <>
              <span className="ms-2 text-muted">{t('likelyMethod')}</span>
              <span className="text-ink-2">{t(`methodLabels.${p.method}`)}</span>
            </>
          )}
        </div>
        {probA != null && (
          <figure className="mt-4" aria-label={t('winProbability')}>
            <figcaption className="mb-1.5 text-xs text-muted">{t('winProbability')}</figcaption>
            <div className="flex justify-between gap-4 text-sm">
              <span className="flex items-center gap-1.5 text-ink">
                <span className="size-2 rounded-full bg-corner-a" aria-hidden />
                <Names>{nameA}</Names>
                <span className="tabular font-semibold">{probA}%</span>
              </span>
              <span className="flex items-center gap-1.5 text-ink">
                <span className="tabular font-semibold">{100 - probA}%</span>
                <Names>{nameB}</Names>
                <span className="size-2 rounded-full bg-corner-b" aria-hidden />
              </span>
            </div>
            <div className="mt-2 flex h-2 gap-0.5" aria-hidden>
              <div className="h-full rounded-s-sm bg-corner-a" style={{ width: `${probA}%` }} />
              <div className="h-full rounded-e-sm bg-corner-b" style={{ width: `${100 - probA}%` }} />
            </div>
          </figure>
        )}
        <p className="mt-4 text-sm leading-relaxed text-ink-2">{p.reasoning}</p>
      </div>

      <div className="mt-6 space-y-6">
        <TwoColumns title={t('styles')} nameA={nameA} nameB={nameB} a={<p className="text-sm leading-relaxed text-ink-2">{a.styles.a}</p>} b={<p className="text-sm leading-relaxed text-ink-2">{a.styles.b}</p>} />
        <TwoColumns title={t('strengths')} nameA={nameA} nameB={nameB} a={<Bullets items={a.strengths.a} />} b={<Bullets items={a.strengths.b} />} />
        <TwoColumns title={t('weaknesses')} nameA={nameA} nameB={nameB} a={<Bullets items={a.weaknesses.a} />} b={<Bullets items={a.weaknesses.b} />} />

        {a.advantages.length > 0 && (
          <section className="border-t border-line pt-5">
            <h3 className="text-sm font-semibold text-ink">{t('advantages')}</h3>
            <ul className="mt-3 grid gap-3 md:grid-cols-2">
              {a.advantages.map((x, i) => (
                <li key={i} className="rounded-lg border border-line p-3">
                  <div className="flex items-center gap-2 text-xs">
                    <span className={cn('size-2 rounded-full', x.side === 'a' ? 'bg-corner-a' : 'bg-corner-b')} aria-hidden />
                    <span className="font-medium text-ink"><Names>{sideName(x.side)}</Names></span>
                    <span className="text-muted">·</span>
                    <span className="text-ink-2">{x.area}</span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{x.explanation}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <TwoColumns title={t('tactics')} nameA={nameA} nameB={nameB} a={<Bullets items={a.tactics.a} />} b={<Bullets items={a.tactics.b} />} />

        {a.uncertainty.length > 0 && (
          <section className="border-t border-line pt-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <AlertTriangle className="size-4 text-warn" aria-hidden />
              {t('uncertainty')}
            </h3>
            <div className="mt-3">
              <Bullets items={a.uncertainty} />
            </div>
          </section>
        )}

        {a.statsReferenced.length > 0 && (
          <section className="border-t border-line pt-5">
            <h3 className="text-sm font-semibold text-ink">{t('statsUsed')}</h3>
            <ul className="mt-3 space-y-2 md:hidden">
              {a.statsReferenced.map((r, i) => {
                const f = facts[r.fact];
                if (!f) return null;
                return (
                  <li key={i} className="rounded-lg border border-line p-3 text-sm">
                    <div className="font-medium text-ink-2">{f.label}</div>
                    <div className="mt-1.5 grid grid-cols-2 gap-3">
                      <div className={r.side === 'b' ? 'text-faint' : 'text-ink'}>
                        <div className="text-[11px] text-muted"><Names>{nameA}</Names></div>
                        <bdi className="tabular">{f.a ?? '—'}</bdi>
                      </div>
                      <div className={r.side === 'a' ? 'text-faint' : 'text-ink'}>
                        <div className="text-[11px] text-muted"><Names>{nameB}</Names></div>
                        <bdi className="tabular">{f.b ?? '—'}</bdi>
                      </div>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-muted">{r.why}</p>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 hidden md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-xs text-muted">
                    <th className="py-2 pe-3 text-start font-medium">{t('fact')}</th>
                    <th className="px-3 py-2 text-start font-medium"><Names>{nameA}</Names></th>
                    <th className="px-3 py-2 text-start font-medium"><Names>{nameB}</Names></th>
                    <th className="py-2 ps-3 text-start font-medium">{t('why')}</th>
                  </tr>
                </thead>
                <tbody>
                  {a.statsReferenced.map((r, i) => {
                    const f = facts[r.fact];
                    if (!f) return null;
                    return (
                      <tr key={i} className="border-b border-line/60 align-top">
                        <td className="py-2 pe-3 text-ink-2">{f.label}</td>
                        <td className={cn('tabular px-3 py-2', r.side === 'b' ? 'text-faint' : 'text-ink')}><bdi>{f.a ?? '—'}</bdi></td>
                        <td className={cn('tabular px-3 py-2', r.side === 'a' ? 'text-faint' : 'text-ink')}><bdi>{f.b ?? '—'}</bdi></td>
                        <td className="py-2 ps-3 text-xs leading-relaxed text-muted">{r.why}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      <footer className="mt-6 space-y-1 border-t border-line pt-4 text-xs text-muted">
        <p>
          {t('model', { model: data.model })} · {t('generatedAt', { time: formatDateTime(data.generatedAt, locale) })}
        </p>
        {data.servedBy && data.servedBy !== data.model && <p>{t('servedBy', { model: data.servedBy })}</p>}
        {data.adjusted.length > 0 && (
          <p>{t('adjusted', { list: data.adjusted.map((x) => t(`adjustedItems.${x as 'confidence_capped'}`)).join(locale === 'ar' ? '، ' : '; ') })}</p>
        )}
        <p>{t('notBetting')}</p>
      </footer>
    </section>
  );
}
