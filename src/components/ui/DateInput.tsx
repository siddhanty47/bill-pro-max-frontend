/**
 * @fileoverview The kit date field
 * @description A typed `DD/MM/YYYY` box plus a calendar button. Controlled:
 * `value` is an IST day key (`YYYY-MM-DD`, or `''` when empty) and `onChange`
 * gets a new key only for a real day inside `min`/`max`; anything else typed
 * goes back to the last good value. ↑/↓ move a day. Put it alone inside a
 * `Field` and the label, hint and error wire to the text box. In a
 * react-hook-form form use `FormDateInput`.
 */
import { forwardRef, useState, type KeyboardEvent } from 'react';
import { todayKey, addDays } from '../../utils/istDay';
import { formatDay, inRange, parseTyped } from './date/calendar';
import { Input, type ControlSize } from './Field';
import { IconButton } from './IconButton';
import styles from './DateInput.module.css';

export type DateInputProps = {
  /** IST day key `YYYY-MM-DD`, or `''`. */
  value: string;
  onChange: (iso: string) => void;
  /** Earliest pickable day (inclusive). */
  min?: string;
  /** Latest pickable day (inclusive). */
  max?: string;
  /** Emptying the box sends `''` (otherwise it reverts). */
  clearable?: boolean;
  disabled?: boolean;
  id?: string;
  name?: string;
  onBlur?: () => void;
  size?: ControlSize;
  required?: boolean;
  /** Placement only. */
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean | 'true';
  'aria-required'?: boolean | 'true';
};

const DateInputBase = forwardRef<HTMLInputElement, DateInputProps>(function DateInput(
  { value, onChange, min, max, clearable, disabled, onBlur, className, ...rest },
  ref
) {
  const [text, setText] = useState(formatDay(value));
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setText(formatDay(value));
  }

  const send = (iso: string) => {
    setText(formatDay(iso));
    if (iso !== value) onChange(iso);
  };

  const commit = () => {
    const typed = text.trim();
    if (!typed) {
      if (clearable) send('');
      else setText(formatDay(value));
      return;
    }
    const iso = parseTyped(typed, todayKey());
    if (iso && inRange(iso, min, max)) send(iso);
    else setText(formatDay(value));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      // An untouched box lets Enter submit the form; a typed one commits first.
      if (text !== formatDay(value)) {
        e.preventDefault();
        commit();
      }
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const from = parseTyped(text, todayKey()) ?? (value || todayKey());
      const next = addDays(from, e.key === 'ArrowUp' ? 1 : -1);
      if (inRange(next, min, max)) send(next);
    }
  };

  return (
    <div className={[styles.box, className ?? ''].filter(Boolean).join(' ')}>
      <Input
        ref={ref}
        {...rest}
        mono
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="DD/MM/YYYY"
        className={styles.input}
        value={text}
        disabled={disabled}
        onChange={e => setText(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => {
          commit();
          onBlur?.();
        }}
      />
      <IconButton
        icon="calendar"
        label="Choose date"
        size="sm"
        className={styles.trigger}
        disabled={disabled}
      />
    </div>
  );
});

/** `fieldControl` tells `Field` to wire its label, hint and error to this control. */
export const DateInput = Object.assign(DateInputBase, { fieldControl: true as const });
