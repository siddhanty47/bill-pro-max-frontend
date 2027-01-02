/**
 * Challans management page
 */
import { useAccess } from '../access/AccessContext';
import { useReportLinks } from '../reports/useReportLinks';
import { fyStartIso, todayIso } from '../reports/params';
import { useState, useRef } from 'react';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useChangeGate } from '../hooks/useChangeGate';
import { useNewParam } from '../hooks/useNewParam';
import { useHotkey } from '../hooks/useHotkey';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { LIST_PAGE_SIZE, useListPage } from '../hooks/useListPage';
import { dateSorts, numberSorts, updatedSort, useListSort } from '../hooks/useListSort';
import { shortcutLabel } from '../hooks/usePlatform';
import { useAuth } from '../hooks/useAuth';
import {
  useGetChallansPageQuery,
  useCreateChallanMutation,
  useConfirmChallanMutation,
} from '../api/challanApi';
import { useConfirmTransferMutation, useCreateTransferMutation } from '../api/transferApi';
import { useGetPartiesQuery } from '../api/partyApi';
import { useGetInventoryQuery } from '../api/inventoryApi';
import {
  BulkActionBar,
  Button,
  Card,
  DataTable,
  DocNumber,
  Dot,
  EmptyState,
  ErrorMessage,
  ListToolbar,
  Skeleton,
  FormDialog,
  StatusChip,
  type Column,
  type ModalVariant,
  useToast,
} from '../components/ui';
import { ListPage } from '../components/ListPage';
import { ChallanForm } from '../components/forms/ChallanForm';
import { TransferForm } from '../components/forms/TransferForm';
import { getErrorMessage } from '../api/baseApi';
import { formatDate } from '../utils/format';
import type { Challan, CreateChallanInput, CreateTransferInput } from '../types';
import { MessageDialog, useBulkSelection, useConfirm } from '../components/bulk';
import { TRANSFER_NOTE, useChallanBulkActions } from './challans/useChallanBulkActions';
import { ChallansSummary } from './challans/ChallansSummary';
import styles from './ChallansPage.module.css';
import { useAssistantPageContext } from '../components/assistant/pageContext';

type TypeFilter = 'all' | Challan['type'];

const TYPE_OPTIONS = [
  { value: 'all' as const, label: 'All' },
  { value: 'delivery' as const, label: 'Delivery', dot: 'info' as const },
  { value: 'return' as const, label: 'Return', dot: 'warning' as const },
];

/** What each heading sorts by: the backend's field names */
const COLUMNS = {
  challanNumber: 'challanNumber',
  type: 'type',
  partyId: 'partyName',
  siteCode: 'siteCode',
  date: 'date',
  items: 'items',
  status: 'status',
};

const SORTS = [
  ...dateSorts<Challan>('date', { ownOrder: true }),
  ...numberSorts<Challan>('Challan no.', 'challanNumber'),
  updatedSort<Challan>('updatedAt'),
];

const TYPE_LABEL: Record<Challan['type'], string> = { delivery: 'Delivery', return: 'Return' };

const itemsLabel = (c: Challan) => `${c.items.length} ${c.items.length === 1 ? 'item' : 'items'}`;

function TypeDot({ type }: { type: Challan['type'] }) {
  return <Dot tone={type === 'delivery' ? 'info' : 'warning'} />;
}

/** Marks half of a site-to-site transfer. */
const transferTag = (c: Challan) =>
  c.transfer ? (
    <StatusChip status="transfer" tone="neutral">
      Transfer
    </StatusChip>
  ) : null;

const NOUN = { one: 'challan', many: 'challans' };

export function ChallansPage() {
  const { currentBusinessId } = useCurrentBusiness();
  const reportLinks = useReportLinks([
    {
      type: 'challan-register',
      label: 'Challan register',
      params: { from: fyStartIso(), to: todayIso() },
    },
    {
      type: 'cartage-summary',
      label: 'Cartage summary',
      params: { ...{ from: fyStartIso(), to: todayIso() }, groupBy: 'transporter' },
    },
  ]);
  const { user } = useAuth();
  const access = useAccess();
  const canCreate = access.can('create', 'challan');
  const canChange = access.can('update', 'challan');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [createDirty, setCreateDirty] = useState(false);
  const toast = useToast();
  const [modalVariant, setModalVariant] = useState<ModalVariant>('delivery');
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [statusFilter, setStatusFilter] = useState('');
  const sort = useListSort(SORTS, COLUMNS);
  const searchRef = useRef<HTMLInputElement>(null);

  // Filters, search and sort run on the server; the table shows one page at a time.
  const search = useDebouncedValue(searchTerm.trim());
  const type = typeFilter === 'all' ? undefined : typeFilter;
  const filtersKey = `${search}|${type ?? ''}|${statusFilter}|${sort.value}`;
  const [lastTotal, setLastTotal] = useState<number | undefined>(undefined);
  const [page, setPage] = useListPage(filtersKey, lastTotal);

  // The paged query's args minus `page`; also the source detail pages re-fetch from to step.
  const listArgs = {
    businessId: currentBusinessId || '',
    pageSize: LIST_PAGE_SIZE,
    search: search || undefined,
    status: statusFilter || undefined,
    type,
    ...sort.args,
  };
  const {
    data: pageData,
    currentData,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useGetChallansPageQuery({ ...listArgs, page }, { skip: !currentBusinessId });
  if (pageData && pageData.total !== lastTotal) setLastTotal(pageData.total);
  const hasFilters = Boolean(search || type || statusFilter);

  const { data: parties } = useGetPartiesQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  const { data: inventory } = useGetInventoryQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  const [createChallan, { isLoading: isCreating }] = useCreateChallanMutation();
  const [confirmChallan] = useConfirmChallanMutation();
  const [createTransfer, { isLoading: isTransferring }] = useCreateTransferMutation();
  const [confirmTransfer] = useConfirmTransferMutation();
  const { run: runGated, dialog: changeDialog } = useChangeGate();
  const [failure, setFailure] = useState<{ title: string; message: string } | null>(null);
  const confirmDialog = useConfirm();
  const confirmedBy = user?.name || user?.email || 'Unknown';

  const challans = pageData?.rows ?? [];

  // Selection is per page of the server list: it clears on page, filter, search or business change.
  const selection = useBulkSelection({
    rows: challans,
    rowKey: c => c._id,
    resetKey: `${currentBusinessId}|${filtersKey}|${page}`,
    label: c => `Select ${c.challanNumber}`,
  });
  const selectedChallans = selection.selectedRows;
  useAssistantPageContext({
    list: {
      entity: 'challans',
      filters: { type: typeFilter === 'all' ? '' : typeFilter, status: statusFilter },
      search: searchTerm,
    },
    selected: {
      entity: 'challans',
      items: selectedChallans.map(c => ({ id: c._id, label: c.challanNumber })),
    },
  });
  const bulk = useChallanBulkActions({
    businessId: currentBusinessId || '',
    challans: selectedChallans,
    confirmedBy,
    ask: confirmDialog.ask,
    runGated,
    onSucceeded: selection.remove,
  });

  const handleCreateDelivery = () => {
    setModalVariant('delivery');
    setIsModalOpen(true);
  };

  const handleCreateReturn = () => {
    setModalVariant('return');
    setIsModalOpen(true);
  };

  const handleCreateTransfer = () => setIsTransferOpen(true);
  const formOpen = isModalOpen || isTransferOpen;

  useNewParam(
    value => {
      if (value === 'transfer') handleCreateTransfer();
      else if (value === 'return') handleCreateReturn();
      else handleCreateDelivery();
    },
    { enabled: canCreate && !formOpen }
  );
  useHotkey('alt+d', () => {
    if (canCreate && !formOpen) handleCreateDelivery();
  });
  useHotkey('alt+r', () => {
    if (canCreate && !formOpen) handleCreateReturn();
  });
  useHotkey('/', () => searchRef.current?.focus());

  const handleSubmit = async (data: CreateChallanInput) => {
    try {
      const saved = await runGated(gate =>
        createChallan({
          businessId: currentBusinessId!,
          data,
          ...gate,
        }).unwrap()
      );
      if (saved) {
        setIsModalOpen(false);
        toast.show('Challan created');
      }
    } catch (err) {
      setFailure({ title: "Couldn't create challan", message: getErrorMessage(err) });
    }
  };

  const handleTransferSubmit = async (data: CreateTransferInput) => {
    try {
      const saved = await runGated(gate =>
        createTransfer({ businessId: currentBusinessId!, data, ...gate }).unwrap()
      );
      if (saved) {
        setIsTransferOpen(false);
        toast.show('Transfer created');
      }
    } catch (err) {
      setFailure({ title: "Couldn't create transfer", message: getErrorMessage(err) });
    }
  };

  const confirmOne = async (challan: Challan) => {
    try {
      await runGated(gate =>
        challan.transfer
          ? confirmTransfer({
              businessId: currentBusinessId!,
              transferId: challan.transfer.id,
              confirmedBy,
              ...gate,
            }).unwrap()
          : confirmChallan({
              businessId: currentBusinessId!,
              challanId: challan._id,
              confirmedBy,
              ...gate,
            }).unwrap()
      );
    } catch (err) {
      setFailure({ title: "Couldn't confirm challan", message: getErrorMessage(err) });
    }
  };

  // The confirm dialog closes straight away; the change dialog may follow on its own.
  const handleConfirm = (challan: Challan) =>
    confirmDialog.ask({
      title: challan.transfer ? 'Confirm transfer?' : `Confirm challan ${challan.challanNumber}?`,
      body: challan.transfer ? TRANSFER_NOTE : undefined,
      confirmLabel: 'Confirm',
      onConfirm: () => {
        void confirmOne(challan);
      },
    });

  // Get party name by ID
  const getPartyName = (partyId: string) => {
    return parties?.find(p => p._id === partyId)?.name || 'Unknown';
  };

  /** A bone, not "Unknown", until the parties are here */
  const partyCell = (c: Challan) => (parties ? getPartyName(c.partyId) : <Skeleton shape="text" />);

  // Get site code from party's agreement
  const getSiteCode = (challan: Challan) => {
    const party = parties?.find(p => p._id === challan.partyId);
    const agreement = party?.agreements?.find(a => a.agreementId === challan.agreementId);
    return agreement?.siteCode ?? (parties ? '—' : undefined);
  };

  const hasDraftChallans = canChange && challans.some(c => c.status === 'draft');

  const confirmButton = (challan: Challan) =>
    canChange && challan.status === 'draft' ? (
      <Button size="sm" onClick={() => handleConfirm(challan)}>
        Confirm
      </Button>
    ) : null;

  const columns: Column<Challan>[] = [
    {
      key: 'challanNumber',
      header: 'Challan',
      render: c => (
        <span className={styles.number}>
          <DocNumber value={c.challanNumber} to={`/challans/${c._id}`} />
          {transferTag(c)}
        </span>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      hideOnMobile: true,
      render: c => (
        <span className={styles.type}>
          <TypeDot type={c.type} />
          {TYPE_LABEL[c.type]}
        </span>
      ),
    },
    { key: 'partyId', header: 'Party', render: partyCell },
    {
      key: 'siteCode',
      header: 'Site',
      nowrap: true,
      hideOnMobile: true,
      render: c => getSiteCode(c),
    },
    {
      key: 'date',
      header: 'Date',
      hideOnMobile: true,
      nowrap: true,
      render: c => formatDate(c.date),
    },
    {
      key: 'items',
      header: 'Items',
      mono: true,
      align: 'right',
      nowrap: true,
      hideOnMobile: true,
      render: c => c.items.length,
    },
    {
      key: 'status',
      header: 'Status',
      nowrap: true,
      render: c => <StatusChip status={c.status} />,
    },
    ...(hasDraftChallans
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right',
            nowrap: true,
            render: confirmButton,
          } as Column<Challan>,
        ]
      : []),
  ];

  if (!currentBusinessId) {
    return <ErrorMessage error={{ message: 'Please select a business' }} />;
  }

  return (
    <>
      <ListPage
        idPrefix="challans"
        title="Challans"
        create={
          canCreate
            ? {
                label: 'New challan',
                choices: [
                  { id: 'delivery', label: 'Delivery', onSelect: handleCreateDelivery },
                  { id: 'return', label: 'Return', onSelect: handleCreateReturn },
                  { id: 'transfer', label: 'Transfer', onSelect: handleCreateTransfer },
                ],
              }
            : undefined
        }
        menus={[{ label: 'Reports', items: reportLinks }]}
        figures={<ChallansSummary businessId={currentBusinessId} />}
        primary={
          canCreate && (
            <>
              <Button dot="info" hint={shortcutLabel('D')} onClick={handleCreateDelivery}>
                New delivery
              </Button>
              <Button dot="warning" hint={shortcutLabel('R')} onClick={handleCreateReturn}>
                New return
              </Button>
              <Button onClick={handleCreateTransfer}>New transfer</Button>
            </>
          )
        }
      >
        <ListToolbar
          searchRef={searchRef}
          noun={NOUN}
          count={pageData?.total}
          search={{
            label: 'Search challans',
            hint: '/',
            placeholder: 'Challan no., party, site or vehicle',
            value: searchTerm,
            onChange: setSearchTerm,
          }}
          filters={[
            {
              id: 'type',
              label: 'Type',
              segmented: true,
              value: typeFilter,
              onChange: v => setTypeFilter(v as TypeFilter),
              options: TYPE_OPTIONS,
            },
            {
              id: 'status',
              label: 'Status',
              quick: true,
              value: statusFilter,
              onChange: setStatusFilter,
              options: [
                { value: '', label: 'All statuses' },
                { value: 'draft', label: 'Draft' },
                { value: 'confirmed', label: 'Confirmed' },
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
              aria-label="Challans"
              noun={NOUN}
              loading={isLoading && 'Loading challans…'}
              refreshing={isFetching && !currentData}
              columns={columns}
              sort={sort.header}
              rows={challans}
              rowKey={c => c._id}
              selection={selection.selectionProp}
              pagination={{
                page,
                pageSize: LIST_PAGE_SIZE,
                total: pageData?.total ?? 0,
                onPageChange: setPage,
                // Only while the rows match these args; stale rows get page-only context.
                navSource: currentData ? { list: 'challans', args: listArgs } : undefined,
              }}
              rowLink={c => `/challans/${c._id}`}
              empty={
                !hasFilters ? (
                  <EmptyState
                    picture="challan"
                    title="No challans yet"
                    hint="A challan is made each time items go to a site or come back. Rent is counted from these."
                    action={
                      canCreate && (
                        <Button variant="primary" icon="plus" onClick={handleCreateDelivery}>
                          New delivery
                        </Button>
                      )
                    }
                  />
                ) : (
                  <EmptyState title="No challans match these filters" />
                )
              }
              mobile={{
                date: c => c.date,
                leading: c => <TypeDot type={c.type} />,
                title: partyCell,
                badge: c => (c.status === 'confirmed' ? null : <StatusChip status={c.status} />),
                subtitle: c =>
                  [TYPE_LABEL[c.type], c.transfer && 'Transfer', getSiteCode(c), itemsLabel(c)]
                    .filter(Boolean)
                    .join(' · '),
                meta: c => [
                  <DocNumber key="no" value={c.challanNumber} to={`/challans/${c._id}`} />,
                  c.vehicleNumber && (
                    <span key="vehicle" className="mono">
                      {c.vehicleNumber}
                    </span>
                  ),
                ],
                actions: confirmButton,
              }}
            />
          </Card>
        )}

        <BulkActionBar
          count={selectedChallans.length}
          noun={selectedChallans.length === 1 ? 'challan' : 'challans'}
          onClear={selection.clear}
        >
          {bulk.actions}
        </BulkActionBar>
      </ListPage>

      <FormDialog
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={`Create ${modalVariant === 'return' ? 'return' : 'delivery'} challan`}
        variant={modalVariant}
        formId="challan-create-form"
        submitLabel="Create challan"
        isSaving={isCreating}
        isDirty={createDirty}
      >
        <ChallanForm
          formId="challan-create-form"
          onDirtyChange={setCreateDirty}
          businessId={currentBusinessId!}
          type={modalVariant}
          parties={parties || []}
          inventoryItems={inventory || []}
          challans={challans || []}
          onSubmit={handleSubmit}
          isLoading={isCreating}
        />
      </FormDialog>
      <FormDialog
        isOpen={isTransferOpen}
        onClose={() => setIsTransferOpen(false)}
        title="Create transfer"
        formId="transfer-create-form"
        submitLabel="Create transfer"
        isSaving={isTransferring}
        isDirty={createDirty}
      >
        <TransferForm
          formId="transfer-create-form"
          businessId={currentBusinessId}
          parties={parties || []}
          inventoryItems={inventory || []}
          onSubmit={handleTransferSubmit}
          onDirtyChange={setCreateDirty}
          isLoading={isTransferring}
        />
      </FormDialog>
      {changeDialog}
      {confirmDialog.dialog}
      {bulk.dialog}
      <MessageDialog
        title={failure?.title ?? ''}
        message={failure?.message ?? null}
        onClose={() => setFailure(null)}
      />
    </>
  );
}
