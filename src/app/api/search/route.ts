import { globalSearch } from '@/lib/data/search';
import { json, limit } from '@/lib/api';

export async function GET(req: Request) {
  const limited = limit(req, 'search', 120);
  if (limited) return limited;
  const url = new URL(req.url);
  const q = (url.searchParams.get('q') ?? '').slice(0, 80);
  const n = Math.min(20, Math.max(1, Number(url.searchParams.get('limit')) || 6));
  const res = await globalSearch(q, n);
  return json(res, { headers: { 'cache-control': 'private, max-age=30' } });
}
