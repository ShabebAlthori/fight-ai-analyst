import 'server-only';
import { NextResponse } from 'next/server';
import type { ZodType } from 'zod';
import { clientKey, rateLimit } from './ratelimit';

export function json(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function error(status: number, code: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: code, ...extra }, { status });
}

/** Per-client rate limit; returns a 429 response when exceeded. */
export function limit(req: Request, bucket: string, max: number, windowMs = 60_000) {
  const r = rateLimit(`${bucket}:${clientKey(req)}`, max, windowMs);
  return r.ok ? null : error(429, 'rate_limited', { retryAfter: r.retryAfter });
}

/** Same-origin check for state-changing requests (defence in depth on top of SameSite cookies). */
export function sameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(req.url).host || origin === process.env.NEXT_PUBLIC_SITE_URL;
  } catch {
    return false;
  }
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T | null> {
  try {
    const r = schema.safeParse(await req.json());
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}
