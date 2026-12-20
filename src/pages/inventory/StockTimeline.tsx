/**
 * @fileoverview An inventory item's stock timeline (item page tab)
 * @description Movements newest first from `GET /inventory/:id/timeline`: the movement, its party
 * and site, the challan or purchase behind it, pieces into (green, +) or out of (red, −) the yard, the yard
 * balance after it, and the note. A from/to date filter narrows the list in the browser.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { useGetInventoryTimelineQuery } from '../../api/inventoryApi';
import {
  Button,
  Card,
  DataTable,
  DocNumber,
  EmptyState,
  ErrorMessage,
  Field,
  FilterBar,
  Input,
  Spinner,
  StatusChip,
  TextLink,
  type Column,
} from '../../components/ui';
import type { Tone } from '../../components/ui/status';
import type { StockTimelineRow } from '../../types';
import { formatDate } from '../../utils/format';
import styles from './StockTimeline.module.css';

type Movement = StockTimelineRow['type'];

/** Chip tone for a movement. */
function movementTone(type: Movement): Tone {
  switch (type) {
    case 'purchase':
    case 'challan_return':
    case 'challan_delivery_reversed':
      return 'success';
    case 'sold':
    case 'challan_delivery':
    case 'challan_return_reversed':
      return 'info';
    case 'scraped':
    case 'damaged':
    case 'short':
      return 'danger';
    default:
      return 'warning';
  }
}

/** Movement label (sentence case). */
function movementLabel(type: Movement): string {
  switch (type) {
    case 'challan_delivery':
      return 'Delivery';
    case 'challan_return':
      return 'Return';
    case 'challan_delivery_reversed':
      return 'Delivery reversed';
    case 'challan_return_reversed':
      return 'Return reversed';
    case 'challan_loss_edit':
      return 'Challan loss edit';
    case 'challan_item_edit':
      return 'Challan item edit';
    default:
      return type.charAt(0).toUpperCase() + type.slice(1);
  }
}

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const deltaTone = (n: number) => (n > 0 ? 'positive' : n < 0 ? 'negative' : undefined);
/** The row's calendar day in the viewer's time zone (what formatDate shows), as YYYY-MM-DD. */
const dayOf = (date: string) => new Date(date).toLocaleDateString('en-CA');

const chip = (r: StockTimelineRow) => (
  <StatusChip status={r.type} tone={movementTone(r.type)}>
    {movementLabel(r.type)}
  </StatusChip>
);

function where(r: StockTimelineRow): ReactNode {
  if (!r.party) return null;
  return (
    <>
      <TextLink to={`/parties/${r.party._id}`}>{r.party.name}</TextLink>
      {r.siteCode && (
        <>
          {' · '}
          <span className="mono">{r.siteCode}</span>
        </>
      )}
    </>
  );
}

/** The challan or purchase behind a movement */
const documentLink = (r: StockTimelineRow) => {
  if (r.challan) {
    return <DocNumber value={r.challan.challanNumber} to={`/challans/${r.challan._id}`} />;
  }
  if (!r.purchase) return null;
  const { _id, invoiceNumber } = r.purchase;
  return invoiceNumber ? (
    <DocNumber value={invoiceNumber} to={`/purchases/${_id}`} />
  ) : (
    <TextLink to={`/purchases/${_id}`}>Purchase</TextLink>
  );
};

export function StockTimeline({
  businessId,
  itemId,
  unit,
}: {
  businessId: string;
  itemId: string;
  unit: string;
}) {
  const { data, isLoading, error, refetch } = useGetInventoryTimelineQuery({
    businessId,
    itemId,
  });
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const rows = useMemo(
    () =>
      (data ?? []).filter(r => {
        const day = dayOf(r.date);
        return (!from || day >= from) && (!to || day <= to);
      }),
    [data, from, to]
  );

  if (isLoading) return <Spinner message="Loading stock movements…" />;
  if (error) return <ErrorMessage error={error} onRetry={refetch} />;

  const filtered = Boolean(from || to);
  const columns: Column<StockTimelineRow>[] = [
    { key: 'date', header: 'Date', nowrap: true, render: r => formatDate(r.date) },
    { key: 'type', header: 'Movement', nowrap: true, render: chip },
    { key: 'party', header: 'Party / site', render: where },
    { key: 'document', header: 'Document', nowrap: true, render: documentLink },
    {
      key: 'yardDelta',
      header: 'In / out',
      mono: true,
      align: 'right',
      nowrap: true,
      tone: r => deltaTone(r.yardDelta),
      render: r => signed(r.yardDelta),
    },
    {
      key: 'inYard',
      header: 'In yard',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => r.inYard,
    },
    { key: 'note', header: 'Note', hideOnMobile: true, render: r => r.note ?? null },
  ];

  return (
    <div className={styles.timeline}>
      <FilterBar>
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
        {filtered && (
          <Button
            variant="ghost"
            size="sm"
            className={styles.clear}
            onClick={() => {
              setFrom('');
              setTo('');
            }}
          >
            Clear dates
          </Button>
        )}
      </FilterBar>
      <Card title="Quantity timeline" count={rows.length} padded={false}>
        <DataTable
          aria-label="Quantity timeline"
          columns={columns}
          rows={rows}
          rowKey={r => String(r.index)}
          empty={
            <EmptyState
              title={filtered ? 'No movements in these dates' : 'No stock movements yet'}
            />
          }
          mobile={{
            title: r => (
              <>
                <span className="mono">{signed(r.yardDelta)}</span> {unit}
              </>
            ),
            badge: chip,
            subtitle: r => where(r) ?? r.note,
            meta: r => [
              formatDate(r.date),
              r.challan && <DocNumber key="challan" value={r.challan.challanNumber} />,
              <span key="yard">
                In yard <span className="mono">{r.inYard}</span>
              </span>,
            ],
          }}
        />
      </Card>
    </div>
  );
}
