/**
 * Server-side configuration. Never import this module from a client component:
 * secrets stay on the server.
 */
import 'server-only';

function bool(v: string | undefined, fallback: boolean) {
  if (v === undefined || v === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
}

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
function effort(v: string | undefined): (typeof EFFORTS)[number] {
  return (EFFORTS as readonly string[]).includes(v ?? '') ? (v as (typeof EFFORTS)[number]) : 'medium';
}

const PROVIDERS = ['gemini', 'anthropic'] as const;
export type AiProvider = (typeof PROVIDERS)[number];

export const env = {
  databaseUrl: process.env.DATABASE_URL || '',
  pgliteDir: process.env.PGLITE_DIR || '.data/pglite',
  dbAutoMigrate: bool(process.env.DB_AUTO_MIGRATE, !process.env.DATABASE_URL),
  cronSecret: process.env.CRON_SECRET || '',
  internalScheduler: bool(process.env.SYNC_INTERNAL_SCHEDULER, true),
  historyFromYear: Number(process.env.SYNC_HISTORY_FROM_YEAR || new Date().getUTCFullYear() - 1),
  /** Optional: force one AI provider when both keys are set. */
  analystProvider: (PROVIDERS as readonly string[]).includes(process.env.ANALYST_PROVIDER ?? '') ? (process.env.ANALYST_PROVIDER as AiProvider) : null,
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
  anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-opus-5-5',
  anthropicEffort: effort(process.env.ANTHROPIC_EFFORT),
  youtubeApiKey: process.env.YOUTUBE_API_KEY || '',
  youtubeChannelIds: (process.env.YOUTUBE_CHANNEL_IDS || 'UCvgfXK4nTYKudb0rFR6noLA')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  userAgent: process.env.SYNC_USER_AGENT || 'UFCHub/1.0',
};

/** The AI provider the analyst uses: the one named in ANALYST_PROVIDER if its key is set, else Gemini, else Claude. */
export function aiProvider(): AiProvider | null {
  const has: Record<AiProvider, boolean> = { gemini: Boolean(env.geminiApiKey), anthropic: Boolean(env.anthropicApiKey) };
  if (env.analystProvider && has[env.analystProvider]) return env.analystProvider;
  return has.gemini ? 'gemini' : has.anthropic ? 'anthropic' : null;
}

/** Model id used for analyses (also part of the cache key). */
export function analystModel(): string {
  return aiProvider() === 'anthropic' ? env.anthropicModel : env.geminiModel;
}

export const features = {
  ai: () => aiProvider() !== null,
  auth: () => Boolean(env.supabaseUrl && env.supabaseAnonKey),
  youtubeApi: () => Boolean(env.youtubeApiKey),
};
