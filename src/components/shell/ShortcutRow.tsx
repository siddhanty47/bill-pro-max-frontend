/**
 * @file Home's swipeable row of section shortcuts (phones only; rendered by DashboardPage).
 */
import { useNavigate } from 'react-router-dom';
import { useNavGroups } from './useNavGroups';
import { TileGrid } from './TileGrid';
import styles from './ShortcutRow.module.css';

export function ShortcutRow() {
  const navigate = useNavigate();
  const tiles = useNavGroups()
    .flatMap(g => g.items)
    .filter(item => item.path !== '/')
    .map(item => ({ id: item.path, label: item.label, icon: item.icon }));
  return (
    <div className={styles.row}>
      <TileGrid layout="row" aria-label="Shortcuts" tiles={tiles} onPick={t => navigate(t.id)} />
    </div>
  );
}
