'use client';
import { useEffect } from 'react';

/** Records a fighter profile view in the visitor's "recently viewed" list. */
export function RecordView({ fighterId }: { fighterId: number }) {
  useEffect(() => {
    fetch('/api/me/recent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fighterId }) }).catch(() => {});
  }, [fighterId]);
  return null;
}
