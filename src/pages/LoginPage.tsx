/**
 * @file Login page with email/password form and Google OAuth button.
 */
import { useEffect } from 'react';
import { useNavigate, useLocation, useSearchParams, Link } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../hooks/useAuth';
import { AuthLayout } from '../components/auth/AuthLayout';
import { ResendConfirmation } from '../components/auth/ResendConfirmation';
import { GoogleSignInButton } from '../components/auth/GoogleSignInButton';
import { Button, Field, Input, Notice } from '../components/ui';
import { signupLinkExpired } from '../lib/resetLink';
import styles from '../components/auth/AuthForm.module.css';

const loginSchema = z.object({
  email: z.string().min(1, 'Email is required').email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

type LoginForm = z.infer<typeof loginSchema>;

/** Supabase's message when the sign-up link was never opened */
const NOT_CONFIRMED = 'Email not confirmed';

/** The page that asked for a login, with its query (a link from WhatsApp names a chat there) */
const cameFrom = (state: unknown): string => {
  const from = (state as { from?: { pathname: string; search?: string } } | null)?.from;
  return from ? `${from.pathname}${from.search ?? ''}` : '/';
};

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const invitationToken = searchParams.get('invitation');
  const { login, loginWithGoogle, isAuthenticated, isLoading, error } = useAuth();

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });
  const email = useWatch({ control, name: 'email', defaultValue: '' });

  useEffect(() => {
    if (isAuthenticated) {
      const from = cameFrom(location.state);
      navigate(invitationToken ? `/invitations/${invitationToken}` : from, { replace: true });
    }
  }, [isAuthenticated, invitationToken, navigate, location]);

  const onSubmit = async (data: LoginForm) => {
    if (invitationToken) {
      localStorage.setItem('invitation_token', invitationToken);
    }
    const result = await login(data.email, data.password);
    if (result.success) {
      const storedInvitation = localStorage.getItem('invitation_token');
      if (storedInvitation) {
        localStorage.removeItem('invitation_token');
        navigate(`/invitations/${storedInvitation}`, { replace: true });
      } else {
        const from = cameFrom(location.state);
        navigate(from, { replace: true });
      }
    }
  };

  return (
    <AuthLayout
      title="Sign in"
      footer={
        <>
          New here?{' '}
          <Link to={invitationToken ? `/register?invitation=${invitationToken}` : '/register'}>
            Create account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className={styles.form} noValidate>
        <Field label="Email" error={errors.email?.message}>
          <Input
            size="lg"
            type="email"
            autoComplete="email"
            aria-required="true"
            {...register('email')}
          />
        </Field>

        <Field
          label="Password"
          error={errors.password?.message}
          labelAction={<Link to="/forgot-password">Forgot?</Link>}
        >
          <Input
            size="lg"
            type="password"
            autoComplete="current-password"
            aria-required="true"
            {...register('password')}
          />
        </Field>

        {!error && signupLinkExpired() && (
          <Notice tone="warning">
            This link is too old or was already used. Sign in: if your email still needs confirming,
            you can get a new link.
          </Notice>
        )}
        {error && (
          <Notice tone="danger">
            {error === NOT_CONFIRMED
              ? 'Your email is not confirmed yet. Open the link we sent you, or get a new one.'
              : error}
          </Notice>
        )}
        {error === NOT_CONFIRMED && <ResendConfirmation email={email} />}

        <Button
          size="lg"
          variant="primary"
          type="submit"
          loading={isLoading}
          className={styles.full}
        >
          {isLoading ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <div className={styles.divider}>or</div>

      <GoogleSignInButton onStart={() => loginWithGoogle(invitationToken ?? undefined)} />
    </AuthLayout>
  );
}
