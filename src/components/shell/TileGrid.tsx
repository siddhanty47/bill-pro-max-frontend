/**
 * @file Grid (or one swipeable row) of icon tiles: the phone + sheet, the Menu panel and the
 * Home shortcut row.
 */
import { Icon, NavCount, type IconName } from '../ui';
import type { NavCountSpec } from './navConfig';
import styles from './TileGrid.module.css';

export type Tile = { id: string; label: string; icon: IconName; count?: NavCountSpec };

export type TileGridProps = {
  tiles: Tile[];
  onPick: (tile: Tile) => void;
  /** grid: 3 or 4 columns; row: one horizontal scrolling row */
  layout?: 'grid' | 'row';
  columns?: 3 | 4;
  'aria-label'?: string;
};

export function TileGrid({
  tiles,
  onPick,
  layout = 'grid',
  columns = 4,
  'aria-label': ariaLabel,
}: TileGridProps) {
  const cls = [
    styles.tiles,
    layout === 'row' ? styles.row : columns === 3 ? styles.cols3 : styles.cols4,
  ].join(' ');
  return (
    <ul className={cls} aria-label={ariaLabel}>
      {tiles.map(t => (
        <li key={t.id}>
          <button type="button" className={styles.tile} onClick={() => onPick(t)}>
            <span className={styles.iconBox}>
              <Icon name={t.icon} size={22} />
            </span>
            <span className={styles.label}>{t.label}</span>
            {/* After the label so the tile's name reads "Bills, 2 overdue bills". */}
            {t.count && (
              <span className={styles.count}>
                {/* Number only: a word ("230 overdue") is too wide for a tile and overlaps. */}
                <NavCount {...t.count} label={undefined} />
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
