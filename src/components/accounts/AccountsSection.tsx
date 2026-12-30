/**
 * Business settings: cash and bank accounts with their balances. Only the owner adds, edits,
 * makes default and archives; managers and accountants see the list.
 */
import { useState } from 'react';
import { DetailSection } from '../DetailPageShell';
import {
  Button,
  DataTable,
  FormDialog,
  Notice,
  RowActions,
  SkeletonRows,
  type Column,
} from '../ui';
import {
  useArchiveAccountMutation,
  useCreateAccountMutation,
  useGetAccountsQuery,
  useUpdateAccountMutation,
} from '../../api/accountApi';
import { useGetMembersQuery } from '../../api/memberApi';
import { getErrorMessage } from '../../api/baseApi';
import { useAuth } from '../../hooks/useAuth';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { formatDate, formatMoney } from '../../utils/format';
import { AccountForm } from './AccountForm';
import type { Account, CreateAccountInput } from '../../types';

const FORM_ID = 'account-form';

export function AccountsSection() {
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const { user } = useAuth();
  const {
    data: accounts,
    isLoading,
    isSuccess,
  } = useGetAccountsQuery({ businessId }, { skip: !currentBusinessId });
  const { data: members } = useGetMembersQuery(businessId, { skip: !currentBusinessId });
  const isOwner = members?.data?.find(m => m.userId === user?.id)?.role === 'owner';

  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [create, { isLoading: creating }] = useCreateAccountMutation();
  const [update, { isLoading: updating }] = useUpdateAccountMutation();
  const [archive] = useArchiveAccountMutation();

  if (isLoading) {
    return (
      <DetailSection title="Accounts" padded={false}>
        <SkeletonRows message="Loading accounts…" rows={2} />
      </DetailSection>
    );
  }
  if (!isSuccess) return null;

  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const save = (data: CreateAccountInput) =>
    run(async () => {
      if (editing === 'new') {
        await create({ businessId, data }).unwrap();
      } else if (editing) {
        const { name, openingBalance, openingDate } = data;
        await update({
          businessId,
          accountId: editing._id,
          data: { name, openingBalance, openingDate },
        }).unwrap();
      }
      setEditing(null);
    });

  const columns: Column<Account>[] = [
    { key: 'name', header: 'Name', render: a => (a.isDefault ? `${a.name} (default)` : a.name) },
    {
      key: 'kind',
      header: 'Kind',
      nowrap: true,
      render: a => (a.kind === 'cash' ? 'Cash' : 'Bank'),
    },
    {
      key: 'openingBalance',
      header: 'Opening',
      mono: true,
      align: 'right',
      hideOnMobile: true,
      render: a => formatMoney(a.openingBalance),
    },
    {
      key: 'openingDate',
      header: 'From',
      nowrap: true,
      hideOnMobile: true,
      render: a => formatDate(a.openingDate),
    },
    {
      key: 'balance',
      header: 'Balance',
      mono: true,
      align: 'right',
      nowrap: true,
      render: a => formatMoney(a.balance ?? 0),
    },
  ];
  const actions = (a: Account) => (
    <RowActions
      items={[
        { label: 'Edit', onClick: () => setEditing(a) },
        ...(a.isDefault
          ? []
          : [
              {
                label: 'Make default',
                onClick: () =>
                  void run(() =>
                    update({ businessId, accountId: a._id, data: { isDefault: true } }).unwrap()
                  ),
              },
            ]),
        {
          label: 'Archive',
          tone: 'danger' as const,
          onClick: () => void run(() => archive({ businessId, accountId: a._id }).unwrap()),
        },
      ]}
    />
  );
  if (isOwner) {
    columns.push({ key: 'actions', header: '', align: 'right', nowrap: true, render: actions });
  }

  return (
    <DetailSection
      title="Accounts"
      count={accounts.length}
      padded={false}
      actions={
        isOwner ? (
          <Button size="sm" icon="plus" onClick={() => setEditing('new')}>
            New account
          </Button>
        ) : undefined
      }
    >
      {error && !editing && <Notice tone="danger">{error}</Notice>}
      <DataTable
        aria-label="Accounts"
        columns={columns}
        rows={accounts}
        rowKey={a => a._id}
        mobile={{
          title: a => a.name,
          badge: a => <span className="mono">{formatMoney(a.balance ?? 0)}</span>,
          meta: a => [a.kind === 'cash' ? 'Cash' : 'Bank', a.isDefault ? 'Default' : ''],
          ...(isOwner && { actions, actionsPlacement: 'trailing' as const }),
        }}
      />
      <FormDialog
        isOpen={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'New account' : 'Edit account'}
        formId={FORM_ID}
        submitLabel="Save account"
        isSaving={creating || updating}
        isDirty={dirty}
        error={editing ? (error ?? undefined) : undefined}
      >
        {editing !== null && (
          <AccountForm
            key={editing === 'new' ? 'new' : editing._id}
            formId={FORM_ID}
            account={editing === 'new' ? undefined : editing}
            onSubmit={save}
            onDirtyChange={setDirty}
            isSaving={creating || updating}
          />
        )}
      </FormDialog>
    </DetailSection>
  );
}
