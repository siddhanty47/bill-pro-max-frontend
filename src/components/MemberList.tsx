/**
 * @file Member list component showing business team members.
 * Owner can edit roles and remove members.
 */
import { useState } from 'react';
import type { BusinessMember } from '../types';
import {
  useRemoveMemberMutation,
  useSetMemberWhatsAppMutation,
  useUpdateMemberRoleMutation,
} from '../api/memberApi';
import { useGetWhatsAppQuery } from '../api/whatsappApi';
import { useAuth } from '../hooks/useAuth';
import { formatDate } from '../utils/format';
import {
  Button,
  DataTable,
  EmptyState,
  RowActions,
  Select,
  StatusChip,
  useToast,
  type Column,
} from './ui';
import { useConfirm } from './bulk';
import { getErrorMessage } from '../api/baseApi';
import { roleTone } from './ui/status';

interface MemberListProps {
  members: BusinessMember[];
  businessId: string;
  /** Shown as the empty-state action when there are no members. */
  onInvite?: () => void;
}

const ROLES = [
  { value: 'owner', label: 'Owner' },
  { value: 'manager', label: 'Manager' },
  { value: 'staff', label: 'Staff' },
  { value: 'accountant', label: 'Accountant' },
  { value: 'viewer', label: 'Viewer' },
  { value: 'employee', label: 'Employee (own attendance only)' },
];

export function MemberList({ members, businessId, onInvite }: MemberListProps) {
  const { user } = useAuth();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [updateRole] = useUpdateMemberRoleMutation();
  const [removeMember] = useRemoveMemberMutation();
  const [setWhatsApp] = useSetMemberWhatsAppMutation();
  const { data: whatsapp } = useGetWhatsAppQuery();
  const isOwner = members.some(m => m.userId === user?.id && m.role === 'owner');
  const toast = useToast();
  const { ask, dialog } = useConfirm();

  const handleRoleChange = async (member: BusinessMember, newRole: string) => {
    if (newRole === member.role) {
      setEditingId(null);
      return;
    }
    try {
      await updateRole({ businessId, memberId: member._id, role: newRole }).unwrap();
      toast.show('Role changed');
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
    setEditingId(null);
  };

  const handleRemove = (member: BusinessMember) =>
    ask({
      title: 'Remove member?',
      body: `${member.name || member.email} loses access to this business.`,
      confirmLabel: 'Remove',
      danger: true,
      onConfirm: async () => {
        try {
          await removeMember({ businessId, memberId: member._id }).unwrap();
          toast.show('Member removed');
        } catch (err) {
          toast.show(getErrorMessage(err), 'danger');
        }
      },
    });

  const switchWhatsApp = async (member: BusinessMember, allowed: boolean) => {
    try {
      await setWhatsApp({ businessId, memberId: member._id, allowed }).unwrap();
      toast.show(allowed ? 'WhatsApp is on for this member' : 'WhatsApp is off for this member');
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  /** Only the owner may switch it; an employee login has no assistant to reach. */
  const whatsAppItem = (member: BusinessMember) => {
    if (!isOwner || !whatsapp?.available || member.role === 'employee') return [];
    return member.whatsappBlocked
      ? [{ label: 'Allow WhatsApp', onClick: () => void switchWhatsApp(member, true) }]
      : [
          {
            label: 'Turn off WhatsApp',
            onClick: () =>
              ask({
                title: 'Turn off WhatsApp?',
                body: `${member.name || member.email} can no longer read or change this business from WhatsApp, and gets no alerts there. Use this when a phone is lost. The app itself still works for them.`,
                confirmLabel: 'Turn off',
                danger: true,
                onConfirm: () => switchWhatsApp(member, false),
              }),
          },
        ];
  };

  const isManageable = (member: BusinessMember) =>
    member.role !== 'owner' && member.userId !== user?.id;

  const roleCell = (member: BusinessMember, focus = false) =>
    editingId === member._id ? (
      <Select
        aria-label="Role"
        value={member.role}
        onChange={e => handleRoleChange(member, e.target.value)}
        onBlur={() => setEditingId(null)}
        autoFocus={focus}
        onKeyDown={e => e.key === 'Escape' && setEditingId(null)}
      >
        {ROLES.map(r => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </Select>
    ) : (
      <>
        <StatusChip status={member.role} tone={roleTone(member.role)} />
        {member.whatsappBlocked && (
          <>
            {' '}
            <StatusChip status="off" tone="warning">
              WhatsApp off
            </StatusChip>
          </>
        )}
      </>
    );

  const actionsCell = (member: BusinessMember) =>
    isManageable(member) ? (
      <RowActions
        items={[
          {
            label: 'Change role',
            onClick: () => setEditingId(member._id),
          },
          ...whatsAppItem(member),
          { label: 'Remove', onClick: () => handleRemove(member), tone: 'danger' },
        ]}
      />
    ) : null;

  const columns: Column<BusinessMember>[] = [
    { key: 'name', header: 'Name', render: m => m.name || '—' },
    { key: 'email', header: 'Email' },
    { key: 'role', header: 'Role', nowrap: true, render: m => roleCell(m, true) },
    { key: 'joinedAt', header: 'Joined', nowrap: true, render: m => formatDate(m.joinedAt) },
    { key: 'actions', header: '', align: 'right', nowrap: true, render: actionsCell },
  ];

  return (
    <>
      <DataTable
        aria-label="Members"
        columns={columns}
        rows={members}
        rowKey={m => m._id}
        empty={
          <EmptyState
            title="No members yet"
            action={
              onInvite && (
                <Button variant="primary" icon="plus" onClick={onInvite}>
                  Invite member
                </Button>
              )
            }
          />
        }
        mobile={{
          title: m => m.name || m.email,
          subtitle: m => (m.name ? m.email : undefined),
          badge: roleCell,
          meta: m => [`Joined ${formatDate(m.joinedAt)}`],
          actions: actionsCell,
          actionsPlacement: 'trailing',
        }}
      />
      {dialog}
    </>
  );
}
