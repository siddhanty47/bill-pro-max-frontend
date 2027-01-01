/**
 * @file First screen of someone with no business: what do you do? An owner goes on to add their
 * business, anyone else to ask for an invitation. A waiting invitation is shown first.
 */
import { Navigate, useNavigate } from 'react-router-dom';
import { useGetDeletedBusinessesQuery } from '../../api/businessApi';
import { useGetMyInvitationsQuery } from '../../api/invitationApi';
import { Button, TextLink } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { ChoiceCard } from './ChoiceCard';
import { InvitationNotice } from './InvitationNotice';
import { SetupFrame } from './SetupFrame';
import styles from './Onboarding.module.css';

export function WelcomePage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { businesses } = useCurrentBusiness();
  const { data: invitations = [] } = useGetMyInvitationsQuery();
  const { data: deleted = [] } = useGetDeletedBusinessesQuery();
  if (businesses.length > 0) return <Navigate to="/" replace />;
  return (
    <SetupFrame
      title={user?.firstName ? `Welcome, ${user.firstName}` : 'Welcome'}
      hint="What do you do?"
      corner={
        <Button variant="ghost" onClick={() => void logout()}>
          Log out
        </Button>
      }
    >
      <InvitationNotice invitations={invitations} email={user?.email} />
      <div className={styles.choices}>
        <ChoiceCard
          icon="site"
          title="I own or run the business"
          detail="Add your business and your items"
          onSelect={() => navigate('/setup/business')}
        />
        <ChoiceCard
          icon="team"
          title="I work for a business"
          detail="Join the business your owner uses"
          onSelect={() => navigate('/welcome/join')}
        />
        <ChoiceCard
          icon="reports"
          title="I do accounts for a business"
          detail="Join as an accountant"
          onSelect={() => navigate('/welcome/join?as=accountant')}
        />
      </div>
      {deleted.length > 0 && (
        <p className={styles.note}>
          Deleted your business? <TextLink to="/profile">Restore it</TextLink>
        </p>
      )}
      {user?.email && <p className={styles.note}>Signed in as {user.email}</p>}
    </SetupFrame>
  );
}
