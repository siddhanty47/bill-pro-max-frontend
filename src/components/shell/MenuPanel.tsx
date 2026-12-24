/**
 * @file Phone Menu: every section as a tile, grouped like the desktop sidebar, with its count.
 */
import { useGetNavCountsQuery } from '../../api/dashboardApi';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useMyMembership } from '../../hooks/useMyMembership';
import { FullScreenPanel } from './FullScreenPanel';
import { NAV_COUNTS_POLL_MS } from './navConfig';
import { useNavGroups } from './useNavGroups';
import { TileGrid, type Tile } from './TileGrid';
import { usePhonePanel } from './usePhonePanel';
import styles from './MenuPanel.module.css';

export function MenuPanel({ onClose }: { onClose: () => void }) {
  const { currentBusinessId } = useCurrentBusiness();
  const membership = useMyMembership();
  const { data: counts } = useGetNavCountsQuery(currentBusinessId ?? '', {
    skip: !currentBusinessId || membership.isLoading || membership.role === 'employee',
    pollingInterval: NAV_COUNTS_POLL_MS,
  });
  const { goFromPanel } = usePhonePanel();
  const navGroups = useNavGroups();

  return (
    <FullScreenPanel title="Menu" onClose={onClose}>
      {navGroups.map((group, i) => {
        const tiles: Tile[] = group.items.map(item => ({
          id: item.path,
          label: item.label,
          icon: item.icon,
          count: counts && item.count ? item.count(counts) : undefined,
        }));
        return (
          <section key={group.label ?? i} className={styles.group}>
            {group.label && <h3 className={styles.heading}>{group.label}</h3>}
            <TileGrid columns={4} tiles={tiles} onPick={t => goFromPanel(t.id)} />
          </section>
        );
      })}
    </FullScreenPanel>
  );
}
