import '@fontsource-variable/inter';
import '@fontsource-variable/oswald';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '../globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { Sidebar } from '@/components/layout/sidebar';
import { TopBar } from '@/components/layout/top-bar';
import { MobileNav } from '@/components/layout/mobile-nav';
import { BrowserNotifier } from '@/components/personal/browser-notifier';
import { getUserState } from '@/lib/user/data';
import { TIME_ZONE } from '@/lib/format';

// Pages read the live database and the visitor's profile on every request.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  return {
    metadataBase: new URL(site),
    title: { default: t('title'), template: `%s · ${t('title')}` },
    description: t('description'),
    alternates: { languages: { en: '/en', ar: '/ar' } },
    openGraph: { siteName: 'UFC HUB', type: 'website', locale: locale === 'ar' ? 'ar_SA' : 'en_US' },
    robots: { index: true, follow: true },
  };
}

export const viewport: Viewport = {
  themeColor: '#09090a',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
};

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations('common');
  let unread = 0;
  try {
    unread = (await getUserState()).unread;
  } catch {
    unread = 0;
  }
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'} suppressHydrationWarning>
      <body>
        <NextIntlClientProvider timeZone={TIME_ZONE}>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[60] focus:rounded focus:bg-accent focus:px-3 focus:py-2 focus:text-white">
            {t('skipToContent')}
          </a>
          <Sidebar unread={unread} />
          <div className="lg:ps-60">
            <TopBar unread={unread} />
            <main id="main" className="mx-auto max-w-[1400px] px-4 pb-28 pt-5 md:px-6 md:pt-7 lg:pb-16">
              {children}
            </main>
          </div>
          <MobileNav unread={unread} />
          <BrowserNotifier />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
