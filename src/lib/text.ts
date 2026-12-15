/** Text helpers shared by server and client. */

export function stripDiacritics(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Normalized, lower-cased form used for searching and fuzzy name matching. */
export function normalizeName(s: string) {
  return stripDiacritics(s)
    .toLowerCase()
    .replace(/[’'`.]/g, '')
    .replace(/[^a-z0-9؀-ۿ]+/g, ' ')
    .trim();
}

export function slugify(s: string) {
  return normalizeName(s).replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 80) || 'item';
}

/** "5' 11\"" → 71 */
export function parseHeightInches(display: string | null | undefined): number | null {
  if (!display) return null;
  const m = display.match(/(\d+)\s*'\s*(\d+(?:\.\d+)?)?/);
  if (!m) return null;
  return Number(m[1]) * 12 + (m[2] ? Number(m[2]) : 0);
}

/** "72.5\"" → 72.5 */
export function parseInches(display: string | null | undefined): number | null {
  if (!display) return null;
  const m = display.match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
}

/** "156 lbs" → 156 */
export function parseLbs(display: string | null | undefined): number | null {
  if (!display) return null;
  const m = display.match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
}

/** "22-7-0" / "25–3–1 (1 NC)" → {wins, losses, draws, nc} */
export function parseRecord(s: string | null | undefined) {
  if (!s) return null;
  const m = s.replace(/[–—]/g, '-').match(/(\d+)-(\d+)(?:-(\d+))?(?:\s*\((\d+)\s*NC\))?/i);
  if (!m) return null;
  return { wins: Number(m[1]), losses: Number(m[2]), draws: m[3] ? Number(m[3]) : 0, noContests: m[4] ? Number(m[4]) : 0 };
}

export function truncate(s: string | null | undefined, n: number) {
  if (!s) return '';
  const clean = s.replace(/\s+/g, ' ').trim();
  return clean.length > n ? `${clean.slice(0, n - 1).trimEnd()}…` : clean;
}

export function stripHtml(s: string | null | undefined) {
  if (!s) return '';
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#039;|&#8217;/g, '’')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}
