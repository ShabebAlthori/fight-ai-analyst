import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Check, Clock, Database, Globe, User } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { env, features } from '@/lib/env';
import { getCurrentUser } from '@/lib/user/session';
import { PageHeader } from '@/components/ui/section';
import { AuthPanel } from '@/components/personal/auth-panel';
import { cn } from '@/lib/cn';
import type { ReactNode } from 'react';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });
  return { title: t('title'), robots: { index: false } };
}

function Block({ icon, title, help, children }: { icon: ReactNode; title: string; help?: string; children?: ReactNode }) {
  return (
    <section className="card p-4 md:p-5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-faint">{icon}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          {help && <p className="mt-0.5 text-xs text-muted">{help}</p>}
          {children && <div className="mt-3">{children}</div>}
        </div>
      </div>
    </section>
  );
}

export default async function SettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const user = await getCurrentUser();

  return (
    <div className="max-w-2xl">
      <PageHeader title={t('settings.title')} />
      <div className="space-y-4">
        <Block icon={<Globe className="size-5" />} title={t('settings.language')} help={t('settings.languageHelp')}>
          <div className="flex gap-2">
            {(['en', 'ar'] as const).map((l) => (
              <Link
                key={l}
                href="/settings"
                locale={l}
                aria-current={l === locale ? 'true' : undefined}
                className={cn(
                  'inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm',
                  l === locale ? 'border-ink bg-ink text-bg' : 'border-line-strong text-ink-2 hover:border-muted hover:text-ink',
                )}
              >
                {l === locale && <Check className="size-4" aria-hidden />}
                {l === 'en' ? 'English' : 'العربية'}
              </Link>
            ))}
          </div>
        </Block>
        <Block icon={<Clock className="size-5" />} title={t('settings.timeZone')} help={t('settings.timeZoneHelp')}>
          <p className="text-sm text-ink">{t('settings.timeZoneValue')}</p>
        </Block>
        <Block icon={<User className="size-5" />} title={t('settings.account')} help={features.auth() ? t('settings.signInHelp') : t('settings.authDisabled')}>
          {features.auth() ? <AuthPanel supabaseUrl={env.supabaseUrl} anonKey={env.supabaseAnonKey} email={user?.kind === 'account' ? user.email : null} locale={locale} /> : null}
          {!features.auth() && <p className="text-xs text-muted">{t('my.guestNote')}</p>}
        </Block>
        <Block icon={<Database className="size-5" />} title={t('settings.dataSources')}>
          <Link href="/sources" className="text-sm text-ink-2 underline-offset-2 hover:text-ink hover:underline">
            {t('sources.title')} →
          </Link>
        </Block>
      </div>
    </div>
  );
}
