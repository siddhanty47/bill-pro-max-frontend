/**
 * Quotations tab of the Agreements page: server-paged, filtered by status, party and search.
 */
import { useState } from 'react';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { LIST_PAGE_SIZE, useListPage } from '../../hooks/useListPage';
import { dateSorts, numberSorts, updatedSort, useListSort } from '../../hooks/useListSort';
import { useGetQuotationsQuery } from '../../api/quotationApi';
import { useGetPartiesQuery } from '../../api/partyApi';
import {
  Card,
  DataTable,
  DocNumber,
  EmptyState,
  ErrorMessage,
  ListToolbar,
  StatusChip,
  type Column,
} from '../../components/ui';
import { formatDate } from '../../utils/format';
import { quotationChip } from '../../utils/quotationLabels';
import type { Quotation, QuotationDisplayStatus } from '../../types';

type StatusFilter = 'all' | QuotationDisplayStatus;

const STATUS_OPTIONS = [
  { value: 'all' as const, label: 'All' },
  { value: 'quotation' as const, label: 'Quotation', dot: 'info' as const },
  { value: 'expired' as const, label: 'Expired' },
  { value: 'converted' as const, label: 'Active', dot: 'success' as const },
  { value: 'declined' as const, label: 'Declined', dot: 'danger' as const },
];

export function QuotationStatusChip({ status }: { status: QuotationDisplayStatus }) {
  const chip = quotationChip(status);
  return <StatusChip status={chip.status} tone={chip.tone} />;
}

const itemsLabel = (q: Quotation) => `${q.rates.length} ${q.rates.length === 1 ? 'item' : 'items'}`;

const NOUN = { one: 'quotation', many: 'quotations' };

/** What each heading sorts by: the backend's field names */
const COLUMNS = {
  quotationNumber: 'quotationNumber',
  partyName: 'partyName',
  siteCode: 'siteCode',
  quoteDate: 'quoteDate',
  validUntil: 'validUntil',
  items: 'items',
  status: 'status',
};

const SORTS = [
  ...dateSorts<Quotation>('quoteDate', { ownOrder: true }),
  ...numberSorts<Quotation>('Quotation no.', 'quotationNumber'),
  updatedSort<Quotation>('updatedAt'),
];

export function QuotationsList({ businessId }: { businessId: string }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [partyId, setPartyId] = useState('');

  const q = useDebouncedValue(searchTerm.trim());
  const status = statusFilter === 'all' ? undefined : statusFilter;
  const sort = useListSort(SORTS, COLUMNS);
  const filtersKey = `${q}|${status ?? ''}|${partyId}|${sort.value}`;
  const [lastTotal, setLastTotal] = useState<number | undefined>(undefined);
  const [page, setPage] = useListPage(filtersKey, lastTotal);

  const { data, currentData, isLoading, isFetching, error, refetch } = useGetQuotationsQuery({
    businessId,
    status,
    partyId: partyId || undefined,
    q: q || undefined,
    page,
    limit: LIST_PAGE_SIZE,
    ...sort.args,
  });
  if (data && data.total !== lastTotal) setLastTotal(data.total);
  const { data: parties } = useGetPartiesQuery(businessId);
  const hasFilters = Boolean(q || status || partyId);

  const columns: Column<Quotation>[] = [
    {
      key: 'quotationNumber',
      header: 'Quotation',
      nowrap: true,
      render: r => <DocNumber value={r.quotationNumber} to={`/quotations/${r._id}`} />,
    },
    { key: 'partyName', header: 'Party', render: r => r.partyName },
    { key: 'siteCode', header: 'Site', nowrap: true, hideOnMobile: true, render: r => r.siteCode },
    {
      key: 'quoteDate',
      header: 'Date',
      nowrap: true,
      hideOnMobile: true,
      render: r => formatDate(r.quoteDate),
    },
    {
      key: 'validUntil',
      header: 'Valid until',
      nowrap: true,
      hideOnMobile: true,
      render: r => formatDate(r.validUntil),
    },
    {
      key: 'items',
      header: 'Items',
      mono: true,
      align: 'right',
      hideOnMobile: true,
      render: r => r.rates.length,
    },
    {
      key: 'status',
      header: 'Status',
      nowrap: true,
      render: r => <QuotationStatusChip status={r.displayStatus} />,
    },
  ];

  return (
    <>
      <ListToolbar
        noun={NOUN}
        count={data?.total}
        search={{
          label: 'Search quotations',
          placeholder: 'Quotation number or party',
          value: searchTerm,
          onChange: setSearchTerm,
        }}
        filters={[
          {
            id: 'status',
            label: 'Quotation status',
            quick: true,
            segmented: true,
            value: statusFilter,
            onChange: v => setStatusFilter(v as StatusFilter),
            options: STATUS_OPTIONS,
          },
          {
            id: 'party',
            label: 'Party',
            value: partyId,
            onChange: setPartyId,
            options: [
              { value: '', label: 'All parties' },
              ...(parties ?? []).map(p => ({ value: p._id, label: p.name })),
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
            aria-label="Quotations"
            noun={NOUN}
            loading={isLoading && 'Loading quotations…'}
            refreshing={isFetching && !currentData}
            columns={columns}
            sort={sort.header}
            rows={data?.rows ?? []}
            rowKey={r => r._id}
            rowLink={r => `/quotations/${r._id}`}
            pagination={{
              page,
              pageSize: LIST_PAGE_SIZE,
              total: data?.total ?? 0,
              onPageChange: setPage,
            }}
            empty={
              hasFilters ? (
                <EmptyState title="No quotations match these filters" />
              ) : (
                <EmptyState
                  title="No quotations yet"
                  hint="Rates you offer before the work starts. An accepted one becomes an agreement."
                />
              )
            }
            mobile={{
              title: r => r.partyName,
              badge: r => <QuotationStatusChip status={r.displayStatus} />,
              subtitle: r => [r.siteCode, itemsLabel(r)].filter(Boolean).join(' · '),
              meta: r => [
                <DocNumber key="no" value={r.quotationNumber} to={`/quotations/${r._id}`} />,
                `Valid until ${formatDate(r.validUntil)}`,
              ],
            }}
          />
        </Card>
      )}
    </>
  );
}
