/**
 * @fileoverview DateInput wired to react-hook-form
 * @description `register` can't drive a controlled kit control, so date fields
 * in forms use this: `<Field label="Date" error={errors.date?.message}>
 * <FormDateInput control={control} name="date" /></Field>`. The form value is
 * an IST day key (`YYYY-MM-DD`) or `''`.
 */
import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { DateInput, type DateInputProps } from '../ui';

export type FormDateInputProps<
  T extends FieldValues,
  C = unknown,
  R extends FieldValues = T,
> = Omit<DateInputProps, 'value' | 'onChange' | 'onBlur' | 'name'> & {
  control: Control<T, C, R>;
  name: FieldPath<T>;
  /** Side effect after the form value changes (e.g. set a period end from its start). */
  onValueChange?: (iso: string) => void;
};

function FormDateInputBase<T extends FieldValues, C = unknown, R extends FieldValues = T>({
  control,
  name,
  disabled,
  onValueChange,
  ...rest
}: FormDateInputProps<T, C, R>) {
  const {
    field: { ref, value, onChange, onBlur, disabled: fieldDisabled },
  } = useController({ control, name });
  return (
    <DateInput
      {...rest}
      ref={ref}
      name={name}
      value={(value as string | undefined) ?? ''}
      onChange={iso => {
        onChange(iso);
        onValueChange?.(iso);
      }}
      onBlur={onBlur}
      disabled={disabled ?? fieldDisabled}
    />
  );
}

/** `fieldControl` tells `Field` to wire its label, hint and error to this control. */
export const FormDateInput = Object.assign(FormDateInputBase, { fieldControl: true as const });
