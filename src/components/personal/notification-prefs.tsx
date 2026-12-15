'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { BROWSER_NOTIFY_KEY } from './browser-notifier';
import { cn } from '@/lib/cn';

type Prefs = {
  notifyEventReminders: boolean;
  notifyFavoriteFighterBookings: boolean;
  notifyCancellations: boolean;
  notifyResults: boolean;
  notifyAnnouncements: boolean;
  browserNotifications: boolean;
  reminderLeadHours: number;
};

const LEADS = [1, 3, 6, 12, 24, 48];

function Switch({ checked, onChange, label, help, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; help?: string; disabled?: boolean }) {
  return (
    <label className={cn('flex cursor-pointer items-start justify-between gap-4 py-3', disabled && 'cursor-not-allowed opacity-50')}>
      <span>
        <span className="block text-sm text-ink">{label}</span>
        {help && <span className="mt-0.5 block text-xs text-muted">{help}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-5 w-9 rounded-full bg-surface-3 transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/60" aria-hidden />
        <span className="absolute start-0.5 top-0.5 size-4 rounded-full bg-ink transition-transform peer-checked:translate-x-4 rtl:peer-checked:-translate-x-4" aria-hidden />
      </span>
    </label>
  );
}

/** Opt-in notification preferences. Everything starts off; browser notifications also need the browser's permission. */
export function NotificationPrefs({ initial }: { initial: Prefs }) {
  const t = useTranslations('notifications');
  const [p, setP] = useState(initial);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported' | null>(null);

  useEffect(() => {
    setPerm('Notification' in window ? Notification.permission : 'unsupported');
  }, []);

  const save = async (patch: Partial<Prefs>) => {
    const prev = p;
    setP({ ...p, ...patch });
    setStatus('idle');
    const r = await fetch('/api/me/preferences', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) });
    if (r.ok) setStatus('saved');
    else {
      setP(prev);
      setStatus('error');
    }
  };

  const toggleBrowser = async (on: boolean) => {
    if (!on) {
      localStorage.setItem(BROWSER_NOTIFY_KEY, 'off');
      return save({ browserNotifications: false });
    }
    if (!('Notification' in window)) return setPerm('unsupported');
    const result = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    setPerm(result);
    if (result === 'granted') {
      localStorage.setItem(BROWSER_NOTIFY_KEY, 'on');
      await save({ browserNotifications: true });
    }
  };

  const browserOn = p.browserNotifications && perm === 'granted';

  return (
    <div>
      <p className="mb-2 text-xs text-muted">{t('optInNote')}</p>
      <div className="divide-y divide-line">
        <Switch checked={p.notifyEventReminders} onChange={(v) => save({ notifyEventReminders: v })} label={t('eventReminders')} help={t('eventRemindersHelp')} />
        {p.notifyEventReminders && (
          <label className="flex items-center justify-between gap-4 py-3 text-sm text-ink">
            {t('leadTime')}
            <select className="field w-auto" value={p.reminderLeadHours} onChange={(e) => save({ reminderLeadHours: Number(e.target.value) })}>
              {LEADS.map((h) => (
                <option key={h} value={h}>
                  {t('leadHours', { count: h })}
                </option>
              ))}
            </select>
          </label>
        )}
        <Switch checked={p.notifyFavoriteFighterBookings} onChange={(v) => save({ notifyFavoriteFighterBookings: v })} label={t('newFights')} />
        <Switch checked={p.notifyCancellations} onChange={(v) => save({ notifyCancellations: v })} label={t('cancellations')} />
        <Switch checked={p.notifyResults} onChange={(v) => save({ notifyResults: v })} label={t('results')} />
        <Switch checked={p.notifyAnnouncements} onChange={(v) => save({ notifyAnnouncements: v })} label={t('announcements')} />
        <Switch checked={browserOn} onChange={toggleBrowser} label={t('browser')} help={t('browserHelp')} disabled={perm === 'unsupported'} />
      </div>
      <p className="mt-2 min-h-4 text-xs" aria-live="polite">
        {perm === 'denied' && <span className="text-warn">{t('browserDenied')}</span>}
        {perm === 'unsupported' && <span className="text-muted">{t('browserUnsupported')}</span>}
        {status === 'saved' && perm !== 'denied' && <span className="text-win">{t('saved')}</span>}
        {status === 'error' && <span className="text-loss">{t('saveError')}</span>}
      </p>
    </div>
  );
}
