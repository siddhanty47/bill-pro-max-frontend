/**
 * @file Member list component showing business team members.
 * Owner can edit roles and remove members.
 */
import { useState } from 'react';
import type { BusinessMember } from '../types';
import { useUpdateMemberRoleMutation, useRemoveMemberMutation } from '../api/memberApi';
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
  { value: 'staff', label: 'Staff (yard)' },
  { value: 'accountant', label: 'Accountant' },
  { value: 'viewer', label: 'CA / Viewer' },
  { value: 'employee', label: 'Employee (own attendance only)' },
];

export function MemberList({ members, businessId, onInvite }: MemberListProps) {
  const { user } = useAuth();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [updateRole] = useUpdateMemberRoleMutation();
  const [removeMember] = useRemoveMemberMutation();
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
      <StatusChip status={member.role} tone={roleTone(member.role)} />
    );

  const actionsCell = (member: BusinessMember) =>
    isManageable(member) ? (
      <RowActions
        items={[
          {
            label: 'Change role',
            onClick: () => setEditingId(member._id),
          },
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
