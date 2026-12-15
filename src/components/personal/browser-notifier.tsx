'use client';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

export const BROWSER_NOTIFY_KEY = 'ufchub:browser-notify';
const SEEN_KEY = 'ufchub:notified-ids';

/**
 * Shows system notifications for new in-app notifications while a tab is open.
 * Runs only after the user enabled it on the notifications page AND granted browser permission.
 */
export function BrowserNotifier() {
  const t = useTranslations('notifications.types');
  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const poll = async () => {
      if (localStorage.getItem(BROWSER_NOTIFY_KEY) !== 'on' || Notification.permission !== 'granted') return;
      try {
        const r = await fetch('/api/me/notifications?unread=1', { cache: 'no-store' });
        if (!r.ok) return;
        const { items } = (await r.json()) as { items: { id: number; type: string; params: Record<string, string>; href: string | null }[] };
        const seen = new Set<number>(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'));
        for (const n of items) {
          if (seen.has(n.id)) continue;
          seen.add(n.id);
          const key = n.type === 'result' && !n.params.winner ? 'resultNoWinner' : n.type;
          let body: string;
          try {
            body = t(key as 'event_reminder', n.params as never);
          } catch {
            body = n.type;
          }
          const note = new Notification('UFC HUB', { body, tag: `ufchub-${n.id}` });
          note.onclick = () => {
            window.focus();
            if (n.href) window.location.href = n.href.startsWith('http') ? n.href : `/${document.documentElement.lang}${n.href}`;
          };
        }
        localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-300)));
      } catch {
        /* offline */
      }
    };
    poll();
    const id = setInterval(poll, 60_000);
    return () => clearInterval(id);
  }, [t]);
  return null;
}
