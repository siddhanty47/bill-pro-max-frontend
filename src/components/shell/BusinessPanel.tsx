/**
 * @file The Menu's Business screen: opens over the Menu in the same place, and back returns to the
 * Menu. Every business the user has (the open one ticked), then its settings and Add business.
 */
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useMyMembership } from '../../hooks/useMyMembership';
import { statusLabel } from '../ui/status';
import { BusinessAvatar } from './avatars';
import { FullScreenPanel } from './FullScreenPanel';
import { MenuList, type MenuRow } from './MenuList';
import { usePhonePanel } from './usePhonePanel';
import { useSwitchBusiness } from './useSwitchBusiness';

export function BusinessPanel({ onClose }: { onClose: () => void }) {
  const { businesses, currentBusinessId } = useCurrentBusiness();
  const { role } = useMyMembership();
  const { goFromPanel, goDeeper, closeAll } = usePhonePanel();
  const switchTo = useSwitchBusiness();

  const rows = businesses.map((b): MenuRow => {
    const current = b._id === currentBusinessId;
    return {
      kind: 'identity',
      id: b._id,
      label: b.name,
      detail: current && role ? statusLabel(role) : undefined,
      avatar: <BusinessAvatar business={b} />,
      current,
      onSelect: () => (current ? closeAll() : switchTo(b._id)),
    };
  });
  const manage: MenuRow[] = [
    {
      kind: 'link',
      id: 'settings',
      label: 'Business settings',
      icon: 'settings',
      onSelect: () => goDeeper('/business'),
    },
    {
      kind: 'link',
      id: 'add',
      label: 'Add business',
      icon: 'plus',
      onSelect: () => goFromPanel('/?new=business'),
    },
  ];
  const canManage = role === 'owner' || role === 'manager';

  return (
    <FullScreenPanel title="Business" closeLabel="Back to Menu" onClose={onClose}>
      <MenuList
        sections={[
          { id: 'list', label: 'Your businesses', tint: 'neutral', rows },
          {
            id: 'manage',
            tint: 'neutral',
            rows: canManage ? manage : manage.filter(r => r.id === 'add'),
          },
        ]}
      />
    </FullScreenPanel>
  );
}
