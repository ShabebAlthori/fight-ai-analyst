import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/user/supabase';
import { ensureUser } from '@/lib/user/session';

/** Supabase magic-link / OAuth callback: exchanges the code for a session, then merges the guest profile. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const next = url.searchParams.get('next') ?? '/';
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/';
  const sb = await supabaseServer();
  if (!sb || !code) return NextResponse.redirect(new URL('/', url.origin));
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (!error) await ensureUser();
  return NextResponse.redirect(new URL(error ? '/en/settings?auth=error' : safeNext, url.origin));
}
