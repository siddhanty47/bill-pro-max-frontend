/**
 * @fileoverview Tap buttons for 2 to 4 short options in a form (instead of a dropdown)
 * @description `SegmentedControl` wired to react-hook-form: `<Field label="Billing cycle">
 * <FormChoice control={control} name="billingCycle" options={…} /></Field>`. The group takes
 * its accessible name from the Field label. More or longer options stay a `Select`.
 */
import { useRef } from 'react';
import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { SegmentedControl, type SegmentedOption } from '../ui';

export type FormChoiceProps<T extends FieldValues, C = unknown, R extends FieldValues = T> = {
  control: Control<T, C, R>;
  name: FieldPath<T>;
  options: SegmentedOption<string>[];
  disabled?: boolean;
  /** Side effect after the user picks an option */
  onPick?: (value: string) => void;
  /** Set by `Field`: its label and the ids of its hint and error */
  sheetTitle?: string;
  'aria-describedby'?: string;
};

function FormChoiceBase<T extends FieldValues, C = unknown, R extends FieldValues = T>({
  control,
  name,
  options,
  disabled,
  onPick,
  sheetTitle = '',
  'aria-describedby': describedBy,
}: FormChoiceProps<T, C, R>) {
  const root = useRef<HTMLDivElement>(null);
  const { field } = useController({ control, name });
  return (
    <div
      ref={el => {
        root.current = el;
        // What "go to the field with a mistake" focuses
        field.ref({
          focus: () => root.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus(),
        });
      }}
      onBlur={field.onBlur}
    >
      <SegmentedControl
        label={sheetTitle}
        options={options}
        value={(field.value as string | undefined) ?? ''}
        onChange={value => {
          field.onChange(value);
          onPick?.(value);
        }}
        disabled={disabled}
        fill
        aria-describedby={describedBy}
      />
    </div>
  );
}

/** `fieldControl` tells `Field` to pass its label, hint and error to this control. */
export const FormChoice = Object.assign(FormChoiceBase, { fieldControl: true as const });
