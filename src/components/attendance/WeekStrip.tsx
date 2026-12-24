/**
 * @file WeekStrip
 * @description Header of the team-day screen: a month picker, previous / next week, and the
 * seven days (Monday to Sunday) of the selected week. A red dot marks a day with anyone absent,
 * on half day or on leave; a blue dot a day with overtime. Days off under the default policy
 * and holidays are dimmed (the holiday name is in the day's accessible name). Swiping the strip
 * sideways moves a week. The day cells are this component's own buttons (a calendar cell is not
 * a kit pattern), like the employee month grid.
 */
import { useRef } from 'react';
import { Dot, Field, IconButton, Input } from '../ui';
import type { AttendanceMarks } from '../../types';
import { addDays, weekDays, weekdayOf } from '../../utils/istDay';
import { dayLabel, weekdayShort } from './dayLabel';
import styles from './WeekStrip.module.css';

export type WeekStripProps = {
  selected: string;
  marks?: AttendanceMarks;
  onSelect: (date: string) => void;
};

const SWIPE_PX = 50;

export function WeekStrip({ selected, marks, onSelect }: WeekStripProps) {
  const startX = useRef<number | null>(null);
  const counts = new Map((marks?.days ?? []).map(d => [d.date, d]));
  const holidays = new Map((marks?.holidays ?? []).map(h => [h.date, h.name]));
  const offs = marks?.weeklyOffs ?? [];

  return (
    <div className={styles.strip}>
      <div className={styles.top}>
        <Field label="Month" className={styles.month}>
          <Input
            type="month"
            value={selected.slice(0, 7)}
            onChange={e => {
              if (/^\d{4}-\d{2}$/.test(e.target.value)) onSelect(`${e.target.value}-01`);
            }}
          />
        </Field>
        <div className={styles.nav}>
          <IconButton
            label="Previous week"
            icon="chevron-left"
            onClick={() => onSelect(addDays(selected, -7))}
          />
          <IconButton
            label="Next week"
            icon="chevron-right"
            onClick={() => onSelect(addDays(selected, 7))}
          />
        </div>
      </div>
      <div
        role="group"
        aria-label="Week"
        className={styles.days}
        onPointerDown={e => {
          startX.current = e.clientX;
        }}
        onPointerUp={e => {
          if (startX.current === null) return;
          const dx = e.clientX - startX.current;
          startX.current = null;
          if (Math.abs(dx) < SWIPE_PX) return;
          onSelect(addDays(selected, dx < 0 ? 7 : -7));
        }}
      >
        {weekDays(selected).map(day => {
          const c = counts.get(day);
          const away = c ? c.absent + c.halfDay + c.leave : 0;
          const holiday = holidays.get(day);
          const off = Boolean(holiday) || offs.includes(weekdayOf(day));
          const parts = [dayLabel(day)];
          if (holiday) parts.push(holiday);
          if (c?.absent) parts.push(`${c.absent} absent`);
          if (c?.halfDay) parts.push(`${c.halfDay} on half day`);
          if (c?.leave) parts.push(`${c.leave} on leave`);
          if (c && c.overtimeHours > 0) parts.push('overtime');
          return (
            <button
              key={day}
              type="button"
              aria-pressed={day === selected}
              aria-label={parts.join(', ')}
              title={holiday}
              data-off={off || undefined}
              className={[styles.day, off ? styles.off : '', day === selected ? styles.on : '']
                .filter(Boolean)
                .join(' ')}
              onClick={() => onSelect(day)}
            >
              <span className={styles.weekday}>{weekdayShort(day)}</span>
              <span className={`mono ${styles.date}`}>{Number(day.slice(8))}</span>
              <span className={styles.dots}>
                {away > 0 && (
                  <span data-dot="away">
                    <Dot tone="danger" />
                  </span>
                )}
                {c && c.overtimeHours > 0 && (
                  <span data-dot="ot">
                    <Dot tone="info" />
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
