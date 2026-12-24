/**
 * @file MarkButtons
 * @description The inline P / A / ½ / + buttons of one employee on one day (team-day screen).
 * Tapping a status sets it; tapping the marked status again clears the mark. An unmarked
 * working day reads as present (P pressed, `data-implicit`), and tapping it changes nothing.
 * On an off day nothing is pressed and "Off" shows; P then marks the off day as worked.
 * Leave and overtime are set from the sheet behind "+".
 */
import { Button, IconButton, StatusChip } from '../ui';
import type { AttendanceStatus } from '../../types';
import type { MarkChange } from './markChange';
import styles from './MarkButtons.module.css';

export type MarkButtonsProps = {
  name: string;
  status: AttendanceStatus | null;
  isOffDay: boolean;
  overtimeHours: number;
  onChange: (change: MarkChange) => void;
  onMore: () => void;
  disabled?: boolean;
  /** A request covering this day waits for a decision */
  pending?: boolean;
};

const BUTTONS: { status: AttendanceStatus; text: string; label: string }[] = [
  { status: 'present', text: 'P', label: 'Present' },
  { status: 'absent', text: 'A', label: 'Absent' },
  { status: 'half-day', text: '½', label: 'Half day' },
];

export function MarkButtons({
  name,
  status,
  isOffDay,
  overtimeHours,
  onChange,
  onMore,
  disabled = false,
  pending = false,
}: MarkButtonsProps) {
  const implicitPresent = status === null && !isOffDay;
  return (
    <div
      role="group"
      aria-label={pending ? `${name}, request pending` : name}
      data-pending={pending || undefined}
      className={styles.row}
    >
      <div className={styles.facts}>
        {status === null && isOffDay && <span className={styles.off}>Off</span>}
        {status === 'leave' && <StatusChip status="leave" />}
        {overtimeHours > 0 && <span className={`mono ${styles.ot}`}>{overtimeHours}h</span>}
      </div>
      <div className={styles.buttons}>
        {BUTTONS.map(b => {
          const marked = status === b.status;
          const implicit = b.status === 'present' && implicitPresent;
          return (
            <Button
              key={b.status}
              aria-label={b.label}
              aria-pressed={marked || implicit}
              data-implicit={implicit || undefined}
              disabled={disabled}
              className={styles.button}
              onClick={() => {
                if (implicit) return;
                onChange({ status: marked ? null : b.status });
              }}
            >
              {b.text}
            </Button>
          );
        })}
        <IconButton label={`More for ${name}`} icon="plus" disabled={disabled} onClick={onMore} />
      </div>
    </div>
  );
}
