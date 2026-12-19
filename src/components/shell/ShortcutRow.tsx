/**
 * @file Home's swipeable row of section shortcuts (phones only; rendered by DashboardPage).
 */
import { useNavigate } from 'react-router-dom';
import { navGroups } from './navConfig';
import { TileGrid } from './TileGrid';
import styles from './ShortcutRow.module.css';

const tiles = navGroups
  .flatMap(g => g.items)
  .filter(item => item.path !== '/')
  .map(item => ({ id: item.path, label: item.label, icon: item.icon }));

export function ShortcutRow() {
  const navigate = useNavigate();
  return (
    <div className={styles.row}>
      <TileGrid layout="row" aria-label="Shortcuts" tiles={tiles} onPick={t => navigate(t.id)} />
    </div>
  );
}
