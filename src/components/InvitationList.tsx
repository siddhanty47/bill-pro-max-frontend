/**
 * @file Invitation list component showing pending/past invitations.
 * Owner can cancel pending invitations.
 */
import type { Invitation } from '../types';
import { useCancelInvitationMutation, useResendInvitationMutation } from '../api/invitationApi';
import { formatDate } from '../utils/format';
import { Button, DataTable, EmptyState, RowActions, StatusChip, useToast, type Column } from './ui';
import { useConfirm } from './bulk';
import { getErrorMessage } from '../api/baseApi';
import { roleTone } from './ui/status';

interface InvitationListProps {
  invitations: Invitation[];
  businessId: string;
}

export function InvitationList({ invitations, businessId }: InvitationListProps) {
  const [cancelInvitation] = useCancelInvitationMutation();
  const [resendInvitation, resending] = useResendInvitationMutation();

  const toast = useToast();
  const { ask, dialog } = useConfirm();

  const handleCancel = (inv: Invitation) =>
    ask({
      title: 'Cancel invitation?',
      body: `The link sent to ${inv.email} stops working.`,
      confirmLabel: 'Cancel invitation',
      cancelLabel: 'Keep it',
      danger: true,
      onConfirm: async () => {
        try {
          await cancelInvitation({ businessId, invitationId: inv._id }).unwrap();
          toast.show('Invitation cancelled');
        } catch (err) {
          toast.show(getErrorMessage(err), 'danger');
        }
      },
    });

  const handleResend = async (inv: Invitation) => {
    try {
      await resendInvitation({ businessId, invitationId: inv._id }).unwrap();
      toast.show(`Invitation sent to ${inv.email}`);
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  const actionsCell = (inv: Invitation) => {
    const canResend =
      inv.status === 'pending' || inv.status === 'expired' || inv.status === 'cancelled';
    if (!canResend) return null;
    return (
      <RowActions
        primary={
          <Button
            size="sm"
            loading={resending.isLoading && resending.originalArgs?.invitationId === inv._id}
            onClick={() => handleResend(inv)}
          >
            Resend
          </Button>
        }
        items={
          inv.status === 'pending'
            ? [
                {
                  label: 'Cancel invitation',
                  onClick: () => handleCancel(inv),
                  tone: 'danger',
                },
              ]
            : []
        }
      />
    );
  };

  const columns: Column<Invitation>[] = [
    { key: 'email', header: 'Email' },
    {
      key: 'role',
      header: 'Role',
      nowrap: true,
      render: inv => <StatusChip status={inv.role} tone={roleTone(inv.role)} />,
    },
    {
      key: 'status',
      header: 'Status',
      nowrap: true,
      render: inv => <StatusChip status={inv.status} />,
    },
    { key: 'createdAt', header: 'Sent', nowrap: true, render: inv => formatDate(inv.createdAt) },
    { key: 'actions', header: '', align: 'right', nowrap: true, render: actionsCell },
  ];

  return (
    <>
      <DataTable
        aria-label="Invitations"
        columns={columns}
        rows={invitations}
        rowKey={inv => inv._id}
        empty={<EmptyState title="No pending invitations" />}
        mobile={{
          title: inv => inv.email,
          badge: inv => <StatusChip status={inv.status} />,
          meta: inv => [
            <StatusChip key="role" status={inv.role} />,
            `Sent ${formatDate(inv.createdAt)}`,
          ],
          actions: actionsCell,
        }}
      />
      {dialog}
    </>
  );
}
