/**
 * Quotations tab of the Agreements page: server-paged, filtered by status, party and search.
 */
import { useState } from 'react';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { LIST_PAGE_SIZE, useListPage } from '../../hooks/useListPage';
import { useGetQuotationsQuery } from '../../api/quotationApi';
import { useGetPartiesQuery } from '../../api/partyApi';
import {
  Card,
  DataTable,
  DocNumber,
  EmptyState,
  ErrorMessage,
  FilterBar,
  SearchInput,
  SegmentedControl,
  Select,
  Spinner,
  StatusChip,
  type Column,
} from '../../components/ui';
import { formatDate } from '../../utils/format';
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
  switch (status) {
    case 'converted':
      return <StatusChip status="active">Active</StatusChip>;
    case 'quotation':
      return <StatusChip status="quotation" tone="info" />;
    default:
      return <StatusChip status={status} />;
  }
}

const itemsLabel = (q: Quotation) => `${q.rates.length} ${q.rates.length === 1 ? 'item' : 'items'}`;

export function QuotationsList({ businessId }: { businessId: string }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [partyId, setPartyId] = useState('');

  const q = useDebouncedValue(searchTerm.trim());
  const status = statusFilter === 'all' ? undefined : statusFilter;
  const filtersKey = `${q}|${status ?? ''}|${partyId}`;
  const [lastTotal, setLastTotal] = useState<number | undefined>(undefined);
  const [page, setPage] = useListPage(filtersKey, lastTotal);

  const { data, isLoading, error, refetch } = useGetQuotationsQuery({
    businessId,
    status,
    partyId: partyId || undefined,
    q: q || undefined,
    page,
    limit: LIST_PAGE_SIZE,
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
      <FilterBar>
        <SearchInput
          label="Search quotations"
          placeholder="Quotation number or party"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
        />
        <SegmentedControl
          label="Quotation status"
          options={STATUS_OPTIONS}
          value={statusFilter}
          onChange={setStatusFilter}
        />
        <Select aria-label="Party" value={partyId} onChange={e => setPartyId(e.target.value)}>
          <option value="">All parties</option>
          {(parties ?? []).map(p => (
            <option key={p._id} value={p._id}>
              {p.name}
            </option>
          ))}
        </Select>
      </FilterBar>

      <Card padded={false}>
        {isLoading ? (
          <Spinner message="Loading quotations…" />
        ) : error ? (
          <ErrorMessage error={error} onRetry={refetch} />
        ) : (
          <DataTable
            aria-label="Quotations"
            columns={columns}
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
                <EmptyState title="No quotations yet" />
              )
            }
            mobile={{
              title: r => <DocNumber value={r.quotationNumber} to={`/quotations/${r._id}`} />,
              badge: r => <QuotationStatusChip status={r.displayStatus} />,
              subtitle: r => r.partyName,
              meta: r => [r.siteCode, formatDate(r.validUntil), itemsLabel(r)],
            }}
          />
        )}
      </Card>
    </>
  );
}
