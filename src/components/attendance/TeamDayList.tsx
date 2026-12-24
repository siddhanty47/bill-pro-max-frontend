/**
 * @file TeamDayList
 * @description One row per employee for one day: name (link to the employee), policy, the
 * P / A / ½ / + buttons, overtime and note. A tap saves at once with an Undo toast; "+" opens
 * the day sheet (leave, overtime, note).
 */
import { useState } from 'react';
import { TextLink } from '../ui';
import type { TeamDay, TeamDayRow } from '../../types';
import { MarkButtons } from './MarkButtons';
import { DaySheet } from './DaySheet';
import { dayLabel } from './dayLabel';
import { restoreEntry, useSaveMarks } from './useSaveMarks';
import { changeMessage, type MarkChange } from './markChange';
import styles from './TeamDayList.module.css';

export type TeamDayListProps = {
  businessId: string;
  day: TeamDay;
};

export function TeamDayList({ businessId, day }: TeamDayListProps) {
  const { save } = useSaveMarks(businessId);
  const [sheetFor, setSheetFor] = useState<TeamDayRow | null>(null);

  const apply = (row: TeamDayRow, change: MarkChange) => {
    void save(
      [{ employeeId: row.employeeId, date: day.date, ...change }],
      changeMessage(row.name, change),
      [restoreEntry(row.employeeId, day.date, row)]
    );
  };

  return (
    <>
      <ul className={styles.list} aria-label={`Team on ${dayLabel(day.date)}`}>
        {day.rows.map(row => (
          <li key={row.employeeId} className={styles.row}>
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
