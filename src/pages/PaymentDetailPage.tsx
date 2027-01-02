/**
 * @fileoverview Payment detail view page
 * @description One payment on the detail-page model (docs/features/detail-pages-ui.md):
 * summary (amount, party, bill or site, date, method), "Applied to" (the bills and old balance
 * the receipt paid, plus any advance), Edit opens PaymentEditForm (amount, date, method,
 * reference, notes, site) and Delete sits under More. Tabs: Overview and History. Read only when
 * its one bill is cancelled or it is dated in a closed year of that bill's site.
 */
import { useAccess } from '../access/AccessContext';
import { KIND_LABEL, isEntryKind, kindOfPayment, salaryMonthLabel } from '../utils/transactionKind';
import { useGetAccountsQuery } from '../api/accountApi';
import { CashEntryForm } from '../components/forms/CashEntryForm';
import { typeLabel } from './payments/paymentsCsv';
import { useState } from 'react';
import { useRecordParam } from '../components/recordCard';
import { useBack } from '../navigation/navHistory';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useListedRecord } from '../hooks/useListedRecord';
import {
  useDeletePaymentMutation,
  useGetPaymentQuery,
  useUpdateCashEntryMutation,
  useUpdatePaymentMutation,
} from '../api/paymentApi';
import { useGetPartiesQuery } from '../api/partyApi';
import { useGetBillQuery } from '../api/billApi';
import { getErrorMessage } from '../api/baseApi';
import { DetailPageShell, DetailSection, DetailField } from '../components/DetailPageShell';
import {
  DocNumber,
  FormDialog,
  Notice,
  Table,
  TBody,
  Td,
  TextLink,
  Th,
  THead,
  Tr,
  useToast,
  type SummaryItem,
} from '../components/ui';
import { useConfirm } from '../components/bulk';
import { useSiteLock } from '../hooks/useSiteLock';
import ChangeHistoryTable from '../components/ChangeHistoryTable';
import { formatDate, formatMoney } from '../utils/format';
import { balanceDue } from '../utils/billMoney';
import { DEFAULT_SITE_LABEL } from '../utils/sites';
import type { Payment, UpdateCashEntryInput, UpdatePaymentInput } from '../types';
import { PaymentEditForm } from './payment/PaymentEditForm';
import { useAssistantPageContext } from '../components/assistant/pageContext';
import { dueKey, dueName, siteName } from '../components/payments/allocationLabels';

const METHOD_LABEL: Record<Payment['method'], string> = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  upi: 'UPI',
  cheque: 'Cheque',
  other: 'Other',
};

/**
 * The one bill a payment is tied to: a legacy `billId`, or a single hand-set bill row. Such a
 * payment keeps its bill when the amount changes, so the bill caps the amount and locks it.
 */
function soleBillId(payment: Payment | undefined): string | undefined {
  if (!payment) return undefined;
  const rows = payment.allocations ?? [];
  if (rows.length === 0) return payment.billId;
  const [only] = rows;
  return rows.length === 1 && only.billId && only.source === 'manual' ? only.billId : undefined;
}

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'history', label: 'History' },
];

/**
 * PaymentDetailPage displays the full details of a single payment record.
 * Route: /payments/:paymentId
 */
export function PaymentDetailPage() {
  const paymentId = useRecordParam('paymentId');
  const { currentBusinessId } = useCurrentBusiness();
  // After a delete: back to where the user came from (the list, a party…), else the list
  const { back: leaveDeleted } = useBack('/transactions');
  const toast = useToast();

  const {
    data: loaded,
    isLoading,
    error,
    refetch,
  } = useGetPaymentQuery(
    { businessId: currentBusinessId!, paymentId: paymentId! },
    { skip: !currentBusinessId || !paymentId }
  );
  const payment = useListedRecord(loaded, paymentId, [
    'getPayments',
    'getPaymentsByParty',
    'getPaymentsByBill',
  ]);
  const { data: parties } = useGetPartiesQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });
  const billId = soleBillId(payment);
  const { data: bill } = useGetBillQuery(
    { businessId: currentBusinessId!, billId: billId ?? '' },
    { skip: !currentBusinessId || !billId }
  );
  const [updatePayment, { isLoading: isSaving }] = useUpdatePaymentMutation();
  const [updateCashEntry, { isLoading: isSavingEntry }] = useUpdateCashEntryMutation();
  const entryKind = isEntryKind(payment?.kind) ? payment!.kind : undefined;
  const entryLabel = entryKind ? KIND_LABEL[entryKind].toLowerCase() : undefined;
  const isSalary = payment?.kind === 'salary';
  const { can, isOwner, manages: canOpenEmployee } = useAccess();
  const canSeeAccounts = can('read', 'account');
  const { data: accounts } = useGetAccountsQuery(
    { businessId: currentBusinessId ?? '', includeArchived: true },
    { skip: !currentBusinessId || !canSeeAccounts || (!entryKind && !isSalary) }
  );
  const accountName = (id?: string) =>
    accounts?.find(a => a._id === id)?.name ?? (canSeeAccounts ? id : '—');
  const [deletePayment] = useDeletePaymentMutation();
  const { ask, dialog: confirmDialog } = useConfirm();
  const siteLock = useSiteLock(currentBusinessId, payment?.partyId, bill?.agreementId);
  const yearLocked = siteLock.isLocked(payment?.date);

  const [activeTab, setActiveTab] = useState('overview');
  useAssistantPageContext(
    payment
      ? {
          tab: activeTab,
          record: {
            type: 'payment',
            id: payment._id,
            label: `${formatMoney(payment.amount)} on ${formatDate(payment.date)}`,
          },
        }
      : null
  );
  const [editing, setEditing] = useState(false);
  const [editDirty, setEditDirty] = useState(false);
  const [editError, setEditError] = useState<string>();

  const party = parties?.find(p => p._id === payment?.partyId);
  const partyName = party?.name || payment?.partyId || '';
  const siteText = payment?.siteCode
    ? party?.sites.find(s => s.code === payment.siteCode)
      ? `${payment.siteCode} — ${party.sites.find(s => s.code === payment.siteCode)!.address}`
      : payment.siteCode
    : DEFAULT_SITE_LABEL;

  const handleEdit = async (data: UpdatePaymentInput) => {
    if (!currentBusinessId || !paymentId) return;
    setEditError(undefined);
    if (Object.keys(data).length === 0) {
      setEditing(false);
      return;
    }
    try {
      await updatePayment({ businessId: currentBusinessId, paymentId, data }).unwrap();
      setEditing(false);
      toast.show('Payment saved');
    } catch (err) {
      setEditError(getErrorMessage(err));
    }
  };

  const handleEntryEdit = async (data: UpdateCashEntryInput) => {
    if (!currentBusinessId || !paymentId) return;
    setEditError(undefined);
    try {
      await updateCashEntry({ businessId: currentBusinessId, entryId: paymentId, data }).unwrap();
      setEditing(false);
      toast.show(`${KIND_LABEL[entryKind!]} saved`);
    } catch (err) {
      setEditError(getErrorMessage(err));
    }
  };

  const handleDelete = () => {
    if (!payment || !currentBusinessId) return;
    ask({
      title: `Delete ${entryLabel ?? 'payment'} of ${formatMoney(payment.amount)}?`,
      body: entryKind
        ? `The ${entryLabel} is removed for good.`
        : (payment.allocations ?? []).length > 0 || payment.billId
          ? 'The payment is removed for good and the bills it paid owe this money again.'
          : 'The payment is removed for good and the party owes this amount again.',
      confirmLabel: `Delete ${entryLabel ?? 'payment'}`,
      danger: true,
      onConfirm: async () => {
        try {
          await deletePayment({ businessId: currentBusinessId, paymentId: payment._id }).unwrap();
          toast.show(entryKind ? `${KIND_LABEL[entryKind]} deleted` : 'Payment deleted');
          leaveDeleted();
        } catch (err) {
          toast.show(getErrorMessage(err), 'danger');
        }
      },
    });
  };

  const lockedReason = 'The year is closed for this site';
  const locked = isSalary
    ? "Paid from the employee's salary: change it from the employee's month"
    : payment?.depositId
      ? "Made from a security deposit: change it from the party's deposits"
      : bill?.status === 'cancelled'
        ? "Payments on a cancelled bill can't change"
        : yearLocked
          ? lockedReason
          : undefined;

  // Owner money is the owner's alone (the backend refuses others)
  const canEdit = can('update', 'payment') && !isSalary && (entryKind !== 'owner_money' || isOwner);
  const actions =
    payment && currentBusinessId
      ? {
          edit: canEdit
            ? {
                onClick: () => {
                  setEditError(undefined);
                  setEditDirty(false);
                  setEditing(true);
                },
              }
            : undefined,
          more: canEdit
            ? [
                {
                  id: 'delete',
                  label: `Delete ${entryLabel ?? 'payment'}`,
                  icon: 'trash' as const,
                  short: 'Delete',
                  tone: 'danger' as const,
                  onSelect: handleDelete,
                  disabled: !!locked,
                  disabledReason: locked,
                },
              ]
            : [],
        }
      : undefined;

  const entrySummary = (p: Payment): SummaryItem[] => [
    { label: 'Amount', value: formatMoney(p.amount), mono: true },
    p.kind === 'transfer'
      ? { label: 'Moved', value: `${accountName(p.accountId)} → ${accountName(p.toAccountId)}` }
      : p.kind === 'owner_money'
        ? { label: 'Direction', value: p.type === 'receivable' ? 'Money in' : 'Money out' }
        : { label: 'Category', value: p.category ?? '' },
    { label: 'Date', value: formatDate(p.date) },
    { label: 'Method', value: METHOD_LABEL[p.method] ?? p.method },
  ];

  const employeeLink = (p: Payment) =>
    `/team/employees/${p.employeeId}?tab=salary&month=${p.salaryMonth}`;
  const employee = (p: Payment) =>
    canOpenEmployee && p.employeeId ? (
      <TextLink to={employeeLink(p)}>{p.payee || 'Employee'}</TextLink>
    ) : (
      p.payee || 'Employee'
    );

  const summary: SummaryItem[] | undefined = !payment
    ? undefined
    : isSalary
      ? [
          { label: 'Amount', value: formatMoney(payment.amount), mono: true },
          { label: 'Month', value: salaryMonthLabel(payment.salaryMonth) },
          { label: 'Date', value: formatDate(payment.date) },
          { label: 'Method', value: METHOD_LABEL[payment.method] ?? payment.method },
        ]
      : entryKind
        ? entrySummary(payment)
        : [
            { label: 'Amount', value: formatMoney(payment.amount), mono: true },
            {
              label: 'Party',
              value: <TextLink to={`/parties/${payment.partyId}`}>{partyName}</TextLink>,
            },
            billId
              ? {
                  label: 'Bill',
                  value: (
                    <DocNumber wrap value={bill?.billNumber ?? billId} to={`/bills/${billId}`} />
                  ),
                }
              : { label: 'Site', value: siteText },
            { label: 'Date', value: formatDate(payment.date) },
            { label: 'Method', value: METHOD_LABEL[payment.method] ?? payment.method },
          ];

  const applied = payment?.allocations ?? [];
  // Only a receipt (or a deposit adjustment) pays bills; deposits received/refunded never do
  const kind = payment ? kindOfPayment(payment) : undefined;
  const paysBills = kind === 'receipt' || kind === 'deposit_adjusted';
  const unapplied = paysBills ? (payment?.unapplied ?? 0) : 0;

  /** Most the amount may become: what its one bill still owes plus this payment */
  const maxAmount =
    payment && bill ? Math.round((balanceDue(bill) + payment.amount) * 100) / 100 : undefined;

  return (
    <DetailPageShell
      recordNoun="transaction"
      title={payment ? formatMoney(payment.amount) : 'Payment'}
      status={payment?.status}
      backTo="/transactions"
      backLabel="Transactions"
      isLoading={isLoading && !payment}
      loadingLabel="Loading payment…"
      error={error}
      onRetry={refetch}
      tabs={payment ? TABS : undefined}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      idPrefix="payment"
      summary={summary}
      actions={actions}
      locked={locked}
    >
      {payment && (
        <>
          {yearLocked && <Notice tone="warning">{siteLock.message}</Notice>}
          {payment.depositId && (
            <Notice tone="info">
              {kind === 'deposit_adjusted'
                ? "Adjusted from the party's security deposit."
                : `${kind === 'deposit_refunded' ? 'Deposit refunded' : 'Deposit received'}. Held apart from bills.`}{' '}
              <TextLink to={`/parties/${payment.partyId}`}>Manage in party deposits</TextLink>
            </Notice>
          )}
          {activeTab === 'overview' && entryKind && (
            <>
              <DetailSection title="Entry">
                <DetailField label="Type" value={KIND_LABEL[entryKind]} />
                {(entryKind === 'expense' || entryKind === 'other_income') && (
                  <>
                    <DetailField label="Category" value={payment.category} />
                    <DetailField label="Payee" value={payment.payee} />
                  </>
                )}
                {entryKind === 'owner_money' && (
                  <DetailField
                    label="Direction"
                    value={payment.type === 'receivable' ? 'Money in' : 'Money out'}
                  />
                )}
                {entryKind === 'transfer' ? (
                  <>
                    <DetailField label="From" value={accountName(payment.accountId)} />
                    <DetailField label="To" value={accountName(payment.toAccountId)} />
                  </>
                ) : (
                  <DetailField label="Account" value={accountName(payment.accountId)} />
                )}
                <DetailField label="Reference" value={payment.reference} mono />
              </DetailSection>
              <DetailSection title="Notes">
                <DetailField label="" value={payment.notes || undefined} />
              </DetailSection>
              <DetailSection title="Record info">
                <DetailField label="Created" value={formatDate(payment.createdAt)} />
                <DetailField label="Updated" value={formatDate(payment.updatedAt)} />
              </DetailSection>
            </>
          )}
          {activeTab === 'overview' && isSalary && (
            <>
              <DetailSection title="Salary">
                <DetailField label="Employee" value={employee(payment)} />
                <DetailField label="Month" value={salaryMonthLabel(payment.salaryMonth)} />
                <DetailField label="Advance" value={payment.salaryAdvance ? 'Yes' : 'No'} />
                <DetailField label="Account" value={accountName(payment.accountId)} />
                <DetailField label="Reference" value={payment.reference} mono />
              </DetailSection>
              <DetailSection title="Notes">
                <DetailField label="" value={payment.notes || undefined} />
              </DetailSection>
              <DetailSection title="Record info">
                <DetailField label="Created" value={formatDate(payment.createdAt)} />
                <DetailField label="Updated" value={formatDate(payment.updatedAt)} />
              </DetailSection>
            </>
          )}
          {activeTab === 'overview' && !entryKind && !isSalary && (
            <>
              <DetailSection title="Payment">
                <DetailField label="Type" value={typeLabel(payment)} />
                <DetailField label="Reference" value={payment.reference} mono />
                <DetailField label="Site" value={siteText} />
                {paysBills && payment.type === 'receivable' && (
                  <DetailField
                    label="Split"
                    value={payment.allocationMode === 'manual' ? 'Set by hand' : 'Automatic'}
                  />
                )}
                <DetailField label="Currency" value={payment.currency} />
              </DetailSection>
              {paysBills && payment.type === 'receivable' && applied.length + unapplied > 0 && (
                <DetailSection title="Applied to" padded={false}>
                  <Table detail aria-label="Applied to">
                    <THead>
                      <Tr>
                        <Th>Pays</Th>
                        <Th hideOnMobile>Site</Th>
                        <Th align="right">Amount</Th>
                      </Tr>
                    </THead>
                    <TBody>
                      {applied.map(row => (
                        <Tr key={dueKey(row)}>
                          <Td nowrap>
                            {row.billId ? (
                              <DocNumber
                                value={row.billNumber ?? row.billId}
                                to={`/bills/${row.billId}`}
                              />
                            ) : (
                              dueName({ kind: 'opening', siteCode: row.openingSite })
                            )}
                          </Td>
                          <Td hideOnMobile>{siteName(row.siteCode ?? row.openingSite)}</Td>
                          <Td align="right" mono>
                            {formatMoney(row.amount)}
                          </Td>
                        </Tr>
                      ))}
                      {unapplied > 0 && (
                        <Tr variant="total">
                          <Td>Left for later bills</Td>
                          <Td hideOnMobile />
                          <Td align="right" mono>
                            {formatMoney(unapplied)}
                          </Td>
                        </Tr>
                      )}
                    </TBody>
                  </Table>
                </DetailSection>
              )}
              <DetailSection title="Notes">
                <DetailField label="" value={payment.notes || undefined} />
              </DetailSection>
              <DetailSection title="Record info">
                <DetailField label="Created" value={formatDate(payment.createdAt)} />
                <DetailField label="Updated" value={formatDate(payment.updatedAt)} />
              </DetailSection>
            </>
          )}

          {activeTab === 'history' && (
            <ChangeHistoryTable documentType="payment" documentId={paymentId!} />
          )}

          {!locked && entryKind && (
            <FormDialog
              isOpen={editing}
              onClose={() => setEditing(false)}
              title={`Edit ${entryLabel}`}
              formId="cash-entry-edit-form"
              submitLabel={`Save ${entryLabel}`}
              isSaving={isSavingEntry}
              isDirty={editDirty}
              error={editError}
            >
              <CashEntryForm
                formId="cash-entry-edit-form"
                kind={entryKind}
                initial={payment}
                onSubmit={data => handleEntryEdit(data as UpdateCashEntryInput)}
                onDirtyChange={setEditDirty}
              />
            </FormDialog>
          )}
          {!locked && !entryKind && (
            <FormDialog
              isOpen={editing}
              onClose={() => setEditing(false)}
              title="Edit payment"
              formId="payment-edit-form"
              submitLabel="Save payment"
              isSaving={isSaving}
              isDirty={editDirty}
              error={editError}
            >
              <PaymentEditForm
                formId="payment-edit-form"
                payment={payment}
                sites={party?.sites ?? []}
                maxAmount={maxAmount}
                onSubmit={handleEdit}
                onDirtyChange={setEditDirty}
                isSaving={isSaving}
              />
            </FormDialog>
          )}
        </>
      )}
      {confirmDialog}
    </DetailPageShell>
  );
}
