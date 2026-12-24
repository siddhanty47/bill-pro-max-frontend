/**
 * @fileoverview The calendar inside DateInput and MonthInput
 * @description Day view: a month grid (Monday first) with keyboard moves,
 * previous/next month (buttons, PageUp/PageDown, a touch swipe) sliding in the
 * direction of travel, and Today / Yesterday chips. The month name opens the
 * month view (12 months of a year). Days and months outside `min`/`max` show
 * but can't be picked. Values are IST day keys (`YYYY-MM-DD`); in
 * `mode="month"` the value is a month key (`YYYY-MM`).
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { addDays, todayKey, weekdayOf } from '../../../utils/istDay';
import { Button } from '../Button';
import { IconButton } from '../IconButton';
import { SlideView, type SlideDirection } from '../SlideView';
import { useSwipe } from '../useSwipe';
import {
  addMonths,
  formatLongDay,
  formatMonthLabel,
  formatShortMonth,
  inRange,
  monthGrid,
} from './calendar';
import styles from './CalendarPanel.module.css';

export type CalendarPanelProps = {
  /** Day key (`mode="day"`) or month key (`mode="month"`); `''` for none. */
  value: string;
  min?: string;
  max?: string;
  onPick: (iso: string) => void;
  /** `month` shows only the month view and reports through `onMonthPick`. */
  mode?: 'day' | 'month';
  onMonthPick?: (month: string) => void;
  /** Focus the selected (or today's) day on mount. */
  autoFocus?: boolean;
};

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

const clampDay = (key: string, min?: string, max?: string) =>
  min && key < min ? min : max && key > max ? max : key;

export function CalendarPanel({
  value,
  min,
  max,
  onPick,
  mode = 'day',
  onMonthPick,
  autoFocus,
}: CalendarPanelProps) {
  const today = todayKey();
  const near = clampDay(today, min, max);
  const start = value ? value.slice(0, 7) : near.slice(0, 7);
  const [view, setView] = useState<'day' | 'month'>(mode);
  const [month, setMonth] = useState(start);
  const [year, setYear] = useState(Number(start.slice(0, 4)));
  const [direction, setDirection] = useState<SlideDirection>('next');
  const [focusDay, setFocusDay] = useState(
    mode === 'day' && value ? value : near.startsWith(start) ? near : `${start}-01`
  );
  // A value typed while the calendar is open: show its month (no remount, so focus stays put).
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    const target = value.slice(0, 7);
    if (mode === 'day' && value && target !== month) {
      setDirection(target > month ? 'next' : 'prev');
      setMonth(target);
      setFocusDay(value);
    }
  }
  const wantFocus = useRef(Boolean(autoFocus));
  const root = useRef<HTMLDivElement>(null);

  const minMonth = min?.slice(0, 7);
  const maxMonth = max?.slice(0, 7);

  const showMonth = (next: string, focus?: string) => {
    if (next !== month) setDirection(next > month ? 'next' : 'prev');
    setMonth(next);
    setFocusDay(focus ?? (value.slice(0, 7) === next ? value : `${next}-01`));
  };
  const stepMonth = (n: number) => {
    const next = addMonths(month, n);
    if (inRange(next, minMonth, maxMonth)) showMonth(next);
  };

  useEffect(() => {
    if (!wantFocus.current) return;
    wantFocus.current = false;
    if (view === 'month') {
      const months = root.current?.querySelectorAll<HTMLButtonElement>('button[aria-pressed]');
      const list = Array.from(months ?? []);
      (
        list.find(b => b.getAttribute('aria-pressed') === 'true') ?? list.find(b => !b.disabled)
      )?.focus();
      return;
    }
    root.current
      ?.querySelector<HTMLElement>(`[data-month="${month}"] [data-day="${focusDay}"]`)
      ?.focus();
  }, [focusDay, month, view]);

  const pickDay = (key: string) => {
    if (inRange(key, min, max)) onPick(key);
  };

  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(focusDay, -1),
      ArrowRight: () => addDays(focusDay, 1),
      ArrowUp: () => addDays(focusDay, -7),
      ArrowDown: () => addDays(focusDay, 7),
      Home: () => addDays(focusDay, -((weekdayOf(focusDay) + 6) % 7)),
      End: () => addDays(focusDay, 6 - ((weekdayOf(focusDay) + 6) % 7)),
      PageUp: () => shiftMonth(focusDay, -1),
      PageDown: () => shiftMonth(focusDay, 1),
    };
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pickDay(focusDay);
      return;
    }
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    const next = move();
    wantFocus.current = true;
    if (next.slice(0, 7) !== month) showMonth(next.slice(0, 7), next);
    else setFocusDay(next);
  };

  const yearInRange = (y: number) =>
    inRange(`${y}-12`, minMonth) && inRange(`${y}-01`, undefined, maxMonth);
  const stepYear = (n: number) => {
    if (yearInRange(year + n)) setYear(year + n);
  };
  const swipe = useSwipe({
    onPrev: () => (view === 'day' ? stepMonth(-1) : stepYear(-1)),
    onNext: () => (view === 'day' ? stepMonth(1) : stepYear(1)),
  });

  const pickMonth = (m: string) => {
    if (mode === 'month') {
      onMonthPick?.(m);
      return;
    }
    setView('day');
    showMonth(m);
  };

  if (view === 'month') {
    const selected = value.slice(0, 7);
    return (
      <div ref={root} className={styles.panel}>
        <div className={styles.header}>
          <IconButton
            icon="chevron-left"
            label="Previous year"
            size="sm"
            disabled={!yearInRange(year - 1)}
            onClick={() => setYear(y => y - 1)}
          />
          <span className={styles.title}>{year}</span>
          <IconButton
            icon="chevron-right"
            label="Next year"
            size="sm"
            disabled={!yearInRange(year + 1)}
            onClick={() => setYear(y => y + 1)}
          />
        </div>
        <div className={styles.months} data-no-swipe {...swipe}>
          {MONTHS.map(mm => {
            const key = `${year}-${mm}`;
            const allowed = inRange(key, minMonth, maxMonth);
            return (
              <button
                key={key}
                type="button"
                className={cx(
                  styles.month,
                  key === selected && styles.selected,
                  key === today.slice(0, 7) && styles.today
                )}
                aria-pressed={key === selected}
                disabled={!allowed}
                onClick={() => pickMonth(key)}
              >
                {formatShortMonth(key)}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const grid = monthGrid(month);
  const label = formatMonthLabel(month);
  return (
    <div ref={root} className={styles.panel}>
      <div className={styles.header}>
        <IconButton
          icon="chevron-left"
          label="Previous month"
          size="sm"
          disabled={!inRange(addMonths(month, -1), minMonth, maxMonth)}
          onClick={() => stepMonth(-1)}
        />
        <button
          type="button"
          className={styles.titleButton}
          aria-label="Choose month"
          onClick={() => {
            setYear(Number(month.slice(0, 4)));
            setView('month');
          }}
        >
          {label}
        </button>
        <IconButton
          icon="chevron-right"
          label="Next month"
          size="sm"
          disabled={!inRange(addMonths(month, 1), minMonth, maxMonth)}
          onClick={() => stepMonth(1)}
        />
      </div>
      <div className={styles.body} data-no-swipe {...swipe}>
        <SlideView viewKey={month} direction={direction}>
          <div
            role="grid"
            aria-label={label}
            data-month={month}
            className={styles.grid}
            onKeyDown={onGridKey}
          >
            <div role="row" className={styles.row}>
              {WEEKDAYS.map(d => (
                <span key={d} role="columnheader" className={styles.weekday}>
                  {d}
                </span>
              ))}
            </div>
            {Array.from({ length: 6 }, (_, w) => (
              <div key={w} role="row" className={styles.row}>
                {grid.slice(w * 7, w * 7 + 7).map(key => {
                  const allowed = inRange(key, min, max);
                  return (
                    <button
                      key={key}
                      type="button"
                      role="gridcell"
                      data-day={key}
                      data-outside={key.slice(0, 7) !== month || undefined}
                      aria-label={formatLongDay(key)}
                      aria-selected={key === value}
                      aria-current={key === today ? 'date' : undefined}
                      aria-disabled={!allowed || undefined}
                      tabIndex={key === focusDay ? 0 : -1}
                      className={cx(
                        styles.day,
                        key === value && styles.selected,
                        key === today && styles.today
                      )}
                      onClick={() => {
                        setFocusDay(key);
                        pickDay(key);
                      }}
                    >
                      {Number(key.slice(8))}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </SlideView>
      </div>
      <div className={styles.chips}>
        <Button
          size="sm"
          variant="secondary"
          disabled={!inRange(today, min, max)}
          onClick={() => onPick(today)}
        >
          Today
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={!inRange(addDays(today, -1), min, max)}
          onClick={() => onPick(addDays(today, -1))}
        >
          Yesterday
        </Button>
      </div>
    </div>
  );
}

/** The same day number `n` months away, clamped to that month's length. */
function shiftMonth(key: string, n: number): string {
  const target = addMonths(key.slice(0, 7), n);
  const last = monthGrid(target)
    .filter(d => d.startsWith(target))
    .pop()!;
  const day = `${target}-${key.slice(8)}`;
  return day > last ? last : day;
}
