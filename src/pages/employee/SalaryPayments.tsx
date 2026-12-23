/**
 * The employee Salary tab's money half: where the month stands (Paid / Part paid / Due, after
 * any advance carried in), Pay salary and Salary advance, and the month's salary payments.
 * Backend rules: docs/features/transactions.md, "Salary".
 */
import { useId, useState } from 'react';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import {
  useGetSalaryMonthQuery,
  usePaySalaryMutation,
  useUpdateSalaryPaymentMutation,
} from '../../api/salaryApi';
import { useDeletePaymentMutation } from '../../api/paymentApi';
import { useGetAccountsQuery } from '../../api/accountApi';
import { getErrorMessage } from '../../api/baseApi';
import { DetailField, DetailSection } from '../../components/DetailPageShell';
import {
  SalaryPaymentForm,
  type SalaryPaymentValues,
} from '../../components/forms/SalaryPaymentForm';
import { useConfirm } from '../../components/bulk';
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorMessage,
  FormDialog,
  RowActions,
  Spinner,
  StatusChip,
  useToast,
  type Column,
} from '../../components/ui';
import { formatDate, formatMoney } from '../../utils/format';
import type { Payment, SalaryMonth } from '../../types';
import styles from './SalaryPayments.module.css';

interface SalaryPaymentsProps {
  employeeId: string;
  /** YYYY-MM */
  month: string;
  /** e.g. "November 2026" */
  monthLabel: string;
  /** Active employee with a salary type: Pay salary and Salary advance are offered */
  canPay: boolean;
}

type Dialog = { mode: 'pay' } | { mode: 'advance' } | { mode: 'edit'; payment: Payment } | null;

function statusChip(m: SalaryMonth) {
  switch (m.status) {
    case 'paid':
      return <StatusChip status="paid" />;
    case 'part_paid':
      return <StatusChip status="partial">Part paid</StatusChip>;
    case 'due':
      return <StatusChip status="due">Due</StatusChip>;
    default:
      return <StatusChip status="none">Nothing earned</StatusChip>;
  }
}

export function SalaryPayments({ employeeId, month, monthLabel, canPay }: SalaryPaymentsProps) {
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const toast = useToast();
  const { ask, dialog: confirmDialog } = useConfirm();
  const reasonId = useId();

  const {
    data,
    isLoading,
    error: loadError,
    refetch,
  } = useGetSalaryMonthQuery({ businessId, employeeId, month }, { skip: !currentBusinessId });
  const { data: accounts } = useGetAccountsQuery(
    { businessId, includeArchived: true },
    { skip: !currentBusinessId }
  );
  const accountName = (id?: string) => accounts?.find(a => a._id === id)?.name ?? '';

  const [paySalary, { isLoading: isPaying }] = usePaySalaryMutation();
  const [updatePayment, { isLoading: isUpdating }] = useUpdateSalaryPaymentMutation();
  const [deletePayment] = useDeletePaymentMutation();

  const [dialog, setDialog] = useState<Dialog>(null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string>();

  const open = (next: Dialog) => {
    setError(undefined);
    setDirty(false);
    setDialog(next);
  };

  const save = async (values: SalaryPaymentValues) => {
    if (!dialog) return;
    try {
      if (dialog.mode === 'edit') {
        await updatePayment({
          businessId,
          employeeId,
          paymentId: dialog.payment._id,
          data: values,
        }).unwrap();
        toast.show('Salary payment saved');
      } else {
        const advance = dialog.mode === 'advance';
        await paySalary({
          businessId,
          employeeId,
          data: { ...values, month, ...(advance ? { advance: true } : {}) },
        }).unwrap();
        toast.show(advance ? 'Advance saved' : 'Salary saved');
      }
      setDialog(null);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const remove = (payment: Payment) =>
    ask({
      title: `Delete salary payment of ${formatMoney(payment.amount)}?`,
      body: 'The payment is removed for good and the month owes this amount again.',
      confirmLabel: 'Delete payment',
      danger: true,
      onConfirm: async () => {
        try {
          await deletePayment({ businessId, paymentId: payment._id }).unwrap();
          toast.show('Salary payment deleted');
        } catch (err) {
          toast.show(getErrorMessage(err), 'danger');
        }
      },
    });

  if (isLoading) return <Spinner message="Loading salary payments…" />;
  if (loadError) return <ErrorMessage error={loadError} onRetry={() => void refetch()} />;
  if (!data) return null;

  const nothingDue = data.due <= 0;
  const rowActions = (p: Payment) => (
    <RowActions
      items={[
        { label: 'Edit', onClick: () => open({ mode: 'edit', payment: p }) },
        { label: 'Delete', tone: 'danger', onClick: () => remove(p) },
      ]}
    />
  );

  const columns: Column<Payment>[] = [
    { key: 'date', header: 'Date', nowrap: true, render: p => formatDate(p.date) },
    {
      key: 'kind',
      header: 'Type',
      render: p =>
        p.salaryAdvance ? (
          <StatusChip status="advance" tone="info">
            Advance
          </StatusChip>
        ) : (
          'Salary'
        ),
    },
    {
      key: 'account',
      header: 'Account',
      hideOnMobile: true,
      render: p => accountName(p.accountId),
    },
    {
      key: 'amount',
      header: 'Amount',
      mono: true,
      align: 'right',
      render: p => formatMoney(p.amount),
    },
    { key: 'actions', header: '', align: 'right', nowrap: true, render: rowActions },
  ];

  const dialogTitle =
    dialog?.mode === 'edit'
      ? 'Edit salary payment'
      : `${dialog?.mode === 'advance' ? 'Salary advance' : 'Pay salary'} · ${monthLabel}`;

  return (
    <>
      <DetailSection title="Salary status" actions={statusChip(data)}>
        <DetailField label="Earned" value={formatMoney(data.earned)} mono />
        {data.carriedIn > 0 && (
          <DetailField
            label="Carried from last month"
            value={formatMoney(data.carriedIn)}
            mono
            hint="Paid ahead in an earlier month"
          />
        )}
        <DetailField label="Paid" value={formatMoney(data.paid)} mono />
        <DetailField label="Due" value={formatMoney(data.due)} mono />
        {data.carriedOut > 0 && (
          <DetailField
            label="Carries to next month"
            value={formatMoney(data.carriedOut)}
            mono
            hint="Paid beyond what was earned"
          />
        )}
      </DetailSection>

      <Card
        title="Salary payments"
        count={data.payments.length}
        padded={false}
        actions={
          canPay && (
            <div className={styles.actions}>
              {nothingDue && (
                <span id={reasonId} className={styles.reason}>
                  Nothing due
                </span>
              )}
              <Button size="sm" onClick={() => open({ mode: 'advance' })}>
                Salary advance
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={nothingDue}
                aria-describedby={nothingDue ? reasonId : undefined}
                onClick={() => open({ mode: 'pay' })}
              >
                Pay salary
              </Button>
            </div>
          )
        }
      >
        <DataTable
          aria-label="Salary payments"
          columns={columns}
          rows={data.payments}
          rowKey={p => p._id}
          empty={<EmptyState title="No salary paid this month" />}
          mobile={{
            title: p => <span className="mono">{formatMoney(p.amount)}</span>,
            badge: p =>
              p.salaryAdvance ? (
                <StatusChip status="advance" tone="info">
                  Advance
                </StatusChip>
              ) : undefined,
            meta: p => [formatDate(p.date), accountName(p.accountId)],
            actions: rowActions,
            actionsPlacement: 'trailing',
          }}
        />
      </Card>

      <FormDialog
        isOpen={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialogTitle}
        formId="salary-payment-form"
        submitLabel={dialog?.mode === 'advance' ? 'Save advance' : 'Save salary'}
        isSaving={isPaying || isUpdating}
        isDirty={dirty}
        error={error}
      >
        {dialog && (
          <SalaryPaymentForm
            formId="salary-payment-form"
            initial={dialog.mode === 'edit' ? dialog.payment : undefined}
            defaultAmount={dialog.mode === 'pay' ? data.due : undefined}
            onSubmit={save}
            onDirtyChange={setDirty}
          />
        )}
      </FormDialog>
      {confirmDialog}
    </>
  );
}
