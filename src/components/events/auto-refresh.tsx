'use client';
import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';

/** Re-renders the server page on an interval while the tab is visible. */
export function AutoRefresh({ seconds = 30, label }: { seconds?: number; label: string }) {
  const router = useRouter();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        router.refresh();
        setTick((n) => n + 1);
      }
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted" aria-live="off">
      <RefreshCw key={tick} className="size-3.5 motion-safe:animate-[spin_1s_ease-out_1]" aria-hidden />
      {label}
    </span>
  );
}
