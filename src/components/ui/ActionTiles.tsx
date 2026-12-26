import { ActionMenu, type ActionItem } from './ActionMenu';
import { Icon, type IconName } from './Icon';
import styles from './ActionTiles.module.css';

export type ActionTilesProps = {
  /** Most used first; destructive ones are always moved last */
  items: ActionItem[];
  /** Accessible name of the row (default "Actions") */
  label?: string;
};

/** Tiles in the row; with more actions the last tile is "More". */
const MAX = 4;

function Tile({
  icon,
  text,
  danger,
  ...button
}: {
  icon: IconName;
  text: string;
  danger?: boolean;
  onClick: () => void;
  'aria-label'?: string;
  'aria-haspopup'?: 'dialog';
}) {
  return (
    <button
      type="button"
      className={[styles.tile, danger ? styles.danger : ''].filter(Boolean).join(' ')}
      {...button}
    >
      <span className={styles.box}>
        <Icon name={icon} size={20} />
      </span>
      {text}
    </button>
  );
}

/**
 * A record's actions on phones, in sight and in words under its key facts. Up to four tiles;
 * past that, three tiles and a "More" tile that opens the rest in a sheet. An unavailable
 * action goes to the sheet, where there is room to say why.
 */
export function ActionTiles({ items, label = 'Actions' }: ActionTilesProps) {
  if (items.length === 0) return null;
  const ordered = [
    ...items.filter(i => i.tone !== 'danger'),
    ...items.filter(i => i.tone === 'danger'),
  ];
  const usable = ordered.filter(i => !i.disabled);
  const fits = usable.length === ordered.length && ordered.length <= MAX;
  const shown = fits ? ordered : usable.slice(0, MAX - 1);
  const rest = ordered.filter(i => !shown.includes(i));
  return (
    <ul className={styles.tiles} aria-label={label}>
      {shown.map(item => (
        <li key={item.id}>
          <Tile
            icon={item.icon ?? 'chevron-right'}
            text={item.short ?? item.label}
            danger={item.tone === 'danger'}
            aria-label={item.short ? item.label : undefined}
            onClick={item.onSelect}
          />
        </li>
      ))}
      {rest.length > 0 && (
        <li>
          <ActionMenu
            items={rest}
            sheetTrigger={open => (
              <Tile
                icon="more"
                text="More"
                aria-label="More actions"
                aria-haspopup="dialog"
                onClick={open}
              />
            )}
          />
        </li>
      )}
    </ul>
  );
}
