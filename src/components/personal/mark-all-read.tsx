'use client';
import { useTransition } from 'react';
import { CheckCheck } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';
import { buttonClass } from '@/components/ui/button';

export function MarkAllRead({ label }: { label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className={buttonClass('outline', 'sm')}
      onClick={async () => {
        await fetch('/api/me/notifications', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ all: true }) });
        start(() => router.refresh());
      }}
    >
      <CheckCheck className="size-4" aria-hidden />
      {label}
    </button>
  );
}
