/**
 * @file Phone Menu: every section as a row in grouped cards (like the desktop sidebar), with its
 * count in words, then a phone-only Settings card (business settings, theme, log out).
 */
import { useGetNavCountsQuery } from '../../api/dashboardApi';
import { useAuth } from '../../hooks/useAuth';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useMyMembership } from '../../hooks/useMyMembership';
import { useTheme } from '../../theme/useTheme';
import { THEME_PREFERENCES, type ThemePreference } from '../../theme/theme';
import { SegmentedControl } from '../ui';
import { FullScreenPanel } from './FullScreenPanel';
import { MenuList, type MenuRow, type MenuSection } from './MenuList';
import { NAV_COUNTS_POLL_MS } from './navConfig';
import { useNavGroups } from './useNavGroups';
import { usePhonePanel } from './usePhonePanel';

const THEME_OPTION_LABEL: Record<ThemePreference, string> = {
  system: 'Device',
  light: 'Light',
  dark: 'Dark',
};

export function MenuPanel({ onClose }: { onClose: () => void }) {
  const { currentBusinessId } = useCurrentBusiness();
  const membership = useMyMembership();
  const { data: counts } = useGetNavCountsQuery(currentBusinessId ?? '', {
    skip: !currentBusinessId || membership.isLoading || membership.role === 'employee',
    pollingInterval: NAV_COUNTS_POLL_MS,
  });
  const { goFromPanel } = usePhonePanel();
  const navGroups = useNavGroups();
  const { logout } = useAuth();
  const { preference, setPreference } = useTheme();
  const canManage = membership.role === 'owner' || membership.role === 'manager';

  const sections: MenuSection[] = navGroups.map((group, i) => ({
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

  const settings: MenuRow[] = [
    ...(canManage
      ? [
          {
            kind: 'link',
            id: 'business',
            label: 'Business settings',
            icon: 'settings',
            onSelect: () => goFromPanel('/business'),
          } satisfies MenuRow,
        ]
      : []),
    {
      kind: 'control',
      id: 'theme',
      label: 'Theme',
      icon: 'theme',
      control: (
        <SegmentedControl
          size="sm"
          label="Theme"
          value={preference}
          onChange={setPreference}
          options={THEME_PREFERENCES.map(p => ({ value: p, label: THEME_OPTION_LABEL[p] }))}
        />
      ),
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
