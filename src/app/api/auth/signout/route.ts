import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/user/supabase';
import { sameOrigin } from '@/lib/api';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const sb = await supabaseServer();
  if (sb) await sb.auth.signOut();
  return NextResponse.json({ ok: true });
}
