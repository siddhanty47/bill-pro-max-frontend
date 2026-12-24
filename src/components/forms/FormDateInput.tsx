/**
 * @fileoverview DateInput wired to react-hook-form
 * @description `register` can't drive a controlled kit control, so date fields
 * in forms use this: `<Field label="Date" error={errors.date?.message}>
 * <FormDateInput control={control} name="date" /></Field>`. The form value is
 * an IST day key (`YYYY-MM-DD`) or `''`.
 */
import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { DateInput, type DateInputProps } from '../ui';

export type FormDateInputProps<T extends FieldValues> = Omit<
  DateInputProps,
  'value' | 'onChange' | 'onBlur' | 'name'
> & {
  control: Control<T>;
  name: FieldPath<T>;
};

function FormDateInputBase<T extends FieldValues>({
  control,
  name,
  disabled,
  ...rest
}: FormDateInputProps<T>) {
  const {
    field: { ref, value, onChange, onBlur, disabled: fieldDisabled },
  } = useController({ control, name });
  return (
    <DateInput
      {...rest}
      ref={ref}
      name={name}
      value={(value as string | undefined) ?? ''}
      onChange={onChange}
      onBlur={onBlur}
      disabled={disabled ?? fieldDisabled}
    />
  );
}

/** `fieldControl` tells `Field` to wire its label, hint and error to this control. */
export const FormDateInput = Object.assign(FormDateInputBase, { fieldControl: true as const });
