/**
 * Purchases list: suppliers' bills, newest first, paged and filtered on the server. The total
 * covers every match, not only the page. Selected rows export to CSV.
 */
import { useRef, useState } from 'react';
import { useGetPurchasesPageQuery } from '../api/purchaseApi';
import { useGetPartiesQuery } from '../api/partyApi';
import { useCanEditPurchases } from '../hooks/useCanEditPurchases';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useHotkey } from '../hooks/useHotkey';
import { LIST_PAGE_SIZE, useListPage } from '../hooks/useListPage';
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
  Field,
  FilterBar,
  Input,
  PageHeader,
  SearchInput,
  Select,
  Spinner,
  type Column,
} from '../components/ui';
import { ExportCsvButton, useBulkSelection } from '../components/bulk';
import { csvFileName, downloadCsv } from '../utils/csv';
import { formatDate, formatMoney } from '../utils/format';
import { PurchaseDialog } from './purchases/PurchaseDialog';
import { purchasesCsv } from './purchases/purchasesCsv';
import type { Purchase } from '../types';

const itemsText = (p: Purchase): string =>
  `${p.items[0].itemName}${p.items.length > 1 ? ` + ${p.items.length - 1} more` : ''}`;
const billNo = (p: Purchase) => (p.invoiceNumber ? <DocNumber value={p.invoiceNumber} /> : '—');

export function PurchasesPage() {
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const canEdit = useCanEditPurchases();
  const [isAdding, setIsAdding] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [supplier, setSupplier] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const add = () => setIsAdding(true);
  useNewParam(add, { enabled: !isAdding });
  useHotkey('alt+n', () => canEdit && add());
  useHotkey('/', () => searchRef.current?.focus());

  const search = useDebouncedValue(searchTerm.trim());
  const filtersKey = [businessId, search, supplier, from, to].join('|');
  const [lastTotal, setLastTotal] = useState<number | undefined>(undefined);
  const [page, setPage] = useListPage(filtersKey, lastTotal);
  const listArgs = {
    businessId,
    pageSize: LIST_PAGE_SIZE,
    search: search || undefined,
    supplierPartyId: supplier || undefined,
    from: from || undefined,
    to: to || undefined,
  };
  const { data, currentData, isLoading, error, refetch } = useGetPurchasesPageQuery(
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
  if (isLoading) return <Spinner message="Loading purchases…" />;
  if (error) return <ErrorMessage error={error} onRetry={refetch} />;

  const addButton = (hint?: string) => (
    <Button variant="primary" icon="plus" hint={hint} onClick={add}>
      Add purchase
    </Button>
  );

  return (
    <div>
      <PageHeader
        title="Purchases"
        fab={canEdit ? { label: 'Add purchase', onClick: add } : undefined}
        primary={canEdit ? addButton(shortcutLabel('N')) : undefined}
      />

      <FilterBar>
        <SearchInput
          ref={searchRef}
          label="Search purchases"
          hint="/"
          placeholder="Bill no. or supplier"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
        />
        <Select aria-label="Supplier" value={supplier} onChange={e => setSupplier(e.target.value)}>
          <option value="">All suppliers</option>
          {suppliers.map(p => (
            <option key={p._id} value={p._id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Field label="From">
          <Input
            type="date"
            value={from}
            max={to || undefined}
            onChange={e => setFrom(e.target.value)}
          />
        </Field>
        <Field label="To">
          <Input
            type="date"
            value={to}
            min={from || undefined}
            onChange={e => setTo(e.target.value)}
          />
        </Field>
      </FilterBar>

      {selection.mobileSelectAll}

      <Card
        title="Total"
        actions={<span className="mono">{formatMoney(data?.totalCost ?? 0)}</span>}
        padded={false}
      >
        <DataTable
          aria-label="Purchases"
          columns={columns}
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
              <EmptyState title="No purchases yet" action={canEdit ? addButton() : undefined} />
            )
          }
          mobile={{
            title: p => <span className="mono">{formatMoney(p.totalCost)}</span>,
            subtitle: p => p.supplierName,
            meta: p => [formatDate(p.date), <span key="no">{billNo(p)}</span>, itemsText(p)],
          }}
        />
      </Card>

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

      <PurchaseDialog isOpen={isAdding} onClose={() => setIsAdding(false)} />
    </div>
  );
}
