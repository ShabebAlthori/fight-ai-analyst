/**
 * robots.txt support (RFC 9309) for the provider HTTP client. Every provider request is checked
 * against the target host's robots.txt before it is sent; disallowed URLs are never fetched.
 *
 * - 2xx: rules are parsed and applied for our User-Agent token (or the `*` group).
 * - 4xx (except 429): no robots.txt, so no restrictions (RFC 9309 §2.3.1.3).
 * - 429, 5xx or network failure: everything on the host is treated as disallowed until the
 *   next check (RFC 9309 §2.3.1.4); the sync job fails visibly and retries later.
 * Rules are cached for at most 24 hours.
 */

export interface RobotsGroup {
  agents: string[];
  rules: { allow: boolean; pattern: string }[];
}
export type RobotsPolicy = { kind: 'rules'; groups: RobotsGroup[] } | { kind: 'allow-all' } | { kind: 'disallow-all' };

export function parseRobots(txt: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const field = m[1].toLowerCase();
    const value = m[2].trim();
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (field === 'allow' || field === 'disallow') {
      lastWasAgent = false;
      if (!current || !value) continue; // empty Disallow matches nothing
      current.rules.push({ allow: field === 'allow', pattern: value });
    } else {
      lastWasAgent = false;
    }
  }
  return groups;
}

/** Product token of a User-Agent string: "UFCHub/1.0" → "ufchub". */
export function productToken(userAgent: string) {
  return userAgent.split(/[\/\s]/)[0].toLowerCase();
}

function patternToRegExp(pattern: string) {
  const anchored = pattern.endsWith('$');
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split('*')
    .map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${body}${anchored ? '$' : ''}`);
}

/** Whether `pathAndQuery` may be fetched by `userAgent` under these groups. */
export function isAllowed(groups: RobotsGroup[], pathAndQuery: string, userAgent: string): boolean {
  if (pathAndQuery === '/robots.txt') return true;
  const token = productToken(userAgent);
  let matched = groups.filter((g) => g.agents.includes(token));
  if (!matched.length) matched = groups.filter((g) => g.agents.includes('*'));
  const rules = matched.flatMap((g) => g.rules);
  let best: { allow: boolean; len: number } | null = null;
  for (const r of rules) {
    if (!patternToRegExp(r.pattern).test(pathAndQuery)) continue;
    const len = r.pattern.length;
    // Longest match wins; on a tie the least restrictive rule (allow) wins.
    if (!best || len > best.len || (len === best.len && r.allow && !best.allow)) best = { allow: r.allow, len };
  }
  return best ? best.allow : true;
}

export function policyAllows(policy: RobotsPolicy, url: URL, userAgent: string) {
  if (policy.kind === 'allow-all') return true;
  if (policy.kind === 'disallow-all') return url.pathname === '/robots.txt';
  return isAllowed(policy.groups, url.pathname + url.search, userAgent);
}

const DAY = 24 * 3600e3;
const cache = new Map<string, { policy: RobotsPolicy; expires: number; pending?: Promise<RobotsPolicy> }>();

async function loadPolicy(origin: string, userAgent: string): Promise<{ policy: RobotsPolicy; ttl: number }> {
  try {
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { 'User-Agent': userAgent, Accept: 'text/plain,*/*' },
      signal: AbortSignal.timeout(10_000),
      redirect: 'follow',
      cache: 'no-store',
    });
    if (res.ok) {
      const text = (await res.text()).slice(0, 500_000); // RFC 9309: parse at least 500 KiB
      return { policy: { kind: 'rules', groups: parseRobots(text) }, ttl: DAY };
    }
    if (res.status >= 400 && res.status < 500 && res.status !== 429) return { policy: { kind: 'allow-all' }, ttl: DAY };
    return { policy: { kind: 'disallow-all' }, ttl: 10 * 60e3 };
  } catch {
    return { policy: { kind: 'disallow-all' }, ttl: 10 * 60e3 };
  }
}

export async function robotsPolicy(origin: string, userAgent: string): Promise<RobotsPolicy> {
  const hit = cache.get(origin);
  if (hit && hit.expires > Date.now()) return hit.policy;
  if (hit?.pending) return hit.pending;
  const pending = loadPolicy(origin, userAgent).then(({ policy, ttl }) => {
    cache.set(origin, { policy, expires: Date.now() + ttl });
    return policy;
  });
  cache.set(origin, { policy: hit?.policy ?? { kind: 'disallow-all' }, expires: 0, pending });
  return pending;
}

export class RobotsDisallowedError extends Error {
  constructor(public readonly url: string) {
    super(`Blocked by robots.txt: ${url}`);
    this.name = 'RobotsDisallowedError';
  }
}

export async function assertRobotsAllowed(rawUrl: string, userAgent: string) {
  const url = new URL(rawUrl);
  const policy = await robotsPolicy(url.origin, userAgent);
  if (!policy || !policyAllows(policy, url, userAgent)) throw new RobotsDisallowedError(rawUrl);
}
