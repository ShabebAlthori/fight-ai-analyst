import { quickFighterSearch } from '@/lib/data/fighters';
import { json, limit } from '@/lib/api';

export async function GET(req: Request) {
  const limited = limit(req, 'fsearch', 120);
  if (limited) return limited;
  const q = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 60);
  return json({ items: await quickFighterSearch(q, 8) }, { headers: { 'cache-control': 'private, max-age=30' } });
}
