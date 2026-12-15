'use client';
import { useTransition } from 'react';
import { useRouter } from '@/i18n/navigation';

export function ClearRecent({ label }: { label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        await fetch('/api/me/recent', { method: 'DELETE' });
        start(() => router.refresh());
      }}
      className="text-xs text-muted hover:text-ink"
    >
      {label}
    </button>
  );
}
