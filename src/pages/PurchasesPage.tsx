/**
 * Purchases list: suppliers' bills, newest first, paged and filtered on the server. The total
 * covers every match, not only the page. Selected rows export to CSV.
 */
import { useAccess } from '../access/AccessContext';
import { useRef, useState } from 'react';
import { useGetPurchasesPageQuery } from '../api/purchaseApi';
import { useGetPartiesQuery } from '../api/partyApi';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useHotkey } from '../hooks/useHotkey';
import { LIST_PAGE_SIZE, useListPage } from '../hooks/useListPage';
import { amountSorts, dateSorts, nameSorts, updatedSort, useListSort } from '../hooks/useListSort';
import { useNewParam } from '../hooks/useNewParam';
import { shortcutLabel } from '../hooks/usePlatform';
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
  type Column,
} from '../components/ui';
import { ListPage } from '../components/ListPage';
import { ExportCsvButton, useBulkSelection } from '../components/bulk';
import { csvFileName, downloadCsv } from '../utils/csv';
import { formatDate, formatMoney } from '../utils/format';
import { PurchaseDialog } from './purchases/PurchaseDialog';
import { purchasesCsv } from './purchases/purchasesCsv';
import type { Purchase } from '../types';

const itemsText = (p: Purchase): string =>
  `${p.items[0].itemName}${p.items.length > 1 ? ` + ${p.items.length - 1} more` : ''}`;
const billNo = (p: Purchase) => (p.invoiceNumber ? <DocNumber value={p.invoiceNumber} /> : '—');

const NOUN = { one: 'purchase', many: 'purchases' };

/** What each heading sorts by: the backend's field names */
const COLUMNS = {
  date: 'date',
  invoiceNumber: 'invoiceNumber',
  supplier: 'supplierName',
  total: 'totalCost',
};

const SORTS = [
  ...dateSorts<Purchase>('date', { ownOrder: true }),
  ...nameSorts<Purchase>('Supplier', 'supplierName'),
  ...amountSorts<Purchase>('Amount', 'totalCost'),
  updatedSort<Purchase>('updatedAt'),
];

export function PurchasesPage() {
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const canEdit = useAccess().can('update', 'payment');
  const [isAdding, setIsAdding] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [supplier, setSupplier] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const add = () => setIsAdding(true);
  useNewParam(add, { enabled: canEdit && !isAdding });
  useHotkey('alt+n', () => canEdit && add());
  useHotkey('/', () => searchRef.current?.focus());

  const search = useDebouncedValue(searchTerm.trim());
  const sort = useListSort(SORTS, COLUMNS);
  const filtersKey = [businessId, search, supplier, from, to, sort.value].join('|');
  const [lastTotal, setLastTotal] = useState<number | undefined>(undefined);
  const [page, setPage] = useListPage(filtersKey, lastTotal);
  const listArgs = {
    businessId,
    pageSize: LIST_PAGE_SIZE,
    search: search || undefined,
    supplierPartyId: supplier || undefined,
    from: from || undefined,
    to: to || undefined,
    ...sort.args,
  };
  const { data, currentData, isLoading, isFetching, error, refetch } = useGetPurchasesPageQuery(
    { ...listArgs, page },
    { skip: !businessId }
  );
  if (data && data.total !== lastTotal) setLastTotal(data.total);
  const { data: parties } = useGetPartiesQuery(businessId, { skip: !businessId });
  const suppliers = (parties ?? []).filter(p => p.roles.includes('supplier'));
  const rows = data?.rows ?? [];
  const hasFilters = Boolean(search || supplier || from || to);

  const selection = useBulkSelection({
    rows,
    rowKey: p => p._id,
    resetKey: `${filtersKey}|${page}`,
    label: p => `Select purchase of ${formatMoney(p.totalCost)} on ${formatDate(p.date)}`,
  });
  const selected = selection.selectedRows;

  const columns: Column<Purchase>[] = [
    { key: 'date', header: 'Bill date', nowrap: true, render: p => formatDate(p.date) },
    { key: 'invoiceNumber', header: 'Bill no.', nowrap: true, render: billNo },
    { key: 'supplier', header: 'Supplier', render: p => p.supplierName },
    { key: 'items', header: 'Items', render: itemsText },
    {
      key: 'total',
      header: 'Total',
      mono: true,
      align: 'right',
      nowrap: true,
      render: p => formatMoney(p.totalCost),
    },
  ];

  if (!currentBusinessId) return <ErrorMessage error={{ message: 'Please select a business' }} />;

  const addButton = (hint?: string) => (
    <Button variant="primary" icon="plus" hint={hint} onClick={add}>
      Add purchase
    </Button>
  );

  return (
    <>
      <ListPage
        idPrefix="purchases"
        title="Purchases"
        create={canEdit ? { label: 'New purchase', onClick: add } : undefined}
        primary={canEdit ? addButton(shortcutLabel('N')) : undefined}
      >
        <ListToolbar
          searchRef={searchRef}
          noun={NOUN}
          count={data?.total}
          search={{
            label: 'Search purchases',
            hint: '/',
            placeholder: 'Bill no. or supplier',
            value: searchTerm,
            onChange: setSearchTerm,
          }}
          filters={[
            {
              id: 'supplier',
              label: 'Supplier',
              value: supplier,
              onChange: setSupplier,
              options: [
                { value: '', label: 'All suppliers' },
                ...suppliers.map(p => ({ value: p._id, label: p.name })),
              ],
            },
            {
              id: 'dates',
              kind: 'dates',
              label: 'Bill date',
              from,
              to,
              onChange: range => {
                setFrom(range.from);
                setTo(range.to);
              },
            },
            sort.filter,
          ]}
        />

        {error ? (
          <ErrorMessage error={error} onRetry={refetch} />
        ) : (
          <Card
            title="Total"
            actions={
              <span className="mono">{data ? formatMoney(data.totalCost) : <Skeleton />}</span>
            }
            padded={false}
            flush
          >
            <DataTable
              aria-label="Purchases"
              noun={NOUN}
              loading={isLoading && 'Loading purchases…'}
              refreshing={isFetching && !currentData}
              columns={columns}
              sort={sort.header}
              rows={rows}
              rowKey={p => p._id}
              rowLink={p => `/purchases/${p._id}`}
              selection={selection.selectionProp}
              pagination={{
                page,
                pageSize: LIST_PAGE_SIZE,
                total: data?.total ?? 0,
                onPageChange: setPage,
                // Only while the rows match these args; stale rows get page-only context.
                navSource: currentData ? { list: 'purchases', args: listArgs } : undefined,
              }}
              empty={
                hasFilters ? (
                  <EmptyState title="No purchases match these filters" />
                ) : (
                  <EmptyState
                    title="No purchases yet"
                    hint="Bills from your suppliers. The items on them are added to your stock."
                    action={canEdit ? addButton() : undefined}
                  />
                )
              }
              mobile={{
                date: p => p.date,
                title: p => p.supplierName,
                value: p => formatMoney(p.totalCost),
                subtitle: itemsText,
                meta: p => [p.invoiceNumber && <span key="no">Bill {billNo(p)}</span>],
              }}
            />
          </Card>
        )}

        <BulkActionBar
          count={selected.length}
          noun={selected.length === 1 ? 'purchase' : 'purchases'}
          onClear={selection.clear}
        >
          <ExportCsvButton
            count={selected.length}
            onExport={() => downloadCsv(csvFileName('purchases'), purchasesCsv(selected))}
          />
        </BulkActionBar>
      </ListPage>

      <PurchaseDialog isOpen={isAdding} onClose={() => setIsAdding(false)} />
    </>
  );
}
