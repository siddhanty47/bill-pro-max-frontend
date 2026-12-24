/**
 * @file DaySheet
 * @description The sheet for one employee's day: status (present / absent / half day / leave),
 * overtime hours (stepper and 1h–4h / full-shift chips, shown only for present or an unmarked day)
 * and a note. Overtime on an unmarked day saves as present plus hours (a record needs a status). Clear mark removes the record.
 */
import { useState } from 'react';
import { BottomSheet, Button, Field, IconButton, Input, SegmentedControl, Textarea } from '../ui';
import type { AttendanceStatus } from '../../types';
import type { MarkChange } from './markChange';
import styles from './DaySheet.module.css';

export type DaySheetProps = {
  isOpen: boolean;
  onClose: () => void;
  /** e.g. "Ravi · Thu 24 Dec" */
  title: string;
  status: AttendanceStatus | null;
  overtimeHours: number;
  notes: string;
  shiftHours: number;
  onSave: (change: MarkChange) => void;
};

const STATUS_OPTIONS: { value: AttendanceStatus; label: string }[] = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'half-day', label: 'Half day' },
  { value: 'leave', label: 'Leave' },
];

const MAX_HOURS = 24;
const clampHours = (h: number): number => Math.min(MAX_HOURS, Math.max(0, Math.round(h * 2) / 2));

export function DaySheet({ isOpen, onClose, title, ...form }: DaySheetProps) {
  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title={title}>
      {/* Mounted only while open, so each opening starts from that day's values */}
      {isOpen && <DayForm {...form} />}
    </BottomSheet>
  );
}

function DayForm({
  status,
  overtimeHours,
  notes,
  shiftHours,
  onSave,
}: Omit<DaySheetProps, 'isOpen' | 'onClose' | 'title'>) {
  const [picked, setPicked] = useState<AttendanceStatus | null>(status);
  // The typed text is kept as typed ("1." on the way to "1.5"); hours are read from it
  const [hoursText, setHoursText] = useState(String(overtimeHours));
  const hours = clampHours(Number(hoursText) || 0);
  const setHours = (h: number) => setHoursText(String(clampHours(h)));
  const [note, setNote] = useState(notes);

  // Overtime belongs to a present day; an unmarked day with hours saves as present
  const otAllowed = picked === null || picked === 'present';
  const pick = (v: AttendanceStatus) => {
    setPicked(v);
    if (v !== 'present') setHoursText('0');
  };

  const save = () => {
    const otHours = otAllowed ? hours : 0;
    const touched = otHours > 0 || note.trim() !== '';
    const next = picked ?? (touched ? 'present' : null);
    onSave(
      next === null ? { status: null } : { status: next, overtimeHours: otHours, notes: note }
    );
  };

  const chips = [1, 2, 3, 4];

  return (
    <div className={styles.body}>
      <SegmentedControl
        label="Status"
        value={picked ?? ''}
        onChange={v => pick(v as AttendanceStatus)}
        options={STATUS_OPTIONS}
      />
      {otAllowed && (
        <>
          <Field label="Overtime hours" htmlFor="day-sheet-hours">
            <div className={styles.stepper}>
              <IconButton
                label="Remove half an hour"
                icon="minus"
                onClick={() => setHours(hours - 0.5)}
              />
              <Input
                id="day-sheet-hours"
                mono
                inputMode="decimal"
                className={styles.hours}
                value={hoursText}
                onChange={e => {
                  if (/^\d{0,2}(\.\d{0,2})?$/.test(e.target.value)) setHoursText(e.target.value);
                }}
                onBlur={() => setHours(hours)}
              />
              <IconButton
                label="Add half an hour"
                icon="plus"
                onClick={() => setHours(hours + 0.5)}
              />
            </div>
          </Field>
          <div className={styles.chips} role="group" aria-label="Overtime presets">
            {chips.map(h => (
              <Button key={h} size="sm" aria-pressed={hours === h} onClick={() => setHours(h)}>
                {`${h}h`}
              </Button>
            ))}
            <Button
              size="sm"
              aria-pressed={hours === shiftHours}
              onClick={() => setHours(shiftHours)}
            >
              Full shift
            </Button>
          </div>
        </>
      )}
      <Field label="Note">
        <Textarea rows={2} maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
      </Field>
      <div className={styles.actions}>
        <Button variant="ghost" onClick={() => onSave({ status: null })}>
          Clear mark
        </Button>
        <Button variant="primary" onClick={save}>
          Save
        </Button>
      </div>
    </div>
  );
}
