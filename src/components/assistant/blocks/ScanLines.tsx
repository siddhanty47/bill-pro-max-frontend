import type { Inventory } from '../../../types';
import { Button, IconButton, Input, Select } from '../../ui';
import type { Line } from './scanRows';
import styles from './ScanReview.module.css';

export interface ScanLinesProps {
  legend: string;
  /** Names the controls: "Item" gives "Item 1", "Quantity 1", "Remove item 1" */
  noun: 'Item' | 'Damaged item';
  lines: Line[];
  inventory: Inventory[];
  onChange: (lines: Line[]) => void;
}

/** Item + quantity lines of a scanned challan. */
export function ScanLines({ legend, noun, lines, inventory, onChange }: ScanLinesProps) {
  const lower = noun.toLowerCase();
  const setLine = (i: number, patch: Partial<Line>) =>
    onChange(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)));

  return (
    <fieldset className={styles.lines}>
      <legend className={styles.legend}>{legend}</legend>
      {lines.map((l, i) => (
        <div key={i} className={styles.itemLine}>
          <Select
            aria-label={`${noun} ${i + 1}`}
            value={l.itemId}
            onChange={e => setLine(i, { itemId: e.target.value })}
          >
            <option value="">
              {l.read ? `Pick an item (photo says ${l.read})` : 'Pick an item'}
            </option>
            {inventory.map(item => (
              <option key={item._id} value={item._id}>
                {item.code} · {item.name}
              </option>
            ))}
          </Select>
          <Input
            aria-label={noun === 'Item' ? `Quantity ${i + 1}` : `Damaged quantity ${i + 1}`}
            inputMode="numeric"
            mono
            value={l.quantity}
            onChange={e => setLine(i, { quantity: e.target.value })}
          />
          <IconButton
            icon="close"
            label={`Remove ${lower} ${i + 1}`}
            onClick={() => onChange(lines.filter((_, k) => k !== i))}
          />
        </div>
      ))}
      <Button
        size="sm"
        icon="plus"
        onClick={() => onChange([...lines, { itemId: '', quantity: '1' }])}
      >
        Add {lower}
      </Button>
    </fieldset>
  );
}
