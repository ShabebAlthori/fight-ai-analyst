import type { NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { createServerClient } from '@supabase/ssr';
import { routing } from './i18n/routing';

const intl = createMiddleware(routing);
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export default async function proxy(req: NextRequest) {
  const res = intl(req);
  // When accounts are enabled, refresh the Supabase session cookie on navigation.
  if (SUPABASE_URL && SUPABASE_KEY && req.cookies.getAll().some((c) => c.name.startsWith('sb-'))) {
    const sb = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => list.forEach(({ name, value, options }) => res.cookies.set(name, value, options)),
      },
    });
    try {
      await sb.auth.getUser();
    } catch {
      /* auth provider unreachable: continue as guest */
    }
  }
  return res;
}

export const config = {
  // Everything except API routes, Next internals and files with an extension.
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
