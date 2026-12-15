import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Bell, CalendarClock, CircleSlash, Megaphone, Swords, Trophy } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { getCurrentUser } from '@/lib/user/session';
import { getPreferences, listNotifications } from '@/lib/user/data';
import { formatRelative } from '@/lib/format';
import { PageHeader, EmptyState } from '@/components/ui/section';
import { NotificationPrefs } from '@/components/personal/notification-prefs';
import { MarkAllRead } from '@/components/personal/mark-all-read';
import { cn } from '@/lib/cn';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'notifications' });
  return { title: t('title'), robots: { index: false } };
}

const ICONS = { event_reminder: CalendarClock, new_fight: Swords, cancellation: CircleSlash, postponement: CircleSlash, result: Trophy, announcement: Megaphone } as const;

export default async function NotificationsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const user = await getCurrentUser();
  const [prefs, items] = user ? await Promise.all([getPreferences(user.id), listNotifications(user.id)]) : [null, []];
  const unread = items.filter((n) => !n.readAt).length;
  const initial = {
    notifyEventReminders: prefs?.notifyEventReminders ?? false,
    notifyFavoriteFighterBookings: prefs?.notifyFavoriteFighterBookings ?? false,
    notifyCancellations: prefs?.notifyCancellations ?? false,
    notifyResults: prefs?.notifyResults ?? false,
    notifyAnnouncements: prefs?.notifyAnnouncements ?? false,
    browserNotifications: prefs?.browserNotifications ?? false,
    reminderLeadHours: prefs?.reminderLeadHours ?? 24,
  };
  const text = (type: string, params: Record<string, string>) => {
    const key = type === 'result' && !params.winner ? 'resultNoWinner' : type;
    try {
      return t(`notifications.types.${key}` as 'notifications.types.event_reminder', params as never);
    } catch {
      return type;
    }
  };

  return (
    <div>
      <PageHeader title={t('notifications.title')} subtitle={t('notifications.subtitle')} actions={unread > 0 ? <MarkAllRead label={t('notifications.markAllRead')} /> : undefined} />
      <div className="grid gap-10 lg:grid-cols-[1fr_380px] lg:gap-8">
        <section aria-label={t('notifications.title')} className="min-w-0">
          {unread > 0 && <p className="mb-3 text-xs font-medium text-ink-2">{t('notifications.unread', { count: unread })}</p>}
          {items.length ? (
            <ul className="card divide-y divide-line">
              {items.map((n) => {
                const Icon = ICONS[n.type as keyof typeof ICONS] ?? Bell;
                const p = n.params as Record<string, string>;
                const body = (
                  <>
                    <span className={cn('mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full', n.readAt ? 'bg-surface-2 text-faint' : 'bg-accent-soft text-accent-strong')}>
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-sm', n.readAt ? 'text-ink-2' : 'font-medium text-ink')}>
                        <bdi>{text(n.type, p)}</bdi>
                      </span>
                      <time className="mt-0.5 block text-xs text-faint" dateTime={n.createdAt.toISOString()}>
                        {formatRelative(n.createdAt, locale)}
                      </time>
                    </span>
                    {!n.readAt && <span className="mt-2 size-2 shrink-0 rounded-full bg-accent" aria-label="unread" />}
                  </>
                );
                return (
                  <li key={n.id}>
                    {n.href?.startsWith('/') ? (
                      <Link href={n.href} className="flex gap-3 px-4 py-3 hover:bg-surface-2">
                        {body}
                      </Link>
                    ) : n.href ? (
                      <a href={n.href} target="_blank" rel="noopener noreferrer" className="flex gap-3 px-4 py-3 hover:bg-surface-2">
                        {body}
                      </a>
                    ) : (
                      <div className="flex gap-3 px-4 py-3">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState icon={<Bell className="size-6" />} title={t('notifications.empty')} body={t('notifications.optInNote')} />
          )}
        </section>
        <aside className="card h-fit p-4 md:p-5">
          <h2 className="display display-caps mb-1 text-base font-semibold text-ink">{t('notifications.preferences')}</h2>
          <NotificationPrefs initial={initial} />
        </aside>
      </div>
    </div>
  );
}
