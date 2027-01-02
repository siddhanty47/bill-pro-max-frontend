/**
 * Inventory management page. Selected rows (on the visible page) export to CSV or are deleted
 * one by one over the item delete endpoint; rented items and server refusals are skipped.
 */
import { useState, useRef, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAccess } from '../access/AccessContext';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useHotkey } from '../hooks/useHotkey';
import { useNewParam } from '../hooks/useNewParam';
import { LIST_PAGE_SIZE, useListPage } from '../hooks/useListPage';
import {
  amountSorts,
  dateSorts,
  nameSorts,
  numberSorts,
  updatedSort,
  useListSort,
} from '../hooks/useListSort';
import { shortcutLabel } from '../hooks/usePlatform';
import {
  useGetInventoryQuery,
  useCreateInventoryMutation,
  useDeleteInventoryMutation,
} from '../api/inventoryApi';
import {
  BulkActionBar,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorMessage,
  ListToolbar,
  FormDialog,
  Meter,
  RowActions,
  Skeleton,
  type Column,
  useToast,
} from '../components/ui';
import { ListPage } from '../components/ListPage';
import { useReportLinks } from '../reports/useReportLinks';
import { todayIso } from '../reports/params';
import styles from './InventoryPage.module.css';
import { InventoryForm } from '../components/forms/InventoryForm';
import { ImportPresetModal } from '../components/ImportPresetModal';
import { CreatePresetModal } from '../components/CreatePresetModal';
import { getErrorMessage } from '../api/baseApi';
import { formatMoney } from '../utils/format';
import { csvFileName, downloadCsv } from '../utils/csv';
import {
  ExportCsvButton,
  MessageDialog,
  useBulkDelete,
  useBulkSelection,
  useConfirm,
} from '../components/bulk';
import { inventoryCsv } from './inventory/inventoryCsv';
import { RENTED_REASON, UNKNOWN_STOCK_REASON } from './inventory/bulkReasons';
import type { Inventory, CreateInventoryInput } from '../types';
import { useStockLevels } from '../hooks/useStockLevels';
import { stockTone } from '../utils/stock';
import { matchesSearch } from '../utils/search';
import { useAssistantPageContext } from '../components/assistant/pageContext';

const NOUN = { one: 'item', many: 'items' };

const byCode = (i: Inventory) => i.code;
const byName = (i: Inventory) => i.name;
const byQuantity = (i: Inventory) => i.totalQuantity;

const SORTS = [
  ...dateSorts<Inventory>(i => i.createdAt, { ownOrder: true }),
  ...nameSorts('Name', byName),
  ...numberSorts('Code', byCode),
  ...amountSorts('Quantity', byQuantity),
  updatedSort<Inventory>(i => i.updatedAt),
];

export function InventoryPage() {
  const { currentBusinessId } = useCurrentBusiness();
  const navigate = useNavigate();
  const access = useAccess();
  const canCreate = access.can('create', 'inventory');
  const canDelete = access.can('delete', 'inventory');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [createDirty, setCreateDirty] = useState(false);
  const toast = useToast();
  const reportLinks = useReportLinks([
    { type: 'stock-summary', label: 'Stock summary report' },
    {
      type: 'material-on-rent',
      label: 'Material on rent report',
      params: { asOf: todayIso(), groupBy: 'item' },
    },
  ]);

  const [isImportPresetOpen, setIsImportPresetOpen] = useState(false);
  const [isCreatePresetOpen, setIsCreatePresetOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const [failure, setFailure] = useState<{ title: string; message: string } | null>(null);
  const confirmDialog = useConfirm();

  const {
    data: inventory,
    isLoading,
    error,
    refetch,
  } = useGetInventoryQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  const {
    rentedOf,
    availableOf,
    rentedPctOf,
    known: stockKnown,
    loading: stockLoading,
  } = useStockLevels(currentBusinessId);
  /** Never a count that is not known yet */
  const ifKnown = (count: ReactNode) => {
    if (stockKnown) return count;
    return stockLoading ? <Skeleton shape="text" className={styles.count} /> : '—';
  };
  const availableTone = (item: Inventory) =>
    stockKnown ? stockTone(availableOf(item)) : undefined;

  const [createInventory, { isLoading: isCreating }] = useCreateInventoryMutation();
  const [deleteInventory] = useDeleteInventoryMutation();

  const handleAdd = () => {
    setIsModalOpen(true);
  };

  useHotkey('alt+n', () => {
    if (canCreate && !isModalOpen) handleAdd();
  });
  useNewParam(handleAdd, { enabled: canCreate && !isModalOpen });
  useHotkey('/', () => searchRef.current?.focus());

  const handleSubmit = async (data: CreateInventoryInput) => {
    try {
      await createInventory({
        businessId: currentBusinessId!,
        data,
      }).unwrap();
      setIsModalOpen(false);
      toast.show('Item added');
    } catch (err) {
      setFailure({ title: "Couldn't add item", message: getErrorMessage(err) });
    }
  };

  const removeItem = (item: Inventory) =>
    deleteInventory({ businessId: currentBusinessId!, itemId: item._id }).unwrap();

  const handleDelete = (item: Inventory) =>
    confirmDialog.ask({
      title: `Delete ${item.name}?`,
      body: "This can't be undone.",
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: async () => {
        try {
          await removeItem(item);
        } catch (err) {
          setFailure({ title: "Couldn't delete item", message: getErrorMessage(err) });
        }
      },
    });

  const categories = [...new Set(inventory?.map(i => i.category) || [])];

  const sort = useListSort(SORTS, {
    code: byCode,
    name: byName,
    category: i => i.category,
    totalQuantity: byQuantity,
    availableQuantity: availableOf,
    rentedQuantity: rentedOf,
    onRent: rentedPctOf,
    defaultRatePerDay: i => i.defaultRatePerDay || null,
  });
  const matchingInventory = (inventory || []).filter(item => {
    const matchesText = matchesSearch(searchTerm, [
      item.name,
      item.code,
      item.category,
      item.description,
    ]);
    const matchesCategory = !categoryFilter || item.category === categoryFilter;
    return matchesText && matchesCategory;
  });
  const filteredInventory = sort.apply(matchingInventory);

  const qty = (n: number, item: Inventory) => `${n} ${item.unit}`;

  // The table pages the whole list (so Prev/Next covers every item) on a page held here,
  // so the selection only ever covers the items on screen. It clears on page, filter,
  // search or business change.
  const filtersKey = `${currentBusinessId}|${searchTerm}|${categoryFilter}|${sort.value}`;
  const [page, setPage] = useListPage(filtersKey, filteredInventory.length);
  const pageRows = filteredInventory.slice((page - 1) * LIST_PAGE_SIZE, page * LIST_PAGE_SIZE);
  const selection = useBulkSelection({
    rows: pageRows,
    rowKey: item => item._id,
    resetKey: `${filtersKey}|${page}`,
    label: item => `Select ${item.name}`,
  });
  const selectedItems = selection.selectedRows;
  useAssistantPageContext({
    list: { entity: 'inventory', filters: { category: categoryFilter }, search: searchTerm },
    selected: {
      entity: 'inventory',
      items: selectedItems.map(i => ({ id: i._id, label: i.name })),
    },
  });
  const bulkDelete = useBulkDelete({
    rows: selectedItems,
    rowKey: item => item._id,
    label: item => item.name,
    remove: removeItem,
    skipReason: item => {
      if (!stockKnown) return UNKNOWN_STOCK_REASON;
      return rentedOf(item) !== 0 ? RENTED_REASON : null;
    },
    noun: { one: 'item', many: 'items' },
    ask: confirmDialog.ask,
    onSucceeded: selection.remove,
  });
  const exportSelected = () =>
    downloadCsv(
      csvFileName('inventory'),
      inventoryCsv(selectedItems, {
        available: item => (stockKnown ? availableOf(item) : null),
        rented: item => (stockKnown ? rentedOf(item) : null),
      })
    );

  const deleteHint = (item: Inventory) => {
    if (stockLoading) return 'Checking stock…';
    if (!stockKnown) return "Couldn't check the stock";
    return rentedOf(item) !== 0 ? 'Items are currently rented' : undefined;
  };

  const rowActions = (item: Inventory) => (
    <RowActions
      items={[
        {
          label: 'Delete',
          onClick: () => handleDelete(item),
          tone: 'danger',
          disabled: Boolean(deleteHint(item)),
          hint: deleteHint(item),
        },
      ]}
    />
  );

  const columns: Column<Inventory>[] = [
    { key: 'code', header: 'Code', mono: true, nowrap: true, render: item => item.code },
    { key: 'name', header: 'Name', render: item => item.name },
    { key: 'category', header: 'Category', hideOnMobile: true, render: item => item.category },
    {
      key: 'totalQuantity',
      header: 'Total',
      mono: true,
      align: 'right',
      nowrap: true,
      render: item => qty(item.totalQuantity, item),
    },
    {
      key: 'availableQuantity',
      header: 'Available',
      mono: true,
      align: 'right',
      nowrap: true,
      tone: availableTone,
      render: item => ifKnown(qty(availableOf(item), item)),
    },
    {
      key: 'rentedQuantity',
      header: 'Rented',
      mono: true,
      align: 'right',
      nowrap: true,
      hideOnMobile: true,
      render: item => ifKnown(qty(rentedOf(item), item)),
    },
    {
      key: 'onRent',
      header: 'On rent',
      align: 'right',
      nowrap: true,
      hideOnMobile: true,
      render: item =>
        ifKnown(
          <div className={styles.onRent}>
            <div className={styles.onRentBar}>
              <Meter
                hideLegend
                segments={[
                  { value: rentedOf(item), tone: 'info', label: 'Rented out' },
                  { value: availableOf(item), tone: 'muted', label: 'Available' },
                ]}
              />
            </div>
            <span className="mono">{rentedPctOf(item)}%</span>
          </div>
        ),
    },
    ...(access.seesMoney
      ? [
          {
            key: 'defaultRatePerDay',
            header: 'Daily rate',
            mono: true,
            align: 'right',
            nowrap: true,
            hideOnMobile: true,
            render: item => (item.defaultRatePerDay ? formatMoney(item.defaultRatePerDay) : '—'),
          } satisfies Column<Inventory>,
        ]
      : []),
    ...(canDelete
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right',
            nowrap: true,
            render: rowActions,
          } satisfies Column<Inventory>,
        ]
      : []),
  ];

  if (!currentBusinessId) {
    return <ErrorMessage error={{ message: 'Please select a business' }} />;
  }

  return (
    <>
      <ListPage
        idPrefix="inventory"
        title="Inventory"
        create={canCreate ? { label: 'New item', onClick: handleAdd } : undefined}
        menus={[
          {
            label: 'Tools',
            items: canCreate
              ? [
                  {
                    id: 'import-file',
                    label: 'Import a file',
                    icon: 'download',
                    onSelect: () => navigate('/import/items'),
                  },
                  {
                    id: 'import',
                    label: 'Import preset',
                    icon: 'download',
                    onSelect: () => setIsImportPresetOpen(true),
                  },
                  {
                    id: 'create',
                    label: 'Create preset',
                    icon: 'copy',
                    onSelect: () => setIsCreatePresetOpen(true),
                  },
                ]
              : [],
          },
          { label: 'Reports', items: reportLinks },
        ]}
        primary={
          canCreate && (
            <Button variant="primary" icon="plus" hint={shortcutLabel('N')} onClick={handleAdd}>
              Add item
            </Button>
          )
        }
      >
        <ListToolbar
          searchRef={searchRef}
          noun={NOUN}
          count={inventory ? filteredInventory.length : undefined}
          search={{
            label: 'Search inventory',
            hint: '/',
            placeholder: 'Name, code or category',
            value: searchTerm,
            onChange: setSearchTerm,
          }}
          filters={[
            {
              id: 'category',
              label: 'Category',
              quick: true,
              value: categoryFilter,
              onChange: setCategoryFilter,
              options: [
                { value: '', label: 'All categories' },
                ...categories.map(c => ({ value: c, label: c })),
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
              aria-label="Inventory"
              noun={NOUN}
              loading={isLoading && 'Loading inventory…'}
              columns={columns}
              sort={sort.header}
              rows={filteredInventory}
              rowKey={item => item._id}
              rowLink={item => `/inventory/${item._id}`}
              selection={selection.selectionProp}
              page={page}
              onPageChange={setPage}
              empty={
                (inventory || []).length === 0 ? (
                  <EmptyState
                    picture="items"
                    title="No inventory items yet"
                    hint={`Everything you give on rent, with how many are in the yard and at sites.${canCreate ? ' A file (Excel, PDF or photo) brings more detail than typing.' : ''}`}
                    action={
                      canCreate && (
                        <>
                          <Button variant="primary" icon="plus" onClick={handleAdd}>
                            Add item
                          </Button>
                          <Button to="/import/items">Import a file</Button>
                        </>
                      )
                    }
                  />
                ) : (
                  <EmptyState title="No items match these filters" />
                )
              }
              mobile={{
                title: item => item.name,
                value: item => ifKnown(availableOf(item).toLocaleString('en-IN')),
                valueTone: availableTone,
                subtitle: item => item.category,
                badge: item => <span className={styles.unit}>{item.unit} available</span>,
                meta: item => [
                  <span key="code" className="mono">
                    {item.code}
                  </span>,
                  stockKnown ? (
                    <span key="rented">
                      <span className="mono">{rentedPctOf(item)}%</span> of{' '}
                      <span className="mono">{item.totalQuantity.toLocaleString('en-IN')}</span> on
                      rent
                    </span>
                  ) : (
                    <span key="total">
                      <span className="mono">{item.totalQuantity.toLocaleString('en-IN')}</span>{' '}
                      total
                    </span>
                  ),
                  item.defaultRatePerDay ? (
                    <span key="rate">
                      <span className="mono">{formatMoney(item.defaultRatePerDay)}</span> a day
                    </span>
                  ) : null,
                ],
              }}
            />
          </Card>
        )}

        <BulkActionBar
          count={selectedItems.length}
          noun={selectedItems.length === 1 ? 'item' : 'items'}
          onClear={selection.clear}
        >
          <ExportCsvButton
            count={selectedItems.length}
            onExport={exportSelected}
            loading={stockLoading}
          />
          {canDelete && bulkDelete.button}
        </BulkActionBar>
      </ListPage>

      <FormDialog
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add inventory item"
        formId="inventory-create-form"
        submitLabel="Add item"
        isSaving={isCreating}
        isDirty={createDirty}
      >
        <InventoryForm
          formId="inventory-create-form"
          onDirtyChange={setCreateDirty}
          onSubmit={handleSubmit}
          isLoading={isCreating}
        />
      </FormDialog>

      <ImportPresetModal
        isOpen={isImportPresetOpen}
        onClose={() => setIsImportPresetOpen(false)}
        businessId={currentBusinessId!}
        existingInventory={inventory || []}
      />

      <CreatePresetModal
        isOpen={isCreatePresetOpen}
        onClose={() => setIsCreatePresetOpen(false)}
        businessId={currentBusinessId!}
        inventory={inventory || []}
      />

      {confirmDialog.dialog}
      {bulkDelete.dialog}
      <MessageDialog
        title={failure?.title ?? ''}
        message={failure?.message ?? null}
        onClose={() => setFailure(null)}
      />
    </>
  );
}
