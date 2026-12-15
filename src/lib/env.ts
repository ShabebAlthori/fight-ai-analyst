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

export const env = {
  databaseUrl: process.env.DATABASE_URL || '',
  pgliteDir: process.env.PGLITE_DIR || '.data/pglite',
  dbAutoMigrate: bool(process.env.DB_AUTO_MIGRATE, !process.env.DATABASE_URL),
  cronSecret: process.env.CRON_SECRET || '',
  internalScheduler: bool(process.env.SYNC_INTERNAL_SCHEDULER, true),
  historyFromYear: Number(process.env.SYNC_HISTORY_FROM_YEAR || new Date().getUTCFullYear() - 1),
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

export const features = {
  ai: () => Boolean(env.anthropicApiKey),
  auth: () => Boolean(env.supabaseUrl && env.supabaseAnonKey),
  youtubeApi: () => Boolean(env.youtubeApiKey),
};
