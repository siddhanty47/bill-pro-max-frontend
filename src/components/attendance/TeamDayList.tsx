/**
 * @file TeamDayList
 * @description One row per employee for one day: name (link to the employee), policy, the
 * P / A / ½ / + buttons, overtime and note. A tap saves at once with an Undo toast; "+" opens
 * the day sheet (leave, overtime, note).
 */
import { useState, type KeyboardEvent } from 'react';
import { TextLink } from '../ui';
import type { TeamDay, TeamDayRow } from '../../types';
import { MarkButtons } from './MarkButtons';
import { DaySheet } from './DaySheet';
import { dayLabel } from './dayLabel';
import { restoreEntry, useSaveMarks } from './useSaveMarks';
import { changeMessage, type MarkChange } from './markChange';
import { keyChange, typing } from './keyChange';
import styles from './TeamDayList.module.css';

export type TeamDayListProps = {
  businessId: string;
  day: TeamDay;
  /** Desktop: the employee whose month shows beside the list; arrows move it */
  selectedId?: string;
  onSelect?: (employeeId: string) => void;
};

export function TeamDayList({ businessId, day, selectedId, onSelect }: TeamDayListProps) {
  const { save } = useSaveMarks(businessId);
  const [sheetFor, setSheetFor] = useState<TeamDayRow | null>(null);

  const apply = (row: TeamDayRow, change: MarkChange) => {
    void save(
      [{ employeeId: row.employeeId, date: day.date, ...change }],
      changeMessage(row.name, change),
      [restoreEntry(row.employeeId, day.date, row)]
    );
  };

  const rowOf = (target: EventTarget): number => {
    const li = target instanceof HTMLElement ? target.closest('li[data-employee]') : null;
    const id = li?.getAttribute('data-employee');
    return day.rows.findIndex(r => r.employeeId === (id ?? selectedId));
  };

  const focusRow = (index: number) => {
    const row = day.rows[index];
    if (!row) return;
    onSelect?.(row.employeeId);
    document.querySelector<HTMLElement>(`li[data-employee="${row.employeeId}"] button`)?.focus();
  };

  // Desktop keys, only while focus is in this list: arrows move, P/A/H/L set, digits = OT hours
  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    if (!onSelect || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    const index = rowOf(e.target);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      focusRow(index + (e.key === 'ArrowDown' ? 1 : -1));
      return;
    }
    const row = day.rows[index];
    const change = row && keyChange(row, e.key);
    if (!row || !change) return;
    e.preventDefault();
    apply(row, change);
  };

  return (
    <>
      <ul
        className={styles.list}
        aria-label={`Team on ${dayLabel(day.date)}`}
        onKeyDown={onKeyDown}
      >
        {day.rows.map(row => (
          <li
            key={row.employeeId}
            data-employee={row.employeeId}
            aria-current={onSelect && row.employeeId === selectedId ? true : undefined}
            className={`${styles.row} ${onSelect && row.employeeId === selectedId ? styles.selected : ''}`}
            onClick={() => onSelect?.(row.employeeId)}
            onFocus={() => {
              if (row.employeeId !== selectedId) onSelect?.(row.employeeId);
            }}
          >
            <div className={styles.who}>
              <TextLink to={`/team/employees/${row.employeeId}`}>{row.name}</TextLink>
              <span className={styles.meta}>
                {row.policyName}
                {row.notes && ` · ${row.notes}`}
              </span>
            </div>
            <MarkButtons
              name={row.name}
              status={row.status}
              isOffDay={row.isOffDay}
              overtimeHours={row.overtimeHours}
              pending={Boolean(row.pendingRequestId)}
              onChange={change => apply(row, change)}
              onMore={() => setSheetFor(row)}
            />
          </li>
        ))}
      </ul>
      <DaySheet
        isOpen={sheetFor !== null}
        onClose={() => setSheetFor(null)}
        title={sheetFor ? `${sheetFor.name} · ${dayLabel(day.date)}` : ''}
        status={sheetFor?.status ?? null}
        overtimeHours={sheetFor?.overtimeHours ?? 0}
        notes={sheetFor?.notes ?? ''}
        shiftHours={sheetFor?.shiftHours ?? 9}
        onSave={change => {
          if (sheetFor) apply(sheetFor, change);
          setSheetFor(null);
        }}
      />
    </>
  );
}
