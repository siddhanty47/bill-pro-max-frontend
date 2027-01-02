/**
 * Bills management page
 */
import { useAccess } from '../access/AccessContext';
import { useRefreshAllOutOfDate } from './bills/useRefreshAllOutOfDate';
import { OUT_OF_DATE_FILTER } from '../types';
import { useReportLinks } from '../reports/useReportLinks';
import { fyStartIso, todayIso } from '../reports/params';
import { useState, useRef } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useGetNavCountsQuery } from '../api/dashboardApi';
import { NotBilledTab } from './bills/notBilled/NotBilledTab';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useHotkey } from '../hooks/useHotkey';
import { useNewParam } from '../hooks/useNewParam';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { LIST_PAGE_SIZE, useListPage } from '../hooks/useListPage';
import {
  amountSorts,
  dateSorts,
  numberSorts,
  updatedSort,
  useListSort,
} from '../hooks/useListSort';
import { shortcutLabel } from '../hooks/usePlatform';
import {
  useGetBillsPageQuery,
  useGenerateBillMutation,
  useBulkGenerateBillsMutation,
} from '../api/billApi';
import { useGetPartiesQuery } from '../api/partyApi';
import { useGetAgreementsQuery } from '../api/agreementApi';
import { useBillGenerationProgress } from '../hooks/useBillGenerationProgress';
import {
  BulkActionBar,
  Button,
  Card,
  DataTable,
  DocNumber,
  EmptyState,
  ErrorMessage,
  ListToolbar,
  Skeleton,
  FormDialog,
  Modal,
  StatusChip,
  type Column,
} from '../components/ui';
import { ListPage } from '../components/ListPage';
import { BillForm } from '../components/forms/BillForm';
import { BulkBillForm } from '../components/forms/BulkBillForm';
import { isIssued } from '../utils/billStatus';
import { effectiveAmount } from '../utils/billMoney';
import { BulkBillProgress } from '../components/BulkBillProgress';
import { getErrorMessage } from '../api/baseApi';
import { formatDate, formatMoney } from '../utils/format';
import type { Bill, GenerateBillInput, BulkGenerateBillInput } from '../types';
import { MessageDialog, useBulkSelection, useConfirm } from '../components/bulk';
import { useBillBulkActions } from './bills/useBillBulkActions';
import { useBillRowActions } from './bills/useBillRowActions';
import { BillsSummary } from './bills/BillsSummary';
import styles from './BillsPage.module.css';
import { agreementSite } from '../utils/sites';
import { useAssistantPageContext } from '../components/assistant/pageContext';

const NOUN = { one: 'bill', many: 'bills' };

/** What each heading sorts by: the backend's field names */
const COLUMNS = {
  billNumber: 'billNumber',
  billDate: 'billDate',
  partyId: 'partyName',
  billingPeriod: 'billingPeriod.start',
  totalAmount: 'amount',
  amountPaid: 'amountPaid',
  status: 'status',
};

const SORTS = [
  // The list's own order; a bill made today can have an older bill date
  { value: 'created', label: 'Last created' },
  ...dateSorts<Bill>('billDate', { label: 'Bill date' }),
  ...numberSorts<Bill>('Bill no.', 'billNumber'),
  ...amountSorts<Bill>('Amount', 'amount'),
  updatedSort<Bill>('updatedAt'),
];

export function BillsPage() {
  const { currentBusinessId } = useCurrentBusiness();
  const reportLinks = useReportLinks([
    {
      type: 'sales-register',
      label: 'Sales register (GST)',
      params: { from: fyStartIso(), to: todayIso() },
    },
    {
      type: 'revenue-breakdown',
      label: 'Revenue breakdown',
      params: { ...{ from: fyStartIso(), to: todayIso() }, groupBy: 'month' },
    },
  ]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [createDirty, setCreateDirty] = useState(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  // `?status=overdue`: the dashboard's "Overdue bills" link opens the list filtered
  const location = useLocation();
  const [statusFilter, setStatusFilter] = useState(
    () => new URLSearchParams(location.search).get('status') ?? ''
  );
  const searchRef = useRef<HTMLInputElement>(null);

  // Status filter and search run on the server; the table shows one page at a time.
  const search = useDebouncedValue(searchTerm.trim());
  const sort = useListSort<Bill>(SORTS, COLUMNS);
  const filtersKey = `${search}|${statusFilter}|${sort.value}`;
  const [lastTotal, setLastTotal] = useState<number | undefined>(undefined);
  const [page, setPage] = useListPage(filtersKey, lastTotal);

  // The paged query's args minus `page`; also the source detail pages re-fetch from to step.
  const listArgs = {
    businessId: currentBusinessId || '',
    pageSize: LIST_PAGE_SIZE,
    search: search || undefined,
    status: statusFilter || undefined,
    ...sort.args,
  };
  const {
    data: pageData,
    currentData,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useGetBillsPageQuery({ ...listArgs, page }, { skip: !currentBusinessId });
  if (pageData && pageData.total !== lastTotal) setLastTotal(pageData.total);
  const hasFilters = Boolean(search || statusFilter);
  const bills = pageData?.rows ?? [];

  // Selection is per page of the server list: it clears on page, filter, search or business change.
  const selection = useBulkSelection({
    rows: bills,
    rowKey: bill => bill._id,
    resetKey: `${currentBusinessId}|${filtersKey}|${page}`,
    label: bill => `Select ${bill.billNumber}`,
  });
  const selectedBills = selection.selectedRows;
  useAssistantPageContext({
    list: { entity: 'bills', filters: { status: statusFilter }, search: searchTerm },
    selected: {
      entity: 'bills',
      items: selectedBills.map(b => ({ id: b._id, label: b.billNumber })),
    },
  });

  const { data: parties } = useGetPartiesQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  const { data: agreements } = useGetAgreementsQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  const [generateBill, { isLoading: isGenerating }] = useGenerateBillMutation();
  const [bulkGenerateBills, { isLoading: isBulkGenerating }] = useBulkGenerateBillsMutation();
  const [failure, setFailure] = useState<string | null>(null);
  const confirm = useConfirm();
  const {
    rowActions,
    primaryAction,
    dialog: rowDialog,
  } = useBillRowActions({
    businessId: currentBusinessId || '',
    ask: confirm.ask,
    onError: setFailure,
  });

  const { batches, startBatch, dismissBatch } = useBillGenerationProgress();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'not-billed' ? 'not-billed' : 'all';
  // The tab's count is last month's, from the sidebar counts (no pricing on page load)
  const { data: navCounts } = useGetNavCountsQuery(currentBusinessId ?? '', {
    skip: !currentBusinessId,
  });
  const refreshAll = useRefreshAllOutOfDate({
    businessId: currentBusinessId || '',
    ask: confirm.ask,
  });

  const bulk = useBillBulkActions({
    businessId: currentBusinessId || '',
    bills: selectedBills,
    ask: confirm.ask,
    onSucceeded: selection.remove,
  });

  const canCreate = useAccess().can('create', 'bill');
  const handleGenerate = () => {
    setIsModalOpen(true);
  };

  const handleBulkGenerate = () => {
    setIsBulkModalOpen(true);
  };

  useHotkey('alt+n', () => {
    if (canCreate && !isModalOpen && !isBulkModalOpen) handleGenerate();
  });
  useNewParam(handleGenerate, { enabled: canCreate && !isModalOpen && !isBulkModalOpen });
  useHotkey('/', () => searchRef.current?.focus());

  const handleSubmit = async (data: GenerateBillInput) => {
    try {
      const result = await generateBill({
        businessId: currentBusinessId!,
        data,
      }).unwrap();
      startBatch(result.batchId, result.jobCount);
      setIsModalOpen(false);
    } catch (err) {
      setFailure(getErrorMessage(err));
    }
  };

  const handleBulkSubmit = async (data: BulkGenerateBillInput) => {
    try {
      const result = await bulkGenerateBills({
        businessId: currentBusinessId!,
        data,
      }).unwrap();
      startBatch(result.batchId, result.jobCount);
      setIsBulkModalOpen(false);
    } catch (err) {
      setFailure(getErrorMessage(err));
    }
  };

  const getPartyName = (partyId: string) => {
    return parties?.find(p => p._id === partyId)?.name || 'Unknown';
  };

  /** The billed site's address, else its code (parties still loading: undefined) */
  const siteOf = (bill: Bill) => {
    const site = agreementSite(
      parties?.find(p => p._id === bill.partyId),
      bill.agreementId
    );
    return site?.address ?? site?.code;
  };

  /** Party name with the billed site as a quiet byline */
  const partyCell = (bill: Bill) => {
    const siteText = siteOf(bill);
    return (
      <span className={styles.party}>
        {parties ? getPartyName(bill.partyId) : <Skeleton shape="text" />}
        {siteText && <span className={styles.byline}>{siteText}</span>}
      </span>
    );
  };

  const billDateOf = (bill: Bill) => bill.billDate ?? bill.billingPeriod?.end ?? bill.createdAt;
  const periodOf = (bill: Bill) =>
    `${formatDate(bill.billingPeriod.start)} – ${formatDate(bill.billingPeriod.end)}`;

  /** Effective amount (total + issued notes); the original total under it when notes exist. */
  const amountCell = (bill: Bill) => {
    const effective = <span className="mono">{formatMoney(effectiveAmount(bill))}</span>;
    if (!bill.notesTotal) return effective;
    return (
      <span className={styles.amount}>
        {effective}
        <span className={styles.was}>
          was <span className="mono">{formatMoney(bill.totalAmount)}</span>
        </span>
      </span>
    );
  };

  const statusCell = (bill: Bill) => (
    <span className={styles.status}>
      <StatusChip status={bill.status} />
      {!isIssued(bill) && bill.drift != null && (
        <StatusChip
          status="out-of-date"
          tone="warning"
          title="The total has changed since this bill was made"
        >
          Out of date
        </StatusChip>
      )}
      {isIssued(bill) && bill.pendingAdjustment != null && (
        <StatusChip
          status="pending-adjustment"
          tone="info"
          title="A credit or debit note is pending"
        >
          Pending adj.
        </StatusChip>
      )}
    </span>
  );

  const columns: Column<Bill>[] = [
    {
      key: 'billNumber',
      header: 'Bill',
      nowrap: true,
      render: bill => <DocNumber value={bill.billNumber} to={`/bills/${bill._id}`} />,
    },
    {
      key: 'billDate',
      header: 'Date',
      nowrap: true,
      render: bill => {
        const date = billDateOf(bill);
        return date ? formatDate(date) : '—';
      },
    },
    { key: 'partyId', header: 'Party', render: partyCell },
    { key: 'billingPeriod', header: 'Period', hideOnMobile: true, nowrap: true, render: periodOf },
    {
      key: 'totalAmount',
      header: 'Amount',
      align: 'right',
      render: amountCell,
    },
    {
      key: 'amountPaid',
      header: 'Paid',
      mono: true,
      align: 'right',
      hideOnMobile: true,
      render: bill => formatMoney(bill.amountPaid),
    },
    { key: 'status', header: 'Status', nowrap: true, render: statusCell },
    { key: 'actions', header: 'Actions', align: 'right', nowrap: true, render: rowActions },
  ];

  if (!currentBusinessId) {
    return <ErrorMessage error={{ message: 'Please select a business' }} />;
  }

  return (
    <>
      <ListPage
        idPrefix="bills"
        title="Bills"
        create={
          canCreate
            ? {
                label: 'New bill',
                choices: [
                  { id: 'one', label: 'Generate bill', onSelect: handleGenerate },
                  { id: 'bulk', label: 'Bulk generate', onSelect: handleBulkGenerate },
                ],
              }
            : undefined
        }
        menus={[
          {
            label: 'Tools',
            items: canCreate
              ? [
                  {
                    id: 'bulk',
                    label: 'Bulk generate',
                    icon: 'copy',
                    onSelect: handleBulkGenerate,
                  },
                  ...refreshAll.items,
                ]
              : [],
          },
          { label: 'Reports', items: reportLinks },
        ]}
        figures={<BillsSummary businessId={currentBusinessId} />}
        tabs={[
          { id: 'all', label: 'All bills' },
          {
            id: 'not-billed',
            label: 'Not billed',
            count: navCounts?.notBilledLastMonth || undefined,
          },
        ]}
        activeTab={tab}
        onTabChange={id =>
          setSearchParams(id === 'not-billed' ? { tab: 'not-billed' } : {}, { replace: true })
        }
        primary={
          canCreate && (
            <Button
              variant="primary"
              icon="plus"
              hint={shortcutLabel('N')}
              onClick={handleGenerate}
            >
              Generate bill
            </Button>
          )
        }
      >
        <BulkBillProgress batches={batches} onDismiss={dismissBatch} />
        {tab === 'not-billed' ? (
          <NotBilledTab businessId={currentBusinessId || ''} onBatchStarted={startBatch} />
        ) : (
          <>
            <ListToolbar
              searchRef={searchRef}
              noun={NOUN}
              count={pageData?.total}
              search={{
                label: 'Search bills',
                hint: '/',
                placeholder: 'Bill no., party, code or site',
                value: searchTerm,
                onChange: setSearchTerm,
              }}
              filters={[
                {
                  id: 'status',
                  label: 'Status',
                  quick: true,
                  value: statusFilter,
                  onChange: setStatusFilter,
                  options: [
                    { value: '', label: 'All statuses' },
                    { value: 'draft', label: 'Draft' },
                    { value: 'overdue', label: 'Overdue' },
                    { value: 'sent', label: 'Sent' },
                    { value: 'partial', label: 'Partial' },
                    { value: 'paid', label: 'Paid' },
                    { value: OUT_OF_DATE_FILTER, label: 'Out of date' },
                    { value: 'cancelled', label: 'Cancelled' },
                  ],
                },
                sort.filter,
              ]}
            />

            {error ? (
              <ErrorMessage error={error} onRetry={refetch} />
            ) : (
              <Card padded={false} flush>
                <DataTable
                  aria-label="Bills"
                  noun={NOUN}
                  loading={isLoading && 'Loading bills…'}
                  refreshing={isFetching && !currentData}
                  columns={columns}
                  sort={sort.header}
                  rows={bills}
                  rowKey={bill => bill._id}
                  selection={selection.selectionProp}
                  pagination={{
                    page,
                    pageSize: LIST_PAGE_SIZE,
                    total: pageData?.total ?? 0,
                    onPageChange: setPage,
                    // Only while the rows match these args; stale rows get page-only context.
                    navSource: currentData ? { list: 'bills', args: listArgs } : undefined,
                  }}
                  rowLink={bill => `/bills/${bill._id}`}
                  empty={
                    !hasFilters ? (
                      <EmptyState
                        picture="bill"
                        title="No bills yet"
                        hint="Rent for the days items were at a site, worked out from your challans."
                        action={
                          canCreate && (
                            <Button variant="primary" icon="plus" onClick={handleGenerate}>
                              Generate bill
                            </Button>
                          )
                        }
                      />
                    ) : (
                      <EmptyState title="No bills match these filters" />
                    )
                  }
                  mobile={{
                    title: bill =>
                      parties ? getPartyName(bill.partyId) : <Skeleton shape="text" />,
                    value: bill => formatMoney(effectiveAmount(bill)),
                    subtitle: bill => siteOf(bill) ?? '',
                    badge: bill => <StatusChip status={bill.status} />,
                    date: billDateOf,
                    meta: bill => [
                      <DocNumber key="no" value={bill.billNumber} to={`/bills/${bill._id}`} />,
                      bill.status === 'partial' && (
                        <span key="paid">
                          Paid <span className="mono">{formatMoney(bill.amountPaid)}</span>
                        </span>
                      ),
                      !isIssued(bill) && bill.drift != null && 'Out of date',
                      isIssued(bill) && bill.pendingAdjustment != null && 'Pending adjustment',
                    ],
                    actions: primaryAction,
                  }}
                />
              </Card>
            )}

            <BulkActionBar
              count={selectedBills.length}
              noun={selectedBills.length === 1 ? 'bill' : 'bills'}
              onClear={selection.clear}
            >
              {bulk.actions}
            </BulkActionBar>
          </>
        )}
      </ListPage>

      <FormDialog
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Generate bill"
        formId="bill-create-form"
        submitLabel="Generate bill"
        isSaving={isGenerating}
        isDirty={createDirty}
      >
        <BillForm
          formId="bill-create-form"
          onDirtyChange={setCreateDirty}
          parties={parties || []}
          onSubmit={handleSubmit}
          isLoading={isGenerating}
        />
      </FormDialog>

      <Modal
        isOpen={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        title="Bulk generate bills"
        size="form"
      >
        <BulkBillForm
          agreements={agreements || []}
          onSubmit={handleBulkSubmit}
          onCancel={() => setIsBulkModalOpen(false)}
          isLoading={isBulkGenerating}
        />
      </Modal>

      {rowDialog}
      {confirm.dialog}
      {bulk.dialog}
      {refreshAll.dialog}
      <MessageDialog
        title="Something went wrong"
        message={failure}
        onClose={() => setFailure(null)}
      />
    </>
  );
}
