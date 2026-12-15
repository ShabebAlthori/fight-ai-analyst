import 'server-only';
import { after } from 'next/server';
import { getDb } from '../db/client';
import { syncFighterProfile } from './jobs';

const g = globalThis as unknown as { __ufcOnDemand?: Map<number, number> };
const recent = (g.__ufcOnDemand ??= new Map());
const COOLDOWN = 30 * 60e3;
const MAX_PER_MINUTE = 6;
let windowStart = 0;
let windowCount = 0;

/**
 * Schedules a background refresh of a fighter profile that was never synced, after the response is sent.
 * Throttled per fighter and globally so visitors cannot make the server hammer the upstream source.
 */
export function requestProfileSync(fighterId: number) {
  const now = Date.now();
  if ((recent.get(fighterId) ?? 0) > now - COOLDOWN) return;
  if (now - windowStart > 60e3) {
    windowStart = now;
    windowCount = 0;
  }
  if (windowCount >= MAX_PER_MINUTE) return;
  windowCount++;
  recent.set(fighterId, now);
  after(async () => {
    try {
      await syncFighterProfile(await getDb(), fighterId);
    } catch (e) {
      console.warn(`[sync] on-demand profile ${fighterId} failed:`, e instanceof Error ? e.message : e);
    }
  });
}
