/**
 * @fileoverview The kit month field
 * @description Shows a month (`December 2026`) and opens the calendar's month
 * view: a popover on desktop, a bottom sheet on phones. Controlled: `value`
 * and `onChange` use month keys (`YYYY-MM`); months outside `min`/`max`
 * can't be picked. Put it alone inside a `Field` to wire the label.
 */
import { forwardRef, useCallback, useRef, useState, type KeyboardEvent } from 'react';
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { BottomSheet } from './BottomSheet';
import { CalendarPanel } from './date/CalendarPanel';
import { formatMonthLabel } from './date/calendar';
import { PickerPopover } from './date/PickerPopover';
import { Input } from './Field';
import { IconButton } from './IconButton';
import styles from './DateInput.module.css';

export type MonthInputProps = {
  /** Month key `YYYY-MM`. */
  value: string;
  onChange: (month: string) => void;
  /** Earliest pickable month (`YYYY-MM`, inclusive). */
  min?: string;
  /** Latest pickable month (`YYYY-MM`, inclusive). */
  max?: string;
  disabled?: boolean;
  id?: string;
  /** Title of the phone sheet; defaults to "Choose month". */
  sheetTitle?: string;
  /** Placement only. */
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
};

const OPEN_KEYS = new Set(['Enter', ' ', 'ArrowDown']);

const MonthInputBase = forwardRef<HTMLInputElement, MonthInputProps>(function MonthInput(
  { value, onChange, min, max, disabled, sheetTitle, className, ...rest },
  ref
) {
  const phone = useMediaQuery(PHONE_QUERY);
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const setInput = useCallback(
    (el: HTMLInputElement | null) => {
      input.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    },
    [ref]
  );

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) input.current?.focus();
  };
  const toggle = () => {
    if (open) close(true);
    else if (!disabled) setOpen(true);
  };
  const pick = (month: string) => {
    if (month !== value) onChange(month);
    close(!phone);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!OPEN_KEYS.has(e.key) || open) return;
    e.preventDefault();
    toggle();
  };

  const panel = (
    <CalendarPanel
      mode="month"
      value={value}
      min={min}
      max={max}
      onPick={() => {}}
      onMonthPick={pick}
      autoFocus
    />
  );

  return (
    <div ref={wrapper} className={[styles.box, className ?? ''].filter(Boolean).join(' ')}>
      <Input
        ref={setInput}
        {...rest}
        readOnly
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        value={value ? formatMonthLabel(value) : ''}
        className={[styles.input, styles.pointer].join(' ')}
        onClick={toggle}
        onKeyDown={onKeyDown}
      />
      <IconButton
        icon="calendar"
        label="Choose month"
        size="sm"
        tabIndex={-1}
        className={styles.trigger}
        disabled={disabled}
        onPointerDown={e => open && e.preventDefault()}
        onClick={toggle}
      />
      {open && !phone && (
        <PickerPopover anchor={wrapper} label="Choose month" onClose={close}>
          {panel}
        </PickerPopover>
      )}
      {phone && (
        <BottomSheet
          isOpen={open}
          onClose={() => setOpen(false)}
          title={sheetTitle ?? 'Choose month'}
        >
          {panel}
        </BottomSheet>
      )}
    </div>
  );
});

/** `fieldControl` tells `Field` to wire its label, hint and error to this control. */
export const MonthInput = Object.assign(MonthInputBase, { fieldControl: true as const });
