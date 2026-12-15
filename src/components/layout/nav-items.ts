import {
  Bell,
  BrainCircuit,
  CalendarDays,
  CalendarRange,
  Database,
  Home,
  ListOrdered,
  Newspaper,
  PlayCircle,
  Radio,
  Settings,
  Star,
  Swords,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  key: string;
  href: string;
  icon: LucideIcon;
}

export const NAV_GROUPS: { key: string; items: NavItem[] }[] = [
  {
    key: 'groupFollow',
    items: [
      { key: 'home', href: '/', icon: Home },
      { key: 'events', href: '/events', icon: CalendarDays },
      { key: 'live', href: '/live', icon: Radio },
      { key: 'results', href: '/results', icon: ListOrdered },
      { key: 'calendar', href: '/calendar', icon: CalendarRange },
    ],
  },
  {
    key: 'groupExplore',
    items: [
      { key: 'fighters', href: '/fighters', icon: Users },
      { key: 'rankings', href: '/rankings', icon: Trophy },
      { key: 'compare', href: '/compare', icon: Swords },
      { key: 'analyst', href: '/analyst', icon: BrainCircuit },
    ],
  },
  {
    key: 'groupMedia',
    items: [
      { key: 'videos', href: '/videos', icon: PlayCircle },
      { key: 'news', href: '/news', icon: Newspaper },
    ],
  },
  {
    key: 'groupYou',
    items: [
      { key: 'my', href: '/my', icon: Star },
      { key: 'notifications', href: '/notifications', icon: Bell },
      { key: 'settings', href: '/settings', icon: Settings },
      { key: 'sources', href: '/sources', icon: Database },
    ],
  },
];

export const MOBILE_TABS: NavItem[] = [
  { key: 'home', href: '/', icon: Home },
  { key: 'events', href: '/events', icon: CalendarDays },
  { key: 'fighters', href: '/fighters', icon: Users },
  { key: 'videos', href: '/videos', icon: PlayCircle },
];

