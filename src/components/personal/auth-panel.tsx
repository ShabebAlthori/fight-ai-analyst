'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { createBrowserClient } from '@supabase/ssr';
import { buttonClass } from '@/components/ui/button';

/** Supabase magic-link sign-in (public URL + anon key only; no secrets reach the browser). */
export function AuthPanel({ supabaseUrl, anonKey, email, locale }: { supabaseUrl: string; anonKey: string; email: string | null; locale: string }) {
  const t = useTranslations();
  const [value, setValue] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  if (email) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-ink-2">{t('my.accountNote', { email })}</p>
        <button
          type="button"
          className={buttonClass('outline', 'sm')}
          onClick={async () => {
            await fetch('/api/auth/signout', { method: 'POST' });
            window.location.reload();
          }}
        >
          {t('nav.signOut')}
        </button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-2 sm:flex-row"
      onSubmit={async (e) => {
        e.preventDefault();
        setState('sending');
        const sb = createBrowserClient(supabaseUrl, anonKey);
        const { error } = await sb.auth.signInWithOtp({
          email: value,
          options: { emailRedirectTo: `${window.location.origin}/api/auth/callback?next=/${locale}/my` },
        });
        setState(error ? 'error' : 'sent');
      }}
    >
      <label className="flex-1">
        <span className="sr-only">{t('settings.email')}</span>
        <input type="email" required value={value} onChange={(e) => setValue(e.target.value)} placeholder={t('settings.email')} className="field" autoComplete="email" dir="ltr" />
      </label>
      <button type="submit" disabled={state === 'sending'} className={buttonClass('primary')}>
        {t('settings.sendLink')}
      </button>
      <p className="text-xs sm:basis-full" aria-live="polite">
        {state === 'sent' && <span className="text-win">{t('settings.linkSent')}</span>}
        {state === 'error' && <span className="text-loss">{t('errors.network')}</span>}
      </p>
    </form>
  );
}
