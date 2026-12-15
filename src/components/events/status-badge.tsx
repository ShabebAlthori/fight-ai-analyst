import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';

export function StatusBadge({ status, note }: { status: string; note?: string | null }) {
  const t = useTranslations('status');
  if (status === 'live') return <Badge tone="live">{t('live')}</Badge>;
  if (status === 'cancelled') return <Badge tone="loss">{note === 'removed_from_card' ? t('removed_from_card') : t('cancelled')}</Badge>;
  if (status === 'postponed') return <Badge tone="warn">{t('postponed')}</Badge>;
  if (status === 'completed') return <Badge tone="neutral">{t('completed')}</Badge>;
  return <Badge tone="outline">{t('scheduled')}</Badge>;
}
