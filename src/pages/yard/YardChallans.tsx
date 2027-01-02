/** A short list of challans for the yard: number, party, site, date. A tap opens the challan. */
import type { ReactNode } from 'react';
import { useGetPartiesQuery } from '../../api/partyApi';
import {
  Card,
  DataTable,
  DocNumber,
  EmptyState,
  StatusChip,
  type Column,
} from '../../components/ui';
import type { Challan } from '../../types';
import { formatDate } from '../../utils/format';
import { agreementSite } from '../../utils/sites';

const TYPE: Record<Challan['type'], string> = { delivery: 'Delivery', return: 'Return' };
const kind = (c: Challan) => (c.transfer ? 'Transfer' : TYPE[c.type]);

export function YardChallans({
  businessId,
  title,
  rows,
  count,
  loading,
  empty,
  actions,
  hideParty = false,
}: {
  businessId: string;
  title: string;
  rows: Challan[];
  count?: number;
  loading: boolean;
  empty: string;
  actions?: ReactNode;
  /** On a party's own page */
  hideParty?: boolean;
}) {
  const { data: parties } = useGetPartiesQuery(businessId, { skip: !businessId });
  const partyOf = (c: Challan) => parties?.find(p => p._id === c.partyId);
  const site = (c: Challan) => agreementSite(partyOf(c), c.agreementId)?.code ?? '—';
  const party = (c: Challan) => partyOf(c)?.name ?? '—';
  const number = (c: Challan) => <DocNumber value={c.challanNumber} to={`/challans/${c._id}`} />;

  const columns: Column<Challan>[] = [
    { key: 'challanNumber', header: 'Challan', nowrap: true, render: number },
    { key: 'type', header: 'Type', nowrap: true, render: kind },
    ...(hideParty
      ? []
      : [{ key: 'party', header: 'Party', render: party } satisfies Column<Challan>]),
    { key: 'site', header: 'Site', mono: true, nowrap: true, render: site },
    { key: 'date', header: 'Date', nowrap: true, render: c => formatDate(c.date) },
    {
      key: 'status',
      header: 'Status',
      nowrap: true,
      render: c => <StatusChip status={c.status} />,
    },
  ];

  return (
    <Card title={title} count={count} actions={actions} padded={false}>
      <DataTable
        aria-label={title}
        loading={loading && 'Loading challans…'}
        columns={columns}
        rows={rows}
        rowKey={c => c._id}
        rowLink={c => `/challans/${c._id}`}
        empty={<EmptyState title={empty} />}
        mobile={{
          date: c => c.date,
          title: c => (hideParty ? kind(c) : party(c)),
          subtitle: c => (hideParty ? site(c) : `${kind(c)} · ${site(c)}`),
          badge: c => <StatusChip status={c.status} />,
          meta: c => [<DocNumber key="no" value={c.challanNumber} to={`/challans/${c._id}`} />],
        }}
      />
    </Card>
  );
}
