/**
 * @fileoverview The profile page's forms, each inside a FormDialog: name and phone, and a new
 * password. Field rules mirror the backend `updateProfileSchema`; the password goes to Supabase.
 */
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Field, FormErrorSummary, Input } from '../../components/ui';
import { FORM_MODE, focusFirstError } from '../../components/forms/formUx';
import styles from '../business/BusinessSectionForms.module.css';

type FormProps<T> = {
  formId: string;
  onSubmit: (values: T) => Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
  isSaving: boolean;
};

const detailsSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(100),
  phone: z.string().trim().max(20),
});
export type ProfileDetails = z.infer<typeof detailsSchema>;

export function ProfileDetailsForm({
  defaults,
  formId,
  onSubmit,
  onDirtyChange,
  isSaving,
}: FormProps<ProfileDetails> & { defaults: ProfileDetails }) {
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, submitCount, isDirty },
  } = useForm<ProfileDetails>({
    ...FORM_MODE,
    resolver: zodResolver(detailsSchema),
    defaultValues: defaults,
  });
  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  return (
    <form
      id={formId}
      noValidate
      className={styles.form}
      onSubmit={handleSubmit(onSubmit, e => focusFirstError(e, setFocus))}
    >
      <FormErrorSummary
        errors={errors}
        labels={{ name: 'Name', phone: 'Phone' }}
        show={submitCount > 0}
        setFocus={setFocus}
      />
      <Field label="Name" required error={errors.name?.message}>
        <Input autoComplete="name" {...register('name')} disabled={isSaving} />
      </Field>
      <Field label="Phone" error={errors.phone?.message}>
        <Input
          mono
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          {...register('phone')}
          disabled={isSaving}
        />
      </Field>
    </form>
  );
}

const passwordSchema = z
  .object({
    password: z.string().min(6, 'Use at least 6 characters'),
    confirm: z.string().min(1, 'Type the password again'),
  })
  .refine(v => v.password === v.confirm, {
    message: 'The two passwords are not the same',
    path: ['confirm'],
  });
export type NewPassword = z.infer<typeof passwordSchema>;

export function PasswordForm({
  formId,
  onSubmit,
  onDirtyChange,
  isSaving,
}: FormProps<NewPassword>) {
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, submitCount, isDirty },
  } = useForm<NewPassword>({
    ...FORM_MODE,
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '', confirm: '' },
  });
  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  return (
    <form
      id={formId}
      noValidate
      className={styles.form}
      onSubmit={handleSubmit(onSubmit, e => focusFirstError(e, setFocus))}
    >
      <FormErrorSummary
        errors={errors}
        labels={{ password: 'New password', confirm: 'New password again' }}
        show={submitCount > 0}
        setFocus={setFocus}
      />
      <Field label="New password" required error={errors.password?.message}>
        <Input
          type="password"
          autoComplete="new-password"
          {...register('password')}
          disabled={isSaving}
        />
      </Field>
      <Field label="New password again" required error={errors.confirm?.message}>
        <Input
          type="password"
          autoComplete="new-password"
          {...register('confirm')}
          disabled={isSaving}
        />
      </Field>
    </form>
  );
}
