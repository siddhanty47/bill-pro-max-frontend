/**
 * @file Not billed tab
 * @description Bills page tab: for an ended month, every site with days no bill covers, priced
 * from current data. Generate a bill for one row, the ticked rows or every row shown, or skip a site for the
 * month (with a reason, undoable). Backend rules: bill-integrity.md → Not billed.
 */

import { useAccess } from '../../../access/AccessContext';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  useBulkGenerateBillsMutation,
  useGenerateBillMutation,
  useGetNotBilledQuery,
  useUndoSkipNotBilledMutation,
} from '../../../api/billApi';
import { getErrorMessage } from '../../../api/baseApi';
import { useConfirm } from '../../../components/bulk/useConfirm';
import { useBulkSelection } from '../../../components/bulk/useBulkSelection';
import {
  BulkActionBar,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorMessage,
  ListToolbar,
  RowActions,
  StatusChip,
  TextLink,
  useToast,
  type Column,
} from '../../../components/ui';
import type { NotBilledRow } from '../../../types';
import { formatMoney } from '../../../utils/format';
import { SkipDialog } from './SkipDialog';
import { CloseSiteDialog } from '../../siteClosure/CloseSiteDialog';
import { amountSorts, nameSorts, useListSort } from '../../../hooks/useListSort';
import {
  dayRangeLabel,
  lastIstMonth,
  monthEnd,
  monthLabel,
  monthOptions,
  whyLabel,
} from './notBilledFormat';
import styles from './NotBilledTab.module.css';

type Filter = 'all' | 'to-bill' | 'skipped';

const keyOf = (r: NotBilledRow) => `${r.partyId}|${r.agreementId}`;
const billable = (r: NotBilledRow) => !r.skipped && !r.blockedBy && r.why !== 'failed';
const WHY_TONE = { 'no-bill': 'warning', 'part-billed': 'info', failed: 'danger' } as const;

const NOUN = { one: 'site', many: 'sites' };

const COLUMNS = {
  party: (r: NotBilledRow) => r.partyName,
  siteCode: (r: NotBilledRow) => r.siteCode,
  days: (r: NotBilledRow) => r.uncovered.from,
  why: (r: NotBilledRow) => r.why,
  estimate: (r: NotBilledRow) => r.estimate,
};

const SORTS = [
  ...nameSorts('Party', COLUMNS.party),
  { value: 'waiting', label: 'Waiting longest', by: COLUMNS.days, order: 'asc' as const },
  ...amountSorts('Estimate', COLUMNS.estimate),
];

export function NotBilledTab({
  businessId,
  onBatchStarted,
}: {
  businessId: string;
  /** Generation is queued: hand the batch to the page's progress tracker */
  onBatchStarted: (batchId: string, count: number) => void;
}) {
  const [params, setParams] = useSearchParams();
  const options = monthOptions();
  const asked = params.get('month');
  const month = options.some(o => o.value === asked) ? asked! : lastIstMonth();
  const [filter, setFilter] = useState<Filter>('all');
  const sort = useListSort(SORTS, COLUMNS);
  const [skipping, setSkipping] = useState<NotBilledRow | null>(null);
  const [closing, setClosing] = useState<NotBilledRow | null>(null);
  // Closing a site is for owner and manager (backend site-closures routes)
  const { manages: canClose, can } = useAccess();
  const canBill = can('create', 'bill');
  const toast = useToast();
  const confirm = useConfirm();

  const { data, isFetching, error, refetch, fulfilledTimeStamp } = useGetNotBilledQuery(
    { businessId, month },
    { skip: !businessId, refetchOnMountOrArgChange: true }
  );
  const [generateBill, { isLoading: generatingOne }] = useGenerateBillMutation();
  const [bulkGenerate, { isLoading: generatingMany }] = useBulkGenerateBillsMutation();
  const [undoSkip] = useUndoSkipNotBilledMutation();

  // Rows sent to the queue stay off until the list reloads at the end of the batch
  const [queued, setQueued] = useState<{ list?: number; keys: string[] }>({ keys: [] });
  const isQueued = (r: NotBilledRow) =>
    queued.list === fulfilledTimeStamp && queued.keys.includes(keyOf(r));
  const queue = (sent: NotBilledRow[]) =>
    setQueued(q => ({
      list: fulfilledTimeStamp,
      keys: [...(q.list === fulfilledTimeStamp ? q.keys : []), ...sent.map(keyOf)],
    }));
  const canGenerate = (r: NotBilledRow) => billable(r) && !isQueued(r);

  const all = data?.month === month ? data.rows : [];
  const rows = sort.apply(
    all.filter(r =>
      filter === 'all' ? true : filter === 'skipped' ? Boolean(r.skipped) : !r.skipped
    )
  );
  const selection = useBulkSelection({
    rows,
    rowKey: keyOf,
    resetKey: `${businessId}|${month}|${filter}|${sort.value}`,
    label: r => `Select ${r.partyName} ${r.siteCode}`,
    isSelectable: canGenerate,
  });
  const ticked = selection.selectedRows;
  const ready = rows.filter(canGenerate);

  const setMonth = (next: string) => {
    const p = new URLSearchParams(params);
    p.set('month', next);
    setParams(p, { replace: true });
  };

  const generate = async (r: NotBilledRow) => {
    try {
      const res = await generateBill({
        businessId,
        data: {
          partyId: r.partyId,
          agreementId: r.agreementId,
          billingPeriod: { start: r.uncovered.from, end: r.uncovered.to },
          billDate: r.uncovered.to,
        },
      }).unwrap();
      queue([r]);
      onBatchStarted(res.batchId, res.jobCount);
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  const generateMany = async (sent: NotBilledRow[]) => {
    try {
      const res = await bulkGenerate({
        businessId,
        data: {
          billDate: monthEnd(month),
          billingPeriod: { start: `${month}-01`, end: monthEnd(month) },
          agreements: sent.map(r => ({
            partyId: r.partyId,
            agreementId: r.agreementId,
            billingPeriod: { start: r.uncovered.from, end: r.uncovered.to },
          })),
        },
      }).unwrap();
      queue(sent);
      onBatchStarted(res.batchId, res.jobCount);
      selection.clear();
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  const askGenerateAll = () =>
    confirm.ask({
      title: `Generate ${ready.length} bills for ${monthLabel(month)}?`,
      body: 'One draft bill for each site shown here that can be billed. Nothing is sent to a party.',
      confirmLabel: `Generate ${ready.length} bills`,
      onConfirm: () => generateMany(ready),
    });

  const undo = async (r: NotBilledRow) => {
    try {
      await undoSkip({ businessId, skipId: r.skipped!.skipId }).unwrap();
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  const actions = (r: NotBilledRow) =>
    r.skipped ? (
      <RowActions
        primary={
          <Button size="sm" onClick={() => undo(r)}>
            Undo
          </Button>
        }
        items={[]}
      />
    ) : (
      <RowActions
        primary={
          <Button size="sm" disabled={!canGenerate(r) || generatingOne} onClick={() => generate(r)}>
            Generate bill
          </Button>
        }
        items={[
          { label: 'Skip', onClick: () => setSkipping(r) },
          ...(canClose ? [{ label: 'Close site', onClick: () => setClosing(r) }] : []),
        ]}
      />
    );

  const days = (r: NotBilledRow) => (
    <span className={styles.days}>
      {dayRangeLabel(r.uncovered)}
      {r.gaps > 1 && (
        <span className={styles.muted}>
          +{r.gaps - 1} more {r.gaps === 2 ? 'gap' : 'gaps'}
        </span>
      )}
    </span>
  );

  const why = (r: NotBilledRow) => (
    <span className={styles.tags}>
      {r.skipped ? (
        <StatusChip status="skipped" tone="neutral">
          Skipped
        </StatusChip>
      ) : (
        <StatusChip status={r.why} tone={WHY_TONE[r.why]}>
          {whyLabel(r.why)}
        </StatusChip>
      )}
      {r.closed && (
        <StatusChip status="closed" tone="neutral">
          Closed
        </StatusChip>
      )}
    </span>
  );

  const amount = (r: NotBilledRow) =>
    r.estimate !== undefined ? (
      <span className="mono">{formatMoney(r.estimate)}</span>
    ) : (
      <span className={styles.error}>{r.error}</span>
    );

  const note = (r: NotBilledRow) => {
    if (r.skipped) return <span className={styles.muted}>{r.skipped.reason}</span>;
    if (!r.blockedBy) return null;
    return (
      <span className={styles.muted}>
        Delete cancelled bill{' '}
        <TextLink to={`/bills/${r.blockedBy.billId}`}>{r.blockedBy.billNumber}</TextLink> to bill
        again
      </span>
    );
  };

  const columns: Column<NotBilledRow>[] = [
    {
      key: 'party',
      header: 'Party',
      render: r => <TextLink to={`/parties/${r.partyId}`}>{r.partyName}</TextLink>,
    },
    { key: 'siteCode', header: 'Site', mono: true, nowrap: true },
    { key: 'days', header: 'Days not billed', nowrap: true, render: days },
    {
      key: 'why',
      header: 'Why',
      render: r => (
        <span className={styles.why}>
          {why(r)}
          {note(r)}
        </span>
      ),
    },
    { key: 'estimate', header: 'Estimate', align: 'right', render: amount },
    ...(canBill
      ? [
          {
            key: 'actions',
            header: '',
            align: 'right',
            nowrap: true,
            render: actions,
          } satisfies Column<NotBilledRow>,
        ]
      : []),
  ];

  const filterOptions: Array<{ value: Filter; label: string }> = [
    { value: 'all', label: 'All' },
    { value: 'to-bill', label: 'To bill' },
    {
      value: 'skipped',
      label: data?.totals.skipped ? `Skipped ${data.totals.skipped}` : 'Skipped',
    },
  ];

  return (
    <div>
      <ListToolbar
        noun={NOUN}
        filters={[
          {
            id: 'month',
            label: 'Month',
            required: true,
            value: month,
            onChange: setMonth,
            options,
          },
          {
            id: 'show',
            label: 'Show',
            quick: true,
            segmented: true,
            value: filter,
            onChange: v => setFilter(v as Filter),
            options: filterOptions,
          },
          sort.filter,
        ]}
      />
      {data && data.totals.count > 0 && (
        <div className={styles.summary}>
          <p className={styles.total}>
            {data.totals.count} to bill ·{' '}
            <span className="mono">{formatMoney(data.totals.estimate)}</span>
          </p>
          {canBill && ready.length > 1 && ticked.length === 0 && (
            <Button size="sm" disabled={isFetching || generatingMany} onClick={askGenerateAll}>
              Generate all {ready.length}
            </Button>
          )}
        </div>
      )}

      {error ? (
        <ErrorMessage error={error} onRetry={refetch} />
      ) : (
        <Card padded={false} flush>
          <DataTable
            aria-label="Not billed"
            noun={NOUN}
            loading={isFetching && !all.length && 'Checking bills…'}
            columns={columns}
            sort={sort.header}
            rows={rows}
            rowKey={keyOf}
            selection={canBill ? selection.selectionProp : undefined}
            empty={
              <EmptyState
                title={
                  all.length === 0
                    ? `Every site is billed for ${monthLabel(month)}.`
                    : 'No sites match this filter'
                }
              />
            }
            mobile={{
              title: r => r.partyName,
              value: amount,
              badge: r => why(r),
              subtitle: r => (
                <>
                  <span className="mono">{r.siteCode}</span> · {days(r)}
                </>
              ),
              meta: r => [note(r)],
              actions: canBill ? actions : undefined,
            }}
          />
        </Card>
      )}

      <BulkActionBar
        count={ticked.length}
        noun={ticked.length === 1 ? 'site' : 'sites'}
        onClear={selection.clear}
      >
        <Button variant="primary" loading={generatingMany} onClick={() => generateMany(ticked)}>
          Generate {ticked.length} {ticked.length === 1 ? 'bill' : 'bills'}
        </Button>
      </BulkActionBar>

      {confirm.dialog}
      <SkipDialog
        businessId={businessId}
        month={month}
        row={skipping}
        onClose={() => setSkipping(null)}
      />
      {closing && (
        <CloseSiteDialog
          isOpen
          onClose={() => setClosing(null)}
          agreementId={closing.agreementId}
          partyName={closing.partyName}
          siteCode={closing.siteCode}
        />
      )}
    </div>
  );
}
