/** Party page "Purchases": what was bought from this supplier, newest bill first. */
import { useState } from 'react';
import { useGetPurchasesPageQuery } from '../../api/purchaseApi';
import { Card, DataTable, EmptyState, ErrorMessage, type Column } from '../../components/ui';
import { LIST_PAGE_SIZE } from '../../hooks/useListPage';
import { formatDate, formatMoney } from '../../utils/format';
import type { Purchase } from '../../types';

const columns: Column<Purchase>[] = [
  { key: 'date', header: 'Bill date', nowrap: true, render: p => formatDate(p.date) },
  { key: 'no', header: 'Bill no.', mono: true, render: p => p.invoiceNumber ?? '—' },
  { key: 'items', header: 'Items', render: p => p.items.map(i => i.itemName).join(', ') },
  {
    key: 'total',
    header: 'Total',
    mono: true,
    align: 'right',
    nowrap: true,
    render: p => formatMoney(p.totalCost),
  },
];

export function PartyPurchasesSection({
  businessId,
  partyId,
}: {
  businessId: string;
  partyId: string;
}) {
  const [page, setPage] = useState(1);
  const { data, error, isLoading, refetch } = useGetPurchasesPageQuery(
    { businessId, supplierPartyId: partyId, page, pageSize: LIST_PAGE_SIZE },
    { skip: !businessId }
  );
  if (error) return <ErrorMessage error={error} onRetry={refetch} />;
  return (
    <Card title="Purchases" count={data?.total ?? 0} padded={false}>
      <DataTable
        aria-label="Purchases"
        loading={isLoading && 'Loading purchases…'}
        columns={columns}
        rows={data?.rows ?? []}
        rowKey={p => p._id}
        rowLink={p => `/purchases/${p._id}`}
        pagination={{
          page,
          pageSize: LIST_PAGE_SIZE,
          total: data?.total ?? 0,
          onPageChange: setPage,
        }}
        empty={<EmptyState title="No purchases yet" />}
        mobile={{
          title: p => <span className="mono">{formatMoney(p.totalCost)}</span>,
          meta: p => [
            formatDate(p.date),
            p.invoiceNumber && (
              <span key="no" className="mono">
                {p.invoiceNumber}
              </span>
            ),
            p.items.map(i => i.itemName).join(', '),
          ],
        }}
      />
    </Card>
  );
}
