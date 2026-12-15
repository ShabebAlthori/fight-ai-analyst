import { getLiveEvent } from '@/lib/data/events';
import { json, limit } from '@/lib/api';

/** Live event snapshot as stored by the last sync (no data is fabricated between syncs). */
export async function GET(req: Request) {
  const limited = limit(req, 'live', 120);
  if (limited) return limited;
  const ev = await getLiveEvent();
  if (!ev) return json({ live: false, event: null }, { headers: { 'cache-control': 'no-store' } });
  return json(
    {
      live: true,
      event: {
        id: ev.id,
        name: ev.name,
        slug: ev.slug,
        startsAt: ev.startsAt,
        sourceUpdatedAt: ev.sourceUpdatedAt,
        lastSyncedAt: ev.lastSyncedAt,
        fights: ev.fights.map((f) => ({
          id: f.id,
          status: f.status,
          segment: f.cardSegment,
          order: f.boutOrder,
          liveRound: f.liveRound,
          liveClock: f.liveClock,
          fighterA: f.fighterA?.fullName ?? null,
          fighterB: f.fighterB?.fullName ?? null,
          result: f.result
            ? { outcome: f.result.outcome, winnerId: f.result.winnerId, method: f.result.method, round: f.result.round, time: f.result.time, official: f.result.isOfficial }
            : null,
        })),
      },
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}
