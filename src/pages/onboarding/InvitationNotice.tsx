import { Notice } from '../../components/ui';
import { statusLabel } from '../../components/ui/status';
import type { MyInvitation } from '../../types';

/** Invitations waiting for this email. Only the link in the email can accept one. */
export function InvitationNotice({
  invitations,
  email,
}: {
  invitations: MyInvitation[];
  email?: string;
}) {
  if (invitations.length === 0) return null;
  return (
    <Notice tone="success" title="You have an invitation">
      {invitations.map((i, k) => (
        <p key={k}>
          {i.inviterName ? `${i.inviterName} invited you to ` : 'You are invited to '}
          <strong>{i.businessName}</strong> as {statusLabel(i.role)}.
        </p>
      ))}
      <p>Open the link in the email we sent to {email ?? 'you'}.</p>
    </Notice>
  );
}
