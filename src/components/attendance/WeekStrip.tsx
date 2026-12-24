/**
 * @file WeekStrip
 * @description Header of the team-day screen: a month picker, previous / next week, and the
 * seven days (Monday to Sunday) of the selected week. A red dot marks a day with anyone absent,
 * on half day or on leave; a blue dot a day with overtime. Days off under the default policy
 * and holidays are dimmed (the holiday name is in the day's accessible name). A touch swipe on
 * the strip moves a week (the days follow the finger), and a new week slides in from the side
 * it comes from. The day cells are this component's own buttons (a calendar cell is not
 * a kit pattern), like the employee month grid.
 */
import { useCallback, useRef, useState } from 'react';
import {
  Dot,
  Field,
  IconButton,
  MonthInput,
  SlideView,
  setSlideDrag,
  useSwipe,
  type SlideDirection,
} from '../ui';
import type { AttendanceMarks } from '../../types';
import { addDays, weekDays, weekStart, weekdayOf } from '../../utils/istDay';
import { dayLabel, weekdayShort } from './dayLabel';
import styles from './WeekStrip.module.css';

export type WeekStripProps = {
  selected: string;
  marks?: AttendanceMarks;
  onSelect: (date: string) => void;
};

export function WeekStrip({ selected, marks, onSelect }: WeekStripProps) {
  const week = weekStart(selected);
  const [shown, setShown] = useState<{ week: string; direction: SlideDirection }>({
    week,
    direction: 'next',
  });
  if (shown.week !== week) setShown({ week, direction: week > shown.week ? 'next' : 'prev' });

  const track = useRef<HTMLDivElement | null>(null);
  const dragRef = useCallback((el: HTMLDivElement | null) => {
    track.current = el;
  }, []);
  const swipe = useSwipe({
    onPrev: () => onSelect(addDays(selected, -7)),
    onNext: () => onSelect(addDays(selected, 7)),
    onDrag: dx => setSlideDrag(track.current, dx),
  });
  const counts = new Map((marks?.days ?? []).map(d => [d.date, d]));
  const holidays = new Map((marks?.holidays ?? []).map(h => [h.date, h.name]));
  const offs = marks?.weeklyOffs ?? [];

  return (
    <div className={styles.strip}>
      <div className={styles.top}>
        <Field label="Month" className={styles.month}>
          <MonthInput value={selected.slice(0, 7)} onChange={m => onSelect(`${m}-01`)} />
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
      {/* data-no-swipe: the strip's own swipe moves weeks; a tab swipe around it leaves it alone. */}
      <div className={styles.swipe} data-no-swipe {...swipe}>
        <SlideView viewKey={week} direction={shown.direction} dragRef={dragRef}>
          <div role="group" aria-label="Week" className={styles.days}>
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
        </SlideView>
      </div>
    </div>
  );
}
