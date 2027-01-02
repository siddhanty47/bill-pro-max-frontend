/**
 * @file The app's sections, shared by the desktop sidebar, the phone Menu panel and the
 * Home shortcut row.
 */
import type { IconName } from '../ui';
import type { Role } from '../../access/permissions';
import type { NavCounts } from '../../types';

export type NavCountSpec = {
  value?: number;
  label?: string;
  tone?: 'neutral' | 'danger';
  description?: string;
};
export type NavItem = {
  path: string;
  label: string;
  icon: IconName;
  count?: (c: NavCounts) => NavCountSpec | undefined;
  /** Shown only to a login linked to an employee; the only kind the `employee` role sees */
  linkedOnly?: boolean;
  /** Shown only to the people who run BillProMax (`user.platformAdmin`) */
  platformOnly?: boolean;
};
/** Colour of a group's icon chips in the phone Menu (tokens `--tint-*` in globals.css; `accent` = brand green). */
export type MenuTint = 'accent' | 'teal' | 'blue' | 'amber' | 'neutral';
export type NavGroup = { label?: string; tint?: MenuTint; items: NavItem[] };

/** Sidebar badge refresh interval. */
export const NAV_COUNTS_POLL_MS = 5 * 60_000;

/** App sections: the desktop sidebar, the phone Menu and the Home shortcut row. Add a page here (and its route in App.tsx). */
export const navGroups: NavGroup[] = [
  { tint: 'accent', items: [{ path: '/', label: 'Dashboard', icon: 'dashboard' }] },
  {
    label: 'Yard',
    tint: 'teal',
    items: [
      {
        path: '/inventory',
        label: 'Inventory',
        icon: 'inventory',
        count: c => ({ value: c.inventory }),
      },
      { path: '/parties', label: 'Parties', icon: 'parties', count: c => ({ value: c.parties }) },
      {
        path: '/agreements',
        label: 'Agreements',
        icon: 'agreements',
        count: c => ({ value: c.agreements }),
      },
    ],
  },
  {
    label: 'Paperwork',
    tint: 'blue',
    items: [
      {
        path: '/challans',
        label: 'Challans',
        icon: 'challans',
        count: c => ({ value: c.draftChallans, label: 'draft', description: 'draft challans' }),
      },
      {
        path: '/bills',
        label: 'Bills',
        icon: 'bills',
        // One pill: overdue money first, then last month's sites with no bill yet
        count: c =>
          !c.overdueBills && c.notBilledLastMonth
            ? {
                value: c.notBilledLastMonth,
                label: 'to bill',
                description: 'sites not billed last month',
              }
            : {
                value: c.overdueBills,
                label: 'overdue',
                tone: 'danger',
                description: 'overdue bills',
              },
      },
      {
        path: '/bill-notes',
        label: 'Notes',
        icon: 'notes',
        count: c => ({ value: c.draftNotes, label: 'draft', description: 'draft notes' }),
      },
      { path: '/transactions', label: 'Transactions', icon: 'payments' },
      { path: '/purchases', label: 'Purchases', icon: 'purchases' },
    ],
  },
  {
    label: 'Business',
    tint: 'amber',
    items: [
      { path: '/reports', label: 'Reports', icon: 'reports' },
      { path: '/team', label: 'Team', icon: 'team' },
      { path: '/attendance', label: 'Attendance', icon: 'calendar' },
      { path: '/my-attendance', label: 'My attendance', icon: 'calendar', linkedOnly: true },
      { path: '/year-close', label: 'Year close', icon: 'lock' },
      { path: '/learn', label: 'Learn', icon: 'help' },
      {
        path: '/assistant-feedback',
        label: 'Assistant feedback',
        icon: 'thumb-up',
        platformOnly: true,
      },
    ],
  },
];

const allItems = navGroups.flatMap(g => g.items);

type RoleGroup = { label?: string; tint: MenuTint; paths: string[] };

/**
 * Roles with a menu of their own, their daily work first. Owners and managers get `navGroups`.
 * `useNavGroups` still drops what the role may not open (`access/pages.ts`).
 */
const ROLE_MENUS: Partial<Record<Role, RoleGroup[]>> = {
  accountant: [
    { tint: 'accent', paths: ['/'] },
    {
      label: 'Money',
      tint: 'blue',
      paths: ['/bills', '/bill-notes', '/transactions', '/purchases'],
    },
    { label: 'Books', tint: 'amber', paths: ['/reports', '/year-close'] },
    {
      label: 'Look up',
      tint: 'teal',
      paths: ['/parties', '/agreements', '/challans', '/inventory'],
    },
  ],
  viewer: [
    { tint: 'accent', paths: ['/'] },
    {
      label: 'GST and books',
      tint: 'blue',
      paths: ['/reports', '/bills', '/bill-notes', '/purchases', '/transactions', '/year-close'],
    },
    {
      label: 'Look up',
      tint: 'teal',
      paths: ['/parties', '/agreements', '/challans', '/inventory'],
    },
  ],
  staff: [
    { tint: 'accent', paths: ['/'] },
    { label: 'Yard', tint: 'teal', paths: ['/challans', '/inventory', '/parties'] },
  ],
  employee: [],
};
const MORE: RoleGroup = {
  label: 'More',
  tint: 'neutral',
  paths: ['/my-attendance', '/learn', '/assistant-feedback'],
};

/** The sections of a role, in its own order. */
export function navGroupsFor(role: Role | undefined): NavGroup[] {
  const menu = role && ROLE_MENUS[role];
  if (!menu) return navGroups;
  const item = (path: string): NavItem => {
    const found = allItems.find(i => i.path === path)!;
    // Only owners, managers and accountants open the dashboard; the others have a home of their own
    return path === '/' && role !== 'accountant' ? { ...found, label: 'Home' } : found;
  };
  return [...menu, MORE].map(({ paths, ...group }) => ({ ...group, items: paths.map(item) }));
}

/** Label of the section a path belongs to (longest matching prefix; '/' only matches itself). */
export function sectionLabelFor(pathname: string): string | null {
  let best: NavItem | null = null;
  for (const item of allItems) {
    const match =
      item.path === '/'
        ? pathname === '/'
        : pathname === item.path || pathname.startsWith(`${item.path}/`);
    if (match && (!best || item.path.length > best.path.length)) best = item;
  }
  return best?.label ?? null;
}

/** `text` = number + word; `number` is drawn in mono, `word` in the text font. */
export type MenuCount = {
  text: string;
  number: string;
  word?: string;
  tone: 'muted' | 'danger' | 'warning';
};

/** A section's count as phone Menu row text ("170 overdue", "3 drafts"); null when there is nothing to show. */
export function menuCount(spec?: NavCountSpec): MenuCount | null {
  const value = spec?.value;
  if (!value) return null;
  const n = value > 999 ? '999+' : String(value);
  const label = spec.label === 'draft' && value !== 1 ? 'drafts' : spec.label;
  const tone = spec.tone === 'danger' ? 'danger' : spec.label === 'to bill' ? 'warning' : 'muted';
  return { text: label ? `${n} ${label}` : n, number: n, word: label, tone };
}
