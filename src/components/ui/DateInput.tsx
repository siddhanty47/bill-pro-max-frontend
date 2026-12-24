/**
 * @fileoverview The kit date field
 * @description A typed `DD/MM/YYYY` box plus a calendar. Controlled: `value`
 * is an IST day key (`YYYY-MM-DD`, or `''` when empty) and `onChange` gets a
 * new key only for a real day inside `min`/`max`; anything else typed goes
 * back to the last good value. ↑/↓ move a day. The calendar drops down under
 * the field on desktop; on phones the box opens a bottom sheet (typed box +
 * calendar, `Done` to keep the change). Put it alone inside a `Field` and the
 * label, hint and error wire to the text box. In a react-hook-form form use
 * `FormDateInput`.
 */
import { forwardRef, useCallback, useRef, useState, type KeyboardEvent } from 'react';
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { addDays, todayKey } from '../../utils/istDay';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { CalendarPanel } from './date/CalendarPanel';
import { formatDay, inRange, parseTyped } from './date/calendar';
import { PickerPopover } from './date/PickerPopover';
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
  /** Title of the phone sheet; defaults to "Choose date". */
  sheetTitle?: string;
  /** Placement only. */
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean | 'true';
  'aria-required'?: boolean | 'true';
};

type TypedBoxProps = Omit<DateInputProps, 'sheetTitle' | 'className'> & {
  readOnly?: boolean;
  'aria-haspopup'?: 'dialog';
  onClick?: () => void;
  className?: string;
};

const COMPLETE = /^(\d{2}[/.-]\d{2}[/.-]\d{4}|\d{4}-\d{2}-\d{2})$/;

/** The typed `DD/MM/YYYY` box: parses on blur or Enter, ↑/↓ move a day. */
const TypedBox = forwardRef<HTMLInputElement, TypedBoxProps>(function TypedBox(
  { value, onChange, min, max, clearable, onBlur, readOnly, onClick, ...rest },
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
    if (readOnly) {
      // The phone box opens its sheet from the keyboard too, like a button.
      if ((e.key === 'Enter' || e.key === ' ') && onClick) {
        e.preventDefault();
        onClick();
      }
      return;
    }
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
    <Input
      ref={ref}
      {...rest}
      type="text"
      inputMode={readOnly ? undefined : 'numeric'}
      autoComplete="off"
      placeholder="DD/MM/YYYY"
      readOnly={readOnly}
      onClick={onClick}
      value={text}
      onChange={e => {
        const next = e.target.value;
        setText(next);
        // A complete day (DD/MM/YYYY or a pasted ISO day) counts at once, so the
        // form sees it without waiting for blur; partial or out-of-range text waits.
        if (COMPLETE.test(next.trim())) {
          const iso = parseTyped(next, todayKey());
          if (iso && inRange(iso, min, max)) send(iso);
        }
      }}
      onKeyDown={onKeyDown}
      onBlur={() => {
        if (!readOnly) commit();
        onBlur?.();
      }}
    />
  );
});

/**
 * What Done keeps: text still in the sheet box (phones often tap Done without
 * blurring it, and the numeric keypad has no Return) when it is a real day in
 * range, or empty when clearable; otherwise the draft from the calendar.
 */
function sheetResult(
  text: string,
  draft: string,
  { min, max, clearable }: Pick<DateInputProps, 'min' | 'max' | 'clearable'>
): string {
  const typed = text.trim();
  if (!typed) return clearable ? '' : draft;
  const iso = parseTyped(typed, todayKey());
  return iso && inRange(iso, min, max) ? iso : draft;
}

const DateInputBase = forwardRef<HTMLInputElement, DateInputProps>(function DateInput(
  { value, onChange, sheetTitle, className, disabled, ...rest },
  ref
) {
  const phone = useMediaQuery(PHONE_QUERY);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const wrapper = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const sheetBox = useRef<HTMLInputElement>(null);
  const setInput = useCallback(
    (el: HTMLInputElement | null) => {
      input.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    },
    [ref]
  );

  const openCalendar = () => {
    if (disabled) return;
    setDraft(value);
    setOpen(true);
  };
  const closePopover = (refocus: boolean) => {
    setOpen(false);
    if (refocus) input.current?.focus();
  };
  const pick = (iso: string) => {
    if (iso !== value) onChange(iso);
    closePopover(true);
  };

  return (
    <div ref={wrapper} className={[styles.box, className ?? ''].filter(Boolean).join(' ')}>
      <TypedBox
        ref={setInput}
        {...rest}
        value={value}
        onChange={onChange}
        disabled={disabled}
        readOnly={phone}
        aria-haspopup={phone ? 'dialog' : undefined}
        onClick={phone ? openCalendar : undefined}
        className={styles.input}
      />
      <IconButton
        icon="calendar"
        label="Choose date"
        size="sm"
        className={styles.trigger}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        // Pressing the button while open closes via the outside-press check; don't reopen.
        onPointerDown={e => open && e.preventDefault()}
        onClick={() => (open ? closePopover(true) : openCalendar())}
      />
      {open && !phone && (
        <PickerPopover anchor={wrapper} label="Choose date" onClose={closePopover}>
          <CalendarPanel value={value} min={rest.min} max={rest.max} onPick={pick} autoFocus />
        </PickerPopover>
      )}
      {phone && (
        <BottomSheet
          isOpen={open}
          onClose={() => setOpen(false)}
          title={sheetTitle ?? 'Choose date'}
        >
          <div className={styles.sheet}>
            <TypedBox
              ref={sheetBox}
              aria-label={sheetTitle ?? 'Date'}
              value={draft}
              onChange={setDraft}
              min={rest.min}
              max={rest.max}
              clearable={rest.clearable}
            />
            <CalendarPanel
              key={draft}
              value={draft}
              min={rest.min}
              max={rest.max}
              onPick={setDraft}
            />
            <Button
              variant="primary"
              onClick={() => {
                setOpen(false);
                const final = sheetResult(sheetBox.current?.value ?? '', draft, rest);
                if (final !== value) onChange(final);
              }}
            >
              Done
            </Button>
          </div>
        </BottomSheet>
      )}
    </div>
  );
});

/** `fieldControl` tells `Field` to wire its label, hint and error to this control. */
export const DateInput = Object.assign(DateInputBase, { fieldControl: true as const });
