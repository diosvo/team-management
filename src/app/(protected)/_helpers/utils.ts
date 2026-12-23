import type { Messages } from 'next-intl';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';
import {
  BadgeCheck,
  ChartColumn,
  Dumbbell,
  FileText,
  Film,
  GamepadDirectional,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  MailSearch,
  MapPinHouse,
  Medal,
  Package,
  PersonStanding,
  Repeat,
  ScrollText,
  Settings,
  ShieldCheck,
  Swords,
  TrendingUp,
  Trophy,
  UsersRound,
} from 'lucide-react';

import { ESTABLISHED_DATE } from '@/utils/constants';
import type { Action, Resource } from '@/utils/enum';
import { toLabel } from '@/utils/formatter';

import type { Locale } from '@/i18n/config';

export type SidebarItem = Required<{
  icon: LucideIcon;
  /** Permission resource; also the page path unless `path` is set */
  resource: Resource;
}> &
  Partial<{
    /** A sub-page of the resource, _e.g.,_ `/periodic-testing/progression` */
    path: `/${string}`;
    /** Action required to see the item; defaults to `view` */
    action: Action;
    /** Message namespace with `metadata`; defaults to the camelCased resource */
    namespace: string;
    disabled: boolean;
    /** Global search can deep-link into the page list via `?q=`. */
    searchable: boolean;
    /** Sub-pages listed under the item; the sidebar folds them away */
    children: Array<SidebarItem>;
  }>;

/** A parent with no page of its own; its row only folds its sub-pages open. */
export type SidebarFolder = {
  icon: LucideIcon;
  /** Key of the folder's label under `shell.nav` */
  label: keyof Messages['shell']['nav'];
  children: Array<SidebarItem>;
  /** Starts open until the user folds it. */
  defaultOpen?: boolean;
};

export type SidebarGroup = {
  /** Key under `shell.sidebar.groups`; also labels the pages in search */
  title: keyof Messages['shell']['sidebar']['groups'];
  /** Leaves the group without a header, _e.g.,_ the top-level pages */
  hideTitle?: boolean;
  items: Array<SidebarItem | SidebarFolder>;
};

export const isFolder = (
  item: SidebarItem | SidebarFolder,
): item is SidebarFolder => 'label' in item;

/** Where a sidebar item links to */
export const itemPath = ({ resource, path }: SidebarItem) =>
  path ?? `/${resource}`;

/** Every page in sidebar order: each item, then its sub-pages; folders have none */
export const flattenItems = (
  items: Array<SidebarItem | SidebarFolder>,
): Array<SidebarItem> =>
  items.flatMap((item) =>
    isFolder(item) ? item.children : [item, ...(item.children ?? [])],
  );

/** Last path segment, the key of the item's label under `shell.nav` */
export const itemSegment = (item: SidebarItem) =>
  itemPath(item).split('/').pop()!;

/**
 * The longest path the pathname equals or sits under.
 * - `/periodic-testing/progression/user-1` → Progression
 * - `/periodic-testing/add-result` → Periodic Testing
 */
export function closestPath(
  pathname: string,
  paths: Array<string>,
): string | undefined {
  return paths
    .filter((path) => pathname === path || pathname.startsWith(`${path}/`))
    .sort((a, b) => b.length - a.length)[0];
}

export const getYearsActive = (locale: Locale) =>
  formatDistanceToNow(new Date(ESTABLISHED_DATE), {
    locale: locale === 'vi' ? vi : undefined,
  });

/** Minimal shape of `useTranslations('shell.nav')` */
type NavTranslator = {
  (key: never): string;
  has(key: never): boolean;
};

/**
 * - Resolves URL/resource segments via `shell.nav`
 * - Falls back to `toLabel` for unknown segments (e.g. IDs)
 */
export function navLabel(t: NavTranslator, segment: string): string {
  const key = segment as never;
  return t.has(key) ? t(key) : toLabel(segment);
}

export const SIDEBAR_GROUP: Array<SidebarGroup> = [
  {
    title: 'overview',
    hideTitle: true,
    items: [
      { icon: LayoutDashboard, resource: 'dashboard' },
      { icon: ChartColumn, resource: 'reports' },
    ],
  },
  {
    title: 'team',
    items: [
      { icon: UsersRound, resource: 'roster', searchable: true },
      { icon: BadgeCheck, resource: 'attendance', searchable: true },
      { icon: FileText, resource: 'registration', searchable: true },
      { icon: ShieldCheck, resource: 'team-rule' },
      { icon: Medal, resource: 'achievements' },
    ],
  },
  {
    title: 'training-games',
    items: [
      {
        icon: Dumbbell,
        resource: 'training',
        searchable: true,
        children: [
          {
            icon: Repeat,
            resource: 'training',
            path: '/training/templates',
            action: 'create',
            namespace: 'training.templates',
          },
        ],
      },
      { icon: GamepadDirectional, resource: 'matches', searchable: true },
      {
        icon: PersonStanding,
        resource: 'periodic-testing',
        searchable: true,
        children: [
          {
            icon: TrendingUp,
            resource: 'periodic-testing',
            path: '/periodic-testing/progression',
            namespace: 'periodicTesting.progression',
            searchable: true,
          },
          {
            icon: ListChecks,
            resource: 'periodic-testing',
            path: '/periodic-testing/test-types',
            action: 'create',
            namespace: 'periodicTesting.testTypes',
            searchable: true,
          },
        ],
      },
    ],
  },
  {
    title: 'club',
    items: [
      { icon: Package, resource: 'assets', searchable: true },
      { icon: Film, resource: 'documents', searchable: true },
      { icon: Swords, resource: 'teams', searchable: true },
      { icon: Trophy, resource: 'leagues', searchable: true },
      { icon: MapPinHouse, resource: 'locations', searchable: true },
      // Admin pages; hidden when none is allowed.
      {
        icon: Settings,
        label: 'administration',
        defaultOpen: true,
        children: [
          { icon: MailSearch, resource: 'emails', searchable: true },
          { icon: KeyRound, resource: 'accounts', searchable: true },
          { icon: ScrollText, resource: 'audit-logs', searchable: true },
        ],
      },
    ],
  },
];

// Hoisted so the memoized NavButton keeps a stable prop identity.
export const BUTTON_CONFIG = {
  // `sm` on phones keeps labels above the 12px group titles.
  size: { base: 'sm', mdTo2xl: 'md' },
  color: 'gray.700',
  _hover: { _icon: { animation: 'wiggle 1s linear infinite' } },
  _motionReduce: { _hover: { _icon: { animation: 'none' } } },
} as const;

/** Left inset shared by nav icons and group titles so they line up. */
export const NAV_INSET = 4;

/** Rail width animation; `AppShell` uses the same values for its grid column. */
export const SIDEBAR_DURATION = '0.3s';
export const SIDEBAR_EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';
export const SIDEBAR_TRANSITION = `${SIDEBAR_DURATION} ${SIDEBAR_EASING}`;

export const REDUCED_MOTION_CSS = {
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
} as const;

/** Cross-fade for labels, titles and separators when the rail toggles. */
export const FADE_CSS = {
  transition: `opacity 0.2s ${SIDEBAR_EASING}`,
  ...REDUCED_MOTION_CSS,
} as const;

/** Hide the scrollbar to keep the rail aligned without affecting scroll behavior. */
export const SCROLL_AREA_CSS = {
  scrollbarWidth: 'none',
  '&::-webkit-scrollbar': { display: 'none' },
} as const;
