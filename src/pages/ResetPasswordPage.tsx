/**
 * @file Where the "Reset password" email link lands (`lib/resetLink`): set a new password, or ask
 * for a new link when this one is too old. The link has already signed the user in.
 */
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { updatePassword } from '../api/authApi';
import { AuthLayout } from '../components/auth/AuthLayout';
import { Button, Field, Input, Notice, useToast } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { resetLink } from '../lib/resetLink';
import { newPasswordSchema, type NewPassword } from '../utils/newPassword';
import styles from '../components/auth/AuthForm.module.css';

export function ResetPasswordPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const link = resetLink();

  if (link !== 'expired') {
    if (isLoading) {
      return (
        <AuthLayout title="Set a new password">
          <Notice tone="info">Checking your link…</Notice>
        </AuthLayout>
      );
    }
    if (isAuthenticated) return <NewPasswordForm />;
    // Opened by hand, not from an email
    if (!link) return <Navigate to="/forgot-password" replace />;
  }

  return (
    <AuthLayout title="This link no longer works" footer={<Link to="/login">Back to sign in</Link>}>
      <div className={styles.form}>
        <Notice tone="warning">It is too old or was already used. Ask for a new one.</Notice>
        <Button size="lg" variant="primary" to="/forgot-password" className={styles.full}>
          Send a new link
        </Button>
      </div>
    </AuthLayout>
  );
}

function NewPasswordForm() {
  const navigate = useNavigate();
  const toast = useToast();
  const [error, setError] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<NewPassword>({ resolver: zodResolver(newPasswordSchema) });

  const onSubmit = async ({ password }: NewPassword) => {
    setError(undefined);
    try {
      await updatePassword(password);
      toast.show('Password saved');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The password was not saved. Try again.');
    }
  };

  return (
    <AuthLayout title="Set a new password" footer={<Link to="/">Skip for now</Link>}>
      <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
        <Field label="New password" error={errors.password?.message}>
          <Input
            size="lg"
            type="password"
            autoComplete="new-password"
            aria-required="true"
            {...register('password')}
          />
        </Field>
        <Field label="New password again" error={errors.confirm?.message}>
          <Input
            size="lg"
            type="password"
            autoComplete="new-password"
            aria-required="true"
            {...register('confirm')}
          />
        </Field>
        {error && <Notice tone="danger">{error}</Notice>}
        <Button
          size="lg"
          variant="primary"
          type="submit"
          loading={isSubmitting}
          className={styles.full}
        >
          Save password
        </Button>
      </form>
    </AuthLayout>
  );
}
