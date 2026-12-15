/**
 * Polite HTTP client for data providers: robots.txt checks, timeouts, retries with exponential
 * backoff on 429/5xx/network errors, per-host concurrency limits and a minimum delay between requests.
 */
import { assertRobotsAllowed } from './robots';

const DEFAULT_UA = process.env.SYNC_USER_AGENT || 'UFCHub/1.0';

/** Removes credential-like query parameters so URLs are safe to log or show on /sources. */
export function redactUrl(url: string) {
  return url.replace(/([?&](?:key|api_?key|access_token|token|sig|signature)=)[^&#]*/gi, '$1[redacted]');
}

export class ProviderError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    url?: string,
  ) {
    super(redactUrl(message));
    this.name = 'ProviderError';
    this.url = url ? redactUrl(url) : undefined;
  }
  public readonly url?: string;
}

interface HostState {
  active: number;
  queue: (() => void)[];
  lastStart: number;
}
const hosts = new Map<string, HostState>();
const MAX_CONCURRENT_PER_HOST = 2;
const MIN_INTERVAL_MS = 250;

async function acquire(host: string) {
  let s = hosts.get(host);
  if (!s) {
    s = { active: 0, queue: [], lastStart: 0 };
    hosts.set(host, s);
  }
  if (s.active >= MAX_CONCURRENT_PER_HOST) {
    await new Promise<void>((resolve) => s!.queue.push(resolve));
  }
  s.active++;
  const wait = s.lastStart + MIN_INTERVAL_MS - Date.now();
  s.lastStart = Math.max(Date.now(), s.lastStart + MIN_INTERVAL_MS);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  return () => {
    s!.active--;
    s!.queue.shift()?.();
  };
}

export interface FetchOptions {
  timeoutMs?: number;
  retries?: number;
  accept?: string;
  headers?: Record<string, string>;
}

export async function fetchWithRetry(url: string, opts: FetchOptions = {}): Promise<Response> {
  const { timeoutMs = 20000, retries = 3, accept = '*/*', headers = {} } = opts;
  const host = new URL(url).host;
  await assertRobotsAllowed(url, DEFAULT_UA);
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const release = await acquire(host);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': DEFAULT_UA, Accept: accept, ...headers },
        signal: AbortSignal.timeout(timeoutMs),
        cache: 'no-store',
      });
      if (res.ok) return res;
      if (res.status === 429 || res.status >= 500) {
        lastErr = new ProviderError(`HTTP ${res.status}`, res.status, url);
        const retryAfter = Number(res.headers.get('retry-after'));
        await sleep(retryAfter > 0 ? Math.min(retryAfter * 1000, 30000) : backoff(attempt));
        continue;
      }
      throw new ProviderError(`HTTP ${res.status} for ${url}`, res.status, url);
    } catch (e) {
      if (e instanceof ProviderError && e.status && e.status < 500 && e.status !== 429) throw e;
      lastErr = e;
      if (attempt < retries) await sleep(backoff(attempt));
    } finally {
      release();
    }
  }
  if (lastErr instanceof ProviderError) throw lastErr;
  throw new ProviderError(`Request failed: ${url}${lastErr instanceof Error ? ` (${lastErr.message})` : ''}`, undefined, url);
}

export async function fetchJson<T = unknown>(url: string, opts?: FetchOptions): Promise<T> {
  const res = await fetchWithRetry(url, { accept: 'application/json', ...opts });
  return (await res.json()) as T;
}

export async function fetchText(url: string, opts?: FetchOptions): Promise<string> {
  const res = await fetchWithRetry(url, opts);
  return res.text();
}

function backoff(attempt: number) {
  return Math.min(500 * 2 ** attempt, 8000) + Math.floor(Math.random() * 250);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
