import {
  Children,
  cloneElement,
  forwardRef,
  isValidElement,
  useCallback,
  useId,
  useRef,
  type FocusEvent,
  type MouseEvent,
  type FieldsetHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  type WheelEvent,
} from 'react';
import { Icon } from './Icon';
import { useGroupedValue } from './useGroupedValue';
import styles from './Field.module.css';

export type FieldProps = {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  htmlFor?: string;
  /** Rendered right-aligned on the label row, outside the <label> (e.g. a "Forgot?" link). */
  labelAction?: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, 'children'> & { children: ReactNode };

type ControlProps = {
  id?: string;
  /** Marked pickers (DateInput, MonthInput) title their phone sheet with the Field label. */
  sheetTitle?: string;
  required?: boolean;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean | 'true';
  'aria-required'?: boolean | 'true';
};

/** A kit control outside this file (e.g. `DateInput`) sets a static `fieldControl = true`. */
const marked = (t: unknown) =>
  (typeof t === 'object' || typeof t === 'function') &&
  t !== null &&
  (t as { fieldControl?: boolean }).fieldControl === true;

function isControl(node: unknown): node is ReactElement<ControlProps> {
  if (!isValidElement(node)) return false;
  const t = node.type;
  return (
    marked(t) ||
    t === Input ||
    t === Select ||
    t === Textarea ||
    t === Checkbox ||
    t === 'input' ||
    t === 'select' ||
    t === 'textarea'
  );
}

export function Field({
  label,
  hint,
  error,
  required,
  htmlFor,
  labelAction,
  className,
  children,
  ...rest
}: FieldProps) {
  const autoId = useId();
  const only = Children.count(children) === 1 ? Children.toArray(children)[0] : null;
  const control = isControl(only) ? only : null;
  const id = htmlFor ?? control?.props.id ?? (control ? autoId : undefined);
  const hintId = hint ? `${autoId}-hint` : undefined;
  const errorId = error ? `${autoId}-error` : undefined;

  let content: ReactNode = children;
  if (control) {
    const describedBy =
      [control.props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined;
    content = cloneElement(control, {
      id: control.props.id ?? id,
      'aria-describedby': describedBy,
      ...(error ? { 'aria-invalid': 'true' as const } : {}),
      ...(required ? { required: true, 'aria-required': 'true' as const } : {}),
      ...(marked(control.type) && typeof label === 'string' && !control.props.sheetTitle
        ? { sheetTitle: label }
        : {}),
    });
  }

  const labelEl = (
    <label htmlFor={id} className={styles.label}>
      {label}
      {required && (
        <span className={styles.required} aria-hidden="true">
          {' '}
          *
        </span>
      )}
    </label>
  );

  return (
    <div className={[styles.field, className ?? ''].filter(Boolean).join(' ')} {...rest}>
      {labelAction ? (
        <div className={styles.labelRow}>
          {labelEl}
          <span className={styles.labelAction}>{labelAction}</span>
        </div>
      ) : (
        labelEl
      )}
      {content}
      {hint && (
        <span id={hintId} className={styles.hint}>
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} role="alert" className={styles.error}>
          <Icon name="warning" size={14} className={styles.errorIcon} />
          <span>{error}</span>
        </span>
      )}
    </div>
  );
}

/** `lg`: 44px tall, 15px text (auth forms). Replaces the native numeric `size` attribute. */
export type ControlSize = 'md' | 'lg';

type ControlExtras = { mono?: boolean; invalid?: boolean; size?: ControlSize };

function controlClass(className: string | undefined, mono?: boolean, size?: ControlSize) {
  return [styles.control, mono ? styles.mono : '', size === 'lg' ? styles.lg : '', className ?? '']
    .filter(Boolean)
    .join(' ');
}

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> &
  ControlExtras & {
    /** Show the typed value in capitals (codes, GSTIN, vehicle numbers); the placeholder keeps its case. Display only: the value is not changed. */
    uppercase?: boolean;
    /** An amount in rupees: ₹ in front, commas once you leave the box, decimal keypad, two decimals. */
    money?: boolean;
    /** Commas in a number once you leave the box ("1,50,000"); part of `money`. */
    grouped?: boolean;
    /** Short fixed text inside the box, in front of the value ("₹", "×") */
    prefix?: string;
    /** Short unit inside the box, after the value ("%", "days", "/ day") */
    suffix?: string;
    /** − and + buttons, for small counts (days, hours). Steps by `step`, stops at `min` (0) and `max`. */
    stepper?: boolean;
    /** `right` lines numbers up in a table column */
    align?: 'right';
  };

/** Number fields select their value on focus, so typing replaces it (no deleting a 0 first). */
const selectsOnFocus = (p: InputHTMLAttributes<HTMLInputElement>) =>
  p.type === 'number' || p.inputMode === 'numeric' || p.inputMode === 'decimal';

const MONEY = { type: 'number', step: '0.01', inputMode: 'decimal' } as const;
const STEPPER = { type: 'number', min: 0, inputMode: 'numeric' } as const;

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    mono,
    invalid,
    size,
    uppercase,
    money,
    grouped = money,
    prefix = money ? '₹' : undefined,
    suffix,
    stepper,
    align,
    className,
    ...given
  },
  ref
) {
  const rest: InputHTMLAttributes<HTMLInputElement> = {
    ...(money ? MONEY : stepper ? STEPPER : {}),
    ...given,
  };
  const unitId = useId();
  const element = useRef<HTMLInputElement | null>(null);
  const setElement = useCallback(
    (el: HTMLInputElement | null) => {
      element.current = el;
      if (typeof ref === 'function') return ref(el);
      if (ref) ref.current = el;
    },
    [ref]
  );
  const shown = useGroupedValue(element, Boolean(grouped));

  // The mouseup that ends the focusing click would put the caret back; skip that one
  const justFocused = useRef(false);
  const selectAll = selectsOnFocus(rest);
  const focusProps = selectAll
    ? {
        onFocus: (e: FocusEvent<HTMLInputElement>) => {
          rest.onFocus?.(e);
          e.currentTarget.select();
          justFocused.current = true;
        },
        onMouseUp: (e: MouseEvent<HTMLInputElement>) => {
          rest.onMouseUp?.(e);
          if (justFocused.current) e.preventDefault();
          justFocused.current = false;
        },
        onBlur: (e: FocusEvent<HTMLInputElement>) => {
          rest.onBlur?.(e);
          justFocused.current = false;
        },
      }
    : {};
  // Scrolling the page over a focused number box must not change the number
  const wheelProps =
    rest.type === 'number' && !rest.onWheel
      ? { onWheel: (e: WheelEvent<HTMLInputElement>) => e.currentTarget.blur() }
      : {};

  const boxed = Boolean(prefix || suffix || stepper || grouped);
  const boxless = rest.type === 'checkbox' || rest.type === 'radio';
  const placement = boxed ? undefined : className;
  const units = [prefix, suffix].filter(Boolean).join(' ');
  const base = boxless
    ? [styles.check, className ?? ''].filter(Boolean).join(' ')
    : controlClass(
        [
          uppercase ? styles.uppercase : '',
          align === 'right' ? styles.right : '',
          prefix ? styles.withPrefix : '',
          suffix ? (suffix.length > 2 ? styles.withUnit : styles.withSign) : '',
          stepper ? styles.withStepper : '',
          shown ? styles.covered : '',
          placement ?? '',
        ]
          .filter(Boolean)
          .join(' ') || undefined,
        mono || money || stepper,
        size
      );
  const input = (
    <input
      ref={setElement}
      className={base}
      aria-invalid={invalid || undefined}
      {...rest}
      {...(units
        ? {
            'aria-describedby': [rest['aria-describedby'], unitId].filter(Boolean).join(' '),
          }
        : {})}
      {...focusProps}
      {...wheelProps}
    />
  );
  if (!boxed) return input;

  const step = (by: 1 | -1) => {
    const el = element.current;
    if (!el) return;
    if (by === 1) el.stepUp();
    else el.stepDown();
    // stepUp/stepDown are silent; tell React and the form
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const off = rest.disabled || rest.readOnly;
  const stepButton = (by: 1 | -1) => (
    <button
      type="button"
      tabIndex={-1}
      className={styles.stepButton}
      aria-label={by === 1 ? 'Increase' : 'Decrease'}
      disabled={off}
      // Keeps the focus (and a phone's keyboard) as it is
      onMouseDown={e => e.preventDefault()}
      onClick={() => step(by)}
    >
      <Icon name={by === 1 ? 'plus' : 'minus'} />
    </button>
  );

  return (
    <span className={[styles.box, className ?? ''].filter(Boolean).join(' ')}>
      {input}
      {shown && (
        <span
          aria-hidden="true"
          className={[
            styles.shown,
            prefix ? styles.withPrefix : '',
            align === 'right' ? styles.shownRight : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {shown}
        </span>
      )}
      {prefix && (
        <span aria-hidden="true" className={styles.prefix}>
          {prefix}
        </span>
      )}
      {suffix && (
        <span
          aria-hidden="true"
          className={[styles.suffix, stepper ? styles.beforeStepper : ''].filter(Boolean).join(' ')}
        >
          {suffix}
        </span>
      )}
      {units && (
        <span id={unitId} hidden>
          {units}
        </span>
      )}
      {stepper && (
        <span className={styles.steps}>
          {stepButton(-1)}
          {stepButton(1)}
        </span>
      )}
    </span>
  );
});

export type CheckboxProps = { label?: ReactNode } & Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type'
>;

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, className, id, ...rest },
  ref
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <span className={styles.checkRow}>
      <input
        ref={ref}
        id={inputId}
        type="checkbox"
        className={[styles.check, className ?? ''].filter(Boolean).join(' ')}
        {...rest}
      />
      {label && (
        <label htmlFor={inputId} className={styles.checkLabel}>
          {label}
        </label>
      )}
    </span>
  );
});

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & ControlExtras;

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { mono, invalid, size, className, ...rest },
  ref
) {
  return (
    <select
      ref={ref}
      className={`${controlClass(className, mono, size)} ${styles.select}`}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
});

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> &
  Omit<ControlExtras, 'size'>;

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { mono, invalid, className, ...rest },
  ref
) {
  return (
    <textarea
      ref={ref}
      className={`${controlClass(className, mono)} ${styles.textarea}`}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
});

export type FieldsetProps = { legend: ReactNode } & FieldsetHTMLAttributes<HTMLFieldSetElement>;

export function Fieldset({ legend, className, children, ...rest }: FieldsetProps) {
  return (
    <fieldset className={[styles.fieldset, className ?? ''].filter(Boolean).join(' ')} {...rest}>
      <legend className={styles.legend}>{legend}</legend>
      {children}
    </fieldset>
  );
}
