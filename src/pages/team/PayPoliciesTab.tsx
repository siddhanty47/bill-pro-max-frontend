/**
 * @file Team › Pay policies: the business's pay rules per kind of employee. Owners and
 * managers only (the Team page shows the tab to them alone).
 */
import { useCallback, useState } from 'react';
import {
  useArchivePayPolicyMutation,
  useCreatePayPolicyMutation,
  useGetPayPoliciesQuery,
  useSetDefaultPayPolicyMutation,
  useUnarchivePayPolicyMutation,
  useUpdatePayPolicyMutation,
} from '../../api/payPolicyApi';
import { getErrorMessage } from '../../api/baseApi';
import {
  Button,
  Card,
  Checkbox,
  DataTable,
  EmptyState,
  ErrorMessage,
  FilterBar,
  FormDialog,
  RowActions,
  SkeletonRows,
  StatusChip,
  useToast,
  type Column,
} from '../../components/ui';
import { PayPolicyForm } from '../../components/forms/PayPolicyForm';
import { policySummary } from './policySummary';
import type { CreatePayPolicyInput, PayPolicy } from '../../types';
import styles from './PayPoliciesTab.module.css';

const FORM_ID = 'pay-policy-form';

const payTypeLabel = (p: PayPolicy): string => (p.payType === 'daily' ? 'Daily' : 'Monthly');

export function PayPoliciesTab({ businessId }: { businessId: string }) {
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<PayPolicy | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [formError, setFormError] = useState<string>();
  const toast = useToast();

  const { data, isLoading, error, refetch } = useGetPayPoliciesQuery({
    businessId,
    includeArchived: showArchived || undefined,
  });
  const [createPolicy, { isLoading: isCreating }] = useCreatePayPolicyMutation();
  const [updatePolicy, { isLoading: isUpdating }] = useUpdatePayPolicyMutation();
  const [setDefault] = useSetDefaultPayPolicyMutation();
  const [archive] = useArchivePayPolicyMutation();
  const [unarchive] = useUnarchivePayPolicyMutation();

  const openForm = (p: PayPolicy | null) => {
    setEditing(p);
    setFormError(undefined);
    setIsFormOpen(true);
  };
  const closeForm = useCallback(() => setIsFormOpen(false), []);

  const save = async (input: CreatePayPolicyInput) => {
    setFormError(undefined);
    try {
      if (editing) {
        await updatePolicy({ businessId, id: editing._id, data: input }).unwrap();
      } else {
        await createPolicy({ businessId, data: input }).unwrap();
      }
      setIsFormOpen(false);
      toast.show('Pay policy saved');
    } catch (err) {
      setFormError(getErrorMessage(err));
    }
  };

  const run = async (action: Promise<unknown>, done: string) => {
    try {
      await action;
      toast.show(done);
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  const actions = (p: PayPolicy) => (
    <RowActions
      primary={
        <Button size="sm" onClick={() => openForm(p)}>
          Edit
        </Button>
      }
      items={[
        ...(!p.isDefault && !p.isArchived
          ? [
              {
                label: 'Make default',
                onClick: () =>
                  void run(
                    setDefault({ businessId, id: p._id }).unwrap(),
                    `${p.name} is the default`
                  ),
              },
              {
                label: 'Archive',
                onClick: () =>
                  void run(archive({ businessId, id: p._id }).unwrap(), `${p.name} archived`),
              },
            ]
          : []),
        ...(p.isArchived
          ? [
              {
                label: 'Unarchive',
                onClick: () =>
                  void run(unarchive({ businessId, id: p._id }).unwrap(), `${p.name} unarchived`),
              },
            ]
          : []),
      ]}
    />
  );

  const badge = (p: PayPolicy) =>
    p.isDefault ? (
      <StatusChip status="default" tone="success">
        Default
      </StatusChip>
    ) : p.isArchived ? (
      <StatusChip status="archived" />
    ) : null;

  const columns: Column<PayPolicy>[] = [
    {
      key: 'name',
      header: 'Policy',
      render: p => (
        <span className={styles.name}>
          {p.name}
          {badge(p)}
        </span>
      ),
    },
    { key: 'payType', header: 'Pay', nowrap: true, render: payTypeLabel },
    { key: 'offs', header: 'Weekly off', nowrap: true, render: p => policySummary(p).offs },
    { key: 'overtime', header: 'Overtime', render: p => policySummary(p).overtime },
    {
      key: 'offDay',
      header: 'Off day worked',
      hideOnMobile: true,
      render: p => policySummary(p).offDay.replace('Off day worked: ', ''),
    },
    { key: 'leave', header: 'Paid leave', hideOnMobile: true, render: p => policySummary(p).leave },
    {
      key: 'employeeCount',
      header: 'Employees',
      mono: true,
      align: 'right',
      render: p => String(p.employeeCount ?? 0),
    },
    { key: 'actions', header: '', align: 'right', nowrap: true, render: actions },
  ];

  return (
    <div className={styles.stack}>
      <FilterBar>
        <Checkbox
          label="Show archived"
          checked={showArchived}
          onChange={e => setShowArchived(e.target.checked)}
        />
        {!!data?.length && (
          <Button icon="plus" className={styles.add} onClick={() => openForm(null)}>
            Add policy
          </Button>
        )}
      </FilterBar>

      {isLoading ? (
        <SkeletonRows message="Loading pay policies…" />
      ) : error ? (
        <ErrorMessage error={error} onRetry={refetch} />
      ) : (
        <Card padded={false}>
          <DataTable
            aria-label="Pay policies"
            columns={columns}
            rows={data ?? []}
            rowKey={p => p._id}
            empty={
              <EmptyState
                title="No pay policies yet"
                action={
                  <Button variant="primary" icon="plus" onClick={() => openForm(null)}>
                    Add policy
                  </Button>
                }
              />
            }
            mobile={{
              title: p => p.name,
              badge,
              subtitle: p => policySummary(p).overtime,
              meta: p => [
                payTypeLabel(p),
                policySummary(p).offs,
                policySummary(p).leave,
                <span key="n">
                  <span className="mono">{p.employeeCount ?? 0}</span> employees
                </span>,
              ],
              actions,
            }}
          />
        </Card>
      )}

      <FormDialog
        isOpen={isFormOpen}
        onClose={closeForm}
        title={editing ? 'Edit pay policy' : 'Add pay policy'}
        formId={FORM_ID}
        submitLabel="Save policy"
        isSaving={isCreating || isUpdating}
        isDirty={dirty}
        error={formError}
      >
        <PayPolicyForm
          key={editing?._id ?? 'new'}
          formId={FORM_ID}
          initialData={editing ?? undefined}
          onSubmit={save}
          onDirtyChange={setDirty}
        />
      </FormDialog>
    </div>
  );
}
