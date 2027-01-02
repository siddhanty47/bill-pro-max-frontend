/**
 * Payments list page. Selected rows (on the visible page) export to CSV; there is no bulk
 * delete because the backend has no payment delete.
 */
import { useReportLinks } from '../reports/useReportLinks';
import { fyStartIso, todayIso } from '../reports/params';
import { useState, useRef } from 'react';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useNewParam } from '../hooks/useNewParam';
import { useHotkey } from '../hooks/useHotkey';
import { LIST_PAGE_SIZE, useListPage } from '../hooks/useListPage';
import { amountSorts, dateSorts, updatedSort, useListSort } from '../hooks/useListSort';
import { shortcutLabel } from '../hooks/usePlatform';
import {
  useGetPaymentsQuery,
  useCreatePaymentMutation,
  useCreateCashEntryMutation,
} from '../api/paymentApi';
import { useGetPartiesQuery } from '../api/partyApi';
import { useGetBillsQuery } from '../api/billApi';
import { useRecordDepositMutation } from '../api/depositApi';
import { useGetAccountsQuery } from '../api/accountApi';
import { AccountBalances } from './payments/AccountBalances';
import {
  KIND_LABEL,
  isEntryKind,
  kindOfPayment,
  salaryRowName,
  type EntryKind,
} from '../utils/transactionKind';
import { useBusinessRole } from '../hooks/useBusinessRole';
import { CashEntryForm } from '../components/forms/CashEntryForm';
import {
  BulkActionBar,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorMessage,
  ListToolbar,
  Skeleton,
  type ListFilter,
  FormDialog,
  StatusChip,
  type Column,
  useToast,
} from '../components/ui';
import { ListPage } from '../components/ListPage';
import { PaymentForm } from '../components/forms/PaymentForm';
import { getErrorMessage } from '../api/baseApi';
import { formatDate, formatMoney } from '../utils/format';
import { csvFileName, downloadCsv } from '../utils/csv';
import { PaymentsSummary } from './payments/PaymentsSummary';
import { METHOD_LABELS, paymentsCsv, typeLabel } from './payments/paymentsCsv';
import { ExportCsvButton, MessageDialog, useBulkSelection } from '../components/bulk';
import type { Payment, CreatePaymentInput, RecordDepositInput, CashEntryInput } from '../types';
import { useBillIssueGate } from '../hooks/useBillIssueGate';
import { matchesSearch } from '../utils/search';
import styles from './PaymentsPage.module.css';
import { useAssistantPageContext } from '../components/assistant/pageContext';

/** Roles that record entries with no party (the backend's payment + account read) */
const ENTRY_ROLES = ['owner', 'manager', 'accountant'];

const ENTRY_ICON = {
  expense: 'arrow-up',
  other_income: 'arrow-down',
  owner_money: 'rupee',
  transfer: 'swap',
} as const;

const NOUN = { one: 'transaction', many: 'transactions' };

const byDate = (p: Payment) => p.date;
const byAmount = (p: Payment) => p.amount;

const SORTS = [
  ...dateSorts(byDate, { ownOrder: true }),
  ...amountSorts('Amount', byAmount),
  updatedSort<Payment>(p => p.updatedAt),
];

export function PaymentsPage() {
  const { currentBusinessId } = useCurrentBusiness();
  const reportLinks = useReportLinks([
    {
      type: 'collections-register',
      label: 'Collections register',
      params: { from: fyStartIso(), to: todayIso() },
    },
  ]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [createDirty, setCreateDirty] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [accountFilter, setAccountFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const [entryKind, setEntryKind] = useState<EntryKind | null>(null);
  const [entryDirty, setEntryDirty] = useState(false);
  const role = useBusinessRole();
  const canRecordEntries = role !== undefined && ENTRY_ROLES.includes(role);
  const isOwner = role === 'owner';
  const toast = useToast();
  const searchRef = useRef<HTMLInputElement>(null);

  const {
    data: payments,
    isLoading,
    error,
    refetch,
  } = useGetPaymentsQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  // Absent for roles that can't read accounts (no balances, no account filter)
  const { data: accounts } = useGetAccountsQuery(
    { businessId: currentBusinessId || '', includeArchived: true },
    { skip: !currentBusinessId }
  );
  const accountName = (id?: string) => accounts?.find(a => a._id === id)?.name;

  const { data: parties } = useGetPartiesQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  const { data: bills } = useGetBillsQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  const [createPayment, { isLoading: isPaying }] = useCreatePaymentMutation();
  const [recordDeposit, { isLoading: isHolding }] = useRecordDepositMutation();
  const isCreating = isPaying || isHolding;

  const handleCreate = () => {
    setIsModalOpen(true);
  };

  const [createCashEntry, { isLoading: isSavingEntry }] = useCreateCashEntryMutation();
  const openEntry = (kind: EntryKind) => {
    setEntryDirty(false);
    setEntryKind(kind);
  };
  const entryItems = canRecordEntries
    ? (['expense', 'other_income', 'owner_money', 'transfer'] as const)
        .filter(k => k !== 'owner_money' || isOwner)
        .map(k => ({
          id: k,
          label: KIND_LABEL[k],
          icon: ENTRY_ICON[k],
          onSelect: () => openEntry(k),
        }))
    : [];
  const handleEntry = async (input: CashEntryInput) => {
    try {
      await createCashEntry({ businessId: currentBusinessId!, data: input }).unwrap();
      toast.show(`${KIND_LABEL[input.kind]} saved`);
      setEntryKind(null);
    } catch (err) {
      setFailure(getErrorMessage(err));
    }
  };

  // ?new=expense (and the other entry kinds) opens that entry form once the role is known;
  // anything else opens a payment
  const [pendingEntry, setPendingEntry] = useState<EntryKind | null>(null);
  useNewParam(value => (isEntryKind(value) ? setPendingEntry(value) : handleCreate()), {
    enabled: !isModalOpen && !entryKind,
  });
  if (pendingEntry && role !== undefined) {
    // Settled once the role is known (state adjusted during render, no effect)
    setPendingEntry(null);
    if (canRecordEntries && (pendingEntry !== 'owner_money' || isOwner)) openEntry(pendingEntry);
  }
  useHotkey('alt+n', () => {
    if (!isModalOpen) handleCreate();
  });
  useHotkey('/', () => searchRef.current?.focus());

  // Paying a draft bill sends it: the same out-of-date and negative-stock checks as sending
  const issueGate = useBillIssueGate(currentBusinessId, { onError: setFailure });

  const handleSubmit = async (data: CreatePaymentInput) => {
    const bill = data.billId ? bills?.find(b => b._id === data.billId) : undefined;
    if (bill?.status === 'draft') {
      await issueGate.attempt(
        bill,
        async acknowledgeNegative => {
          await createPayment({
            businessId: currentBusinessId!,
            data: acknowledgeNegative ? { ...data, acknowledgeNegative } : data,
          }).unwrap();
          setIsModalOpen(false);
        },
        true,
        'pay'
      );
      return;
    }
    try {
      await createPayment({
        businessId: currentBusinessId!,
        data,
      }).unwrap();
      setIsModalOpen(false);
    } catch (err) {
      setFailure(getErrorMessage(err));
    }
  };

  /** Money marked as an advance is held in the party's deposits, apart from billing */
  const handleAdvance = async ({
    partyId,
    data,
  }: {
    partyId: string;
    data: RecordDepositInput;
  }) => {
    try {
      await recordDeposit({ businessId: currentBusinessId!, partyId, data }).unwrap();
      setIsModalOpen(false);
    } catch (err) {
      setFailure(getErrorMessage(err));
    }
  };

  const getPartyName = (partyId?: string) => {
    return parties?.find(p => p._id === partyId)?.name || 'Unknown';
  };
  /** The Party column: the party, an entry's category · payee, a transfer's accounts, or a salary */
  const rowName = (p: Payment) => {
    if (p.kind === 'salary') return salaryRowName(p);
    if (!isEntryKind(p.kind)) return getPartyName(p.partyId);
    if (p.kind === 'transfer') {
      return `${accountName(p.accountId) ?? 'Account'} → ${accountName(p.toAccountId) ?? 'Account'}`;
    }
    if (p.kind === 'owner_money') return p.payee || 'Owner';
    return [p.category, p.payee].filter(Boolean).join(' · ') || KIND_LABEL[p.kind];
  };

  /** A bone, not "Unknown", until the parties are here */
  const nameCell = (p: Payment) =>
    p.partyId && !parties && !isEntryKind(p.kind) ? <Skeleton /> : rowName(p);
  const moneyIn = (p: Payment) => p.type === 'receivable' && p.kind !== 'transfer';
  /** Phones show which way the money went: + in (green), − out; a transfer moves none */
  const signedAmount = (p: Payment) =>
    p.kind === 'transfer'
      ? formatMoney(p.amount)
      : `${moneyIn(p) ? '+' : '−'}${formatMoney(p.amount)}`;

  const hasCategories = typeFilter === 'expense' || typeFilter === 'other_income';
  const categoryOptions = hasCategories
    ? [
        ...new Set(
          (payments ?? []).filter(p => p.kind === typeFilter && p.category).map(p => p.category!)
        ),
      ].sort()
    : [];

  const sort = useListSort(SORTS, {
    date: byDate,
    type: typeLabel,
    partyId: rowName,
    amount: byAmount,
    method: p => METHOD_LABELS[p.method] ?? p.method,
    reference: p => p.reference,
    status: p => p.status,
    accountId: p => accountName(p.accountId),
  });
  const matchingPayments = (payments || []).filter(payment => {
    const party = parties?.find(p => p._id === payment.partyId);
    const matchesText = matchesSearch(searchTerm, [
      party?.name,
      party?.code,
      payment.reference,
      payment.category,
      payment.payee,
    ]);
    const matchesType = !typeFilter || kindOfPayment(payment) === typeFilter;
    const matchesCategory =
      !hasCategories || !categoryFilter || payment.category === categoryFilter;
    const matchesMethod = !methodFilter || payment.method === methodFilter;
    const matchesAccount = !accountFilter || payment.accountId === accountFilter;
    return matchesText && matchesType && matchesCategory && matchesMethod && matchesAccount;
  });
  const filteredPayments = sort.apply(matchingPayments);

  // The table pages the whole list (so Prev/Next covers every payment) on a page held here,
  // so the selection only ever covers the payments on screen. It clears on page, filter,
  // search or business change.
  const filtersKey = `${currentBusinessId}|${searchTerm}|${typeFilter}|${categoryFilter}|${methodFilter}|${accountFilter}|${sort.value}`;
  const [page, setPage] = useListPage(filtersKey, filteredPayments.length);
  const pageRows = filteredPayments.slice((page - 1) * LIST_PAGE_SIZE, page * LIST_PAGE_SIZE);
  const selection = useBulkSelection({
    rows: pageRows,
    rowKey: p => p._id,
    resetKey: `${filtersKey}|${page}`,
    label: p => `Select payment of ${formatMoney(p.amount)} on ${formatDate(p.date)}`,
  });
  const selectedPayments = selection.selectedRows;
  useAssistantPageContext({
    list: {
      entity: 'payments',
      filters: { type: typeFilter, method: methodFilter, account: accountFilter },
      search: searchTerm,
    },
    selected: {
      entity: 'payments',
      items: selectedPayments.map(p => ({
        id: p._id,
        label: `${formatMoney(p.amount)} on ${formatDate(p.date)}`,
      })),
    },
  });
  const exportSelected = () =>
    downloadCsv(csvFileName('payments'), paymentsCsv(selectedPayments, rowName));

  const columns: Column<Payment>[] = [
    { key: 'date', header: 'Date', nowrap: true, render: p => formatDate(p.date) },
    { key: 'type', header: 'Type', nowrap: true, hideOnMobile: true, render: typeLabel },
    { key: 'partyId', header: 'Party', render: nameCell },
    {
      key: 'amount',
      header: 'Amount',
      mono: true,
      align: 'right',
      nowrap: true,
      render: p => formatMoney(p.amount),
    },
    {
      key: 'method',
      header: 'Method',
      hideOnMobile: true,
      nowrap: true,
      render: p => METHOD_LABELS[p.method] ?? p.method,
    },
    {
      key: 'reference',
      header: 'Reference',
      mono: true,
      nowrap: true,
      hideOnMobile: true,
      render: p => p.reference || '—',
    },
    {
      key: 'status',
      header: 'Status',
      nowrap: true,
      render: p => <StatusChip status={p.status} />,
    },
    ...(accounts
      ? [
          {
            key: 'accountId',
            header: 'Account',
            nowrap: true,
            hideOnMobile: true,
            render: (p: Payment) => accountName(p.accountId) ?? '—',
          } satisfies Column<Payment>,
        ]
      : []),
  ];
  const kindsPresent = [...new Set((payments ?? []).map(kindOfPayment))];

  if (!currentBusinessId) {
    return <ErrorMessage error={{ message: 'Please select a business' }} />;
  }

  const filters: ListFilter[] = [
    {
      id: 'type',
      label: 'Type',
      quick: true,
      value: typeFilter,
      onChange: v => {
        setTypeFilter(v);
        setCategoryFilter('');
      },
      options: [
        { value: '', label: 'All types' },
        ...kindsPresent.map(k => ({ value: k, label: KIND_LABEL[k] })),
      ],
    },
  ];
  if (hasCategories) {
    filters.push({
      id: 'category',
      label: 'Category',
      value: categoryFilter,
      onChange: setCategoryFilter,
      options: [
        { value: '', label: 'All categories' },
        ...categoryOptions.map(c => ({ value: c, label: c })),
      ],
    });
  }
  if (accounts) {
    filters.push({
      id: 'account',
      label: 'Account',
      value: accountFilter,
      onChange: setAccountFilter,
      options: [
        { value: '', label: 'All accounts' },
        ...accounts.map(a => ({ value: a._id, label: a.name })),
      ],
    });
  }
  filters.push({
    id: 'method',
    label: 'Method',
    value: methodFilter,
    onChange: setMethodFilter,
    options: [
      { value: '', label: 'All methods' },
      { value: 'cash', label: 'Cash' },
      { value: 'bank_transfer', label: 'Bank transfer' },
      { value: 'upi', label: 'UPI' },
      { value: 'cheque', label: 'Cheque' },
      { value: 'other', label: 'Other' },
    ],
  });

  return (
    <>
      <ListPage
        idPrefix="transactions"
        title="Transactions"
        create={{ label: 'New payment', onClick: handleCreate }}
        menus={[
          { label: 'New entry', items: entryItems },
          { label: 'Reports', items: reportLinks },
        ]}
        figures={
          <>
            <AccountBalances accounts={(accounts ?? []).filter(a => a.isActive)} />
            {payments ? (
              <PaymentsSummary payments={payments} />
            ) : (
              !error && <Skeleton shape="block" className={styles.summaryBone} />
            )}
          </>
        }
        primary={
          <Button variant="primary" icon="plus" hint={shortcutLabel('N')} onClick={handleCreate}>
            Record payment
          </Button>
        }
      >
        <ListToolbar
          searchRef={searchRef}
          noun={NOUN}
          count={payments ? filteredPayments.length : undefined}
          search={{
            label: 'Search payments',
            hint: '/',
            placeholder: 'Party, category, payee or reference',
            value: searchTerm,
            onChange: setSearchTerm,
          }}
          filters={[...filters, sort.filter]}
        />

        {error ? (
          <ErrorMessage error={error} onRetry={refetch} />
        ) : (
          <Card padded={false} flush>
            <DataTable
              aria-label="Transactions"
              noun={NOUN}
              loading={isLoading && 'Loading payments…'}
              columns={columns}
              sort={sort.header}
              rows={filteredPayments}
              rowKey={p => p._id}
              rowLink={p => `/transactions/${p._id}`}
              selection={selection.selectionProp}
              page={page}
              onPageChange={setPage}
              empty={
                (payments || []).length === 0 ? (
                  <EmptyState
                    title="No payments yet"
                    hint="Money you receive and pay. A payment from a party goes to its oldest bills first."
                    action={
                      <Button variant="primary" icon="plus" onClick={handleCreate}>
                        Record payment
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState title="No payments match these filters" />
                )
              }
              mobile={{
                date: p => p.date,
                title: nameCell,
                value: signedAmount,
                valueTone: p => (moneyIn(p) ? 'positive' : undefined),
                subtitle: p => `${typeLabel(p)} · ${METHOD_LABELS[p.method] ?? p.method}`,
                badge: p => (p.status === 'completed' ? null : <StatusChip status={p.status} />),
                meta: p => [
                  accountName(p.accountId) ?? '',
                  p.reference ? (
                    <span key="reference" className="mono">
                      {p.reference}
                    </span>
                  ) : (
                    ''
                  ),
                ],
              }}
            />
          </Card>
        )}

        <BulkActionBar
          count={selectedPayments.length}
          noun={selectedPayments.length === 1 ? 'payment' : 'payments'}
          onClear={selection.clear}
        >
          <ExportCsvButton count={selectedPayments.length} onExport={exportSelected} />
        </BulkActionBar>
      </ListPage>

      <FormDialog
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Record payment"
        formId="payment-create-form"
        submitLabel="Record payment"
        isSaving={isCreating}
        isDirty={createDirty}
      >
        <PaymentForm
          formId="payment-create-form"
          onDirtyChange={setCreateDirty}
          parties={parties || []}
          bills={bills || []}
          onSubmit={handleSubmit}
          onSubmitAdvance={handleAdvance}
          isLoading={isCreating}
        />
      </FormDialog>

      {entryKind && (
        <FormDialog
          isOpen
          onClose={() => setEntryKind(null)}
          title={`New ${KIND_LABEL[entryKind].toLowerCase()}`}
          formId="cash-entry-form"
          submitLabel={`Save ${KIND_LABEL[entryKind].toLowerCase()}`}
          isSaving={isSavingEntry}
          isDirty={entryDirty}
        >
          <CashEntryForm
            formId="cash-entry-form"
            kind={entryKind}
            onDirtyChange={setEntryDirty}
            onSubmit={input => handleEntry(input as CashEntryInput)}
          />
        </FormDialog>
      )}

      {issueGate.dialog}

      <MessageDialog
        title="Couldn't record payment"
        message={failure}
        onClose={() => setFailure(null)}
      />
    </>
  );
}
