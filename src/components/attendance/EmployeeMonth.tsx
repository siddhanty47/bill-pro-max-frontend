/**
 * @file EmployeeMonth
 * @description One employee's month: totals (worked, overtime, due), a Monday-first calendar
 * with each day's mark (absent, half day, paid / unpaid leave, overtime, off day worked,
 * holiday; off days hatched, future days muted but tappable, e.g. for planned leave), and the salary breakdown.
 * Tap a day to open the day sheet. Long-press a day (or Shift+click) to select several days
 * and set them at once; Esc ends the selection.
 */
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { useGetEmployeeMonthQuery } from '../../api/attendanceApi';
import { useGetMyAttendanceQuery } from '../../api/attendanceRequestApi';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { BulkActionBar, Button, ErrorMessage, SkeletonRows } from '../ui';
import { MonthNav } from '../MonthNav';
import type { AttendanceStatus, MonthDay } from '../../types';
import { formatMoney, formatMonth } from '../../utils/format';
import { todayKey, weekdayOf } from '../../utils/istDay';
import { DaySheet } from './DaySheet';
import { dayLabel } from './dayLabel';
import { describeDay } from './describeDay';
import { restoreEntry, useSaveMarks } from './useSaveMarks';
import { changeMessage, type MarkChange } from './markChange';
import { SalaryBreakdownLines } from './SalaryBreakdownLines';
import styles from './EmployeeMonth.module.css';

const LONG_PRESS_MS = 500;
const WEEK_HEAD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TAG_CLASS: Record<string, string> = {
  A: styles.tagAbsent,
  '½': styles.tagHalf,
  L: styles.tagLeave,
  UL: styles.tagUnpaid,
  W: styles.tagLeave,
};

export type EmployeeMonthProps = {
  employeeId: string;
  employeeName: string;
  /** "Pay salary" for the month on show (opens the Salary tab) */
  onPay?: (month: number, year: number) => void;
  /** First month shown (1–12, with `initialYear`); default this month in IST */
  initialMonth?: number;
  initialYear?: number;
  /** The signed-in user's own month (from /my-attendance): look only, no marking */
  readOnly?: boolean;
  /** Called when the month on show changes */
  onMonthChange?: (month: number, year: number) => void;
};

const pad = (n: number): string => String(n).padStart(2, '0');

export function EmployeeMonth({
  employeeId,
  employeeName,
  onPay,
  initialMonth,
  initialYear,
  readOnly = false,
  onMonthChange,
}: EmployeeMonthProps) {
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const today = todayKey();
  const [month, setMonth] = useState(initialMonth ?? Number(today.slice(5, 7)));
  const [year, setYear] = useState(initialYear ?? Number(today.slice(0, 4)));
  const [sheetDay, setSheetDay] = useState<MonthDay | null>(null);
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressed = useRef(false);
  const { save, isSaving } = useSaveMarks(businessId);

  const team = useGetEmployeeMonthQuery(
    { businessId, employeeId, month, year },
    { skip: !businessId || readOnly }
  );
  const mine = useGetMyAttendanceQuery(
    { businessId, month: `${year}-${pad(month)}` },
    { skip: !businessId || !readOnly }
  );
  const { isLoading, error, refetch } = readOnly ? mine : team;
  const view = readOnly ? mine.data?.data.view : team.data?.data;

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected]);

  const move = (delta: number) => {
    const index = year * 12 + month - 1 + delta;
    setYear(Math.floor(index / 12));
    setMonth((index % 12) + 1);
    setSelected(null);
    onMonthChange?.((index % 12) + 1, Math.floor(index / 12));
  };

  const toggle = (date: string) =>
    setSelected(prev => {
      const next = new Set(prev ?? []);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });

  const startPress = (date: string) => {
    pressed.current = false;
    pressTimer.current = setTimeout(() => {
      pressed.current = true;
      setSelected(prev => new Set([...(prev ?? []), date]));
    }, LONG_PRESS_MS);
  };
  const endPress = () => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = null;
  };

  const onDayClick = (d: MonthDay, e: MouseEvent) => {
    if (pressed.current) {
      pressed.current = false;
      return;
    }
    if (selected) toggle(d.date);
    else if (e.shiftKey) setSelected(new Set([d.date]));
    else setSheetDay(d);
  };

  const saveDays = (days: MonthDay[], change: MarkChange, message: string) =>
    save(
      days.map(d => ({ employeeId, date: d.date, ...change })),
      message,
      days.map(d => restoreEntry(employeeId, d.date, d))
    );

  const setSelectedTo = async (status: AttendanceStatus | null) => {
    if (!view || !selected) return;
    const days = view.days.filter(d => selected.has(d.date));
    const what =
      status === null ? 'cleared' : `marked ${status === 'half-day' ? 'half day' : status}`;
    const ok = await saveDays(
      days,
      { status },
      `${days.length} ${days.length === 1 ? 'day' : 'days'} ${what}`
    );
    if (ok) setSelected(null);
  };

  const first = view?.days[0]?.date;
  const lead = first ? (weekdayOf(first) + 6) % 7 : 0;
  const b = view?.breakdown;

  return (
    <div className={styles.month}>
      <MonthNav label={formatMonth(year, month)} onPrev={() => move(-1)} onNext={() => move(1)} />
      {isLoading && <SkeletonRows />}
      {error && <ErrorMessage error={error} onRetry={refetch} />}
      {view && b && (
        <>
          <ul className={styles.totals} aria-label="Month totals">
            <li>
              Worked <span className="mono">{b.workedDays ?? b.effectiveDays}</span>
            </li>
            <li>
              Overtime <span className="mono">{b.overtimeHours}h</span>
            </li>
            <li>
              Due <span className="mono">{formatMoney(b.totalPay)}</span>
            </li>
            {b.policyName && <li className={styles.policy}>{b.policyName}</li>}
          </ul>

          <div
            className={styles.grid}
            role={readOnly ? 'list' : 'group'}
            aria-label={`${employeeName}, ${formatMonth(year, month)}`}
          >
            {WEEK_HEAD.map(w => (
              <span key={w} className={styles.head} aria-hidden="true">
                {w}
              </span>
            ))}
            {Array.from({ length: lead }, (_, i) => (
              <span key={`lead-${i}`} aria-hidden="true" />
            ))}
            {view.days.map(d => {
              const { label, tag } = describeDay(d);
              const isSelected = selected?.has(d.date) ?? false;
              const className = [
                styles.day,
                d.isOffDay ? styles.off : '',
                d.isFuture ? styles.future : '',
                d.date === today ? styles.today : '',
                isSelected ? styles.selected : '',
              ]
                .filter(Boolean)
                .join(' ');
              const content = (
                <>
                  <span className={`mono ${styles.date}`}>{Number(d.date.slice(8))}</span>
                  {tag && <span className={`${styles.tag} ${TAG_CLASS[tag] ?? ''}`}>{tag}</span>}
                  {d.overtimeHours > 0 && (
                    <span className={`mono ${styles.ot}`}>+{d.overtimeHours}h</span>
                  )}
                  {d.holiday && <span className={styles.holiday}>{d.holiday}</span>}
                </>
              );
              if (readOnly) {
                return (
                  <div
                    key={d.date}
                    role="listitem"
                    aria-label={label}
                    data-pending={d.pendingRequestId ? true : undefined}
                    className={className}
                  >
                    {content}
                  </div>
                );
              }
              return (
                <button
                  key={d.date}
                  type="button"
                  aria-label={label}
                  aria-pressed={selected ? isSelected : undefined}
                  data-pending={d.pendingRequestId ? true : undefined}
                  className={className}
                  onPointerDown={() => startPress(d.date)}
                  onPointerUp={endPress}
                  onPointerLeave={endPress}
                  onClick={e => onDayClick(d, e)}
                >
                  {content}
                </button>
              );
            })}
          </div>

          <SalaryBreakdownLines breakdown={b} />
          {onPay && (
            <div className={styles.actions}>
              <Button variant="primary" onClick={() => onPay(month, year)}>
                Pay salary
              </Button>
            </div>
          )}

          {!readOnly && (
            <>
              <BulkActionBar
                count={selected?.size ?? 0}
                noun={selected?.size === 1 ? 'day' : 'days'}
                onClear={() => setSelected(null)}
              >
                <Button size="sm" disabled={isSaving} onClick={() => void setSelectedTo('present')}>
                  Present
                </Button>
                <Button size="sm" disabled={isSaving} onClick={() => void setSelectedTo('absent')}>
                  Absent
                </Button>
                <Button
                  size="sm"
                  disabled={isSaving}
                  onClick={() => void setSelectedTo('half-day')}
                >
                  Half day
                </Button>
                <Button size="sm" disabled={isSaving} onClick={() => void setSelectedTo('leave')}>
                  Leave
                </Button>
                <Button size="sm" disabled={isSaving} onClick={() => void setSelectedTo(null)}>
                  Clear marks
                </Button>
              </BulkActionBar>

              <DaySheet
                isOpen={sheetDay !== null}
                onClose={() => setSheetDay(null)}
                title={sheetDay ? `${employeeName} · ${dayLabel(sheetDay.date)}` : ''}
                status={sheetDay?.status ?? null}
                overtimeHours={sheetDay?.overtimeHours ?? 0}
                notes={sheetDay?.notes ?? ''}
                shiftHours={b.shiftHours ?? 9}
                onSave={change => {
                  if (sheetDay)
                    void saveDays([sheetDay], change, changeMessage(employeeName, change));
                  setSheetDay(null);
                }}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
