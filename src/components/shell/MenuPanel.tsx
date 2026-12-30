/**
 * @file Phone Menu: who is signed in and which business is open, then every section as a row in
 * grouped cards (like the desktop sidebar) with its count in words, then a phone-only Settings card
 * (business settings, theme, log out).
 */
import { useGetNavCountsQuery } from '../../api/dashboardApi';
import { useAuth } from '../../hooks/useAuth';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useMyMembership } from '../../hooks/useMyMembership';
import { statusLabel } from '../ui/status';
import { BusinessAvatar, UserAvatar } from './avatars';
import { FullScreenPanel } from './FullScreenPanel';
import { MenuList, type MenuRow, type MenuSection } from './MenuList';
import { NAV_COUNTS_POLL_MS } from './navConfig';
import { useNavGroups } from './useNavGroups';
import { ThemeChoice } from './ThemeChoice';
import { usePhonePanel } from './usePhonePanel';

export function MenuPanel({ onClose }: { onClose: () => void }) {
  const { currentBusinessId, currentBusiness, hasMultipleBusinesses } = useCurrentBusiness();
  const membership = useMyMembership();
  const { data: counts } = useGetNavCountsQuery(currentBusinessId ?? '', {
    skip: !currentBusinessId || membership.isLoading || membership.role === 'employee',
    pollingInterval: NAV_COUNTS_POLL_MS,
  });
  const { goFromPanel, goDeeper, openOver } = usePhonePanel();
  const navGroups = useNavGroups();
  const { user, logout } = useAuth();
  const canManage = membership.role === 'owner' || membership.role === 'manager';

  const name = user?.name?.trim();
  const profile: MenuRow[] = [
    {
      kind: 'identity',
      id: 'account',
      label: name || user?.email || 'Account',
      detail: name && name !== user?.email ? user?.email : undefined,
      avatar: <UserAvatar user={user} />,
      onSelect: () => goDeeper('/profile'),
    },
  ];
  if (currentBusiness) {
    profile.push({
      kind: 'identity',
      id: 'current-business',
      label: currentBusiness.name,
      detail: membership.role && statusLabel(membership.role),
      avatar: <BusinessAvatar business={currentBusiness} />,
      action: hasMultipleBusinesses ? 'Switch' : undefined,
      onSelect: () => openOver('businesses'),
    });
  }

  const navSections: MenuSection[] = navGroups.map((group, i) => ({
    id: group.label ?? `group-${i}`,
    label: group.label,
    tint: group.tint ?? 'neutral',
    rows: group.items.map(item => ({
      kind: 'link',
      id: item.path,
      label: item.label,
      icon: item.icon,
      count: counts && item.count ? item.count(counts) : undefined,
      onSelect: () => goFromPanel(item.path),
    })),
  }));

  const sections: MenuSection[] = [
    { id: 'profile', label: 'Profile', tint: 'neutral', rows: profile },
    ...navSections,
  ];

  const settings: MenuRow[] = [
    ...(canManage
      ? [
          {
            kind: 'link',
            id: 'business',
            label: 'Business settings',
            icon: 'settings',
            onSelect: () => goDeeper('/business'),
          } satisfies MenuRow,
        ]
      : []),
    {
      kind: 'control',
      id: 'theme',
      label: 'Theme',
      icon: 'theme',
      control: <ThemeChoice />,
    },
    {
      kind: 'link',
      id: 'logout',
      label: 'Log out',
      icon: 'logout',
      tone: 'danger',
      chevron: false,
      onSelect: () => void logout(),
    },
  ];
  // Wait for the role: Business settings appearing late would push Log out under a tap.
  if (!membership.isLoading) {
    sections.push({ id: 'settings', label: 'Settings', tint: 'neutral', rows: settings });
  }

  return (
    <FullScreenPanel title="Menu" onClose={onClose}>
      <MenuList sections={sections} />
    </FullScreenPanel>
  );
}
