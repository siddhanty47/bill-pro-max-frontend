/**
 * @file Someone who works for a business but is not in it yet: a ready message for the owner, and
 * "Check again" once the invitation is sent.
 */
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useGetBusinessesQuery } from '../../api/businessApi';
import { useGetMyInvitationsQuery } from '../../api/invitationApi';
import { Button, Card, IconButton, useToast } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { InvitationNotice } from './InvitationNotice';
import { SetupFrame } from './SetupFrame';
import styles from './Onboarding.module.css';

export function JoinPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const invitations = useGetMyInvitationsQuery();
  const businesses = useGetBusinessesQuery();
  const email = user?.email ?? '';
  const role = params.get('as') === 'accountant' ? ' as an accountant' : '';
  const message = `Please add me to your business on Bill Pro Max${role}. My email is ${email}. Open Team, then Invite: ${window.location.origin}/team?new=invite`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      toast.show('Email copied');
    } catch {
      toast.show('Could not copy. Press and hold the email to copy it.', 'danger');
    }
  };
  const check = async () => {
    const [mine, joined] = await Promise.all([invitations.refetch(), businesses.refetch()]);
    if (joined.data?.length) navigate('/', { replace: true });
    else if (mine.isError) toast.show('Could not check. Try again.', 'danger');
    else if (!mine.data?.length) toast.show('No invitation yet');
  };
  const waiting = invitations.data ?? [];

  return (
    <SetupFrame
      title={waiting.length ? 'Open your email' : 'Ask the owner to add you'}
      hint={
        waiting.length
          ? undefined
          : 'There is no invitation for your email yet. The owner sends one from the Team page.'
      }
      onBack={() => navigate('/welcome')}
      footer={
        <>
          <Button
            size="lg"
            loading={invitations.isFetching || businesses.isFetching}
            onClick={() => void check()}
          >
            Check again
          </Button>
          <Button size="lg" variant="ghost" to="/setup/business">
            I own the business
          </Button>
        </>
      }
    >
      <InvitationNotice invitations={waiting} email={email} />
      {waiting.length === 0 && (
        <>
          <Card>
            <div className={styles.email}>
              <span>
                <span className={styles.emailLabel}>Your email</span>
                <span className={styles.emailValue}>{email}</span>
              </span>
              <IconButton icon="copy" label="Copy email" onClick={() => void copy()} />
            </div>
          </Card>
          <Button
            size="lg"
            variant="primary"
            icon="send"
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          >
            Ask on WhatsApp
          </Button>
        </>
      )}
      <p className={styles.note}>Invited on another email? Log out and sign in with that one.</p>
    </SetupFrame>
  );
}
