/**
 * @fileoverview Bill detail view page
 * @description Detail page for a single bill: billing period, summary and notes,
 * line/damage/transportation tables, payments, credit/debit notes (issued bills) and change
 * history. Header actions (send email, mark paid, download PDF, status changes, new credit or
 * debit note) and the out-of-date, draft note and negative stock notices. Totals and balance
 * due count issued notes (effective amount). Built on the kit's detail recipe.
 */
import { useAccess } from '../access/AccessContext';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRecordParam } from '../components/recordCard';
import styles from './BillDetailPage.module.css';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useListedRecord } from '../hooks/useListedRecord';
import {
  useGetBillQuery,
  useUpdateBillStatusMutation,
  useSendBillEmailMutation,
  useLazyDownloadBillPdfQuery,
} from '../api/billApi';
import { useGetPartiesQuery } from '../api/partyApi';
import { useCreatePaymentMutation, useGetPaymentsByBillQuery } from '../api/paymentApi';
import { PaymentForm } from '../components/forms/PaymentForm';
import { useCreateBillNoteMutation, useGetAllBillNotesQuery } from '../api/billNoteApi';
import { DetailPageShell, DetailSection, DetailField } from '../components/DetailPageShell';
import {
  Card,
  DataTable,
  DocNumber,
  EmptyState,
  FormDialog,
  Modal,
  NotAdded,
  Notice,
  StatusChip,
  Table,
  TBody,
  Td,
  TextLink,
  Tr,
  type Column,
  type ActionItem,
  type SummaryItem,
  useToast,
} from '../components/ui';
import type { ValueTone } from '../components/ui/status';
import { getErrorMessage } from '../api/baseApi';
import ChangeHistoryTable from '../components/ChangeHistoryTable';
import { BillIntegrityNotices } from '../components/BillIntegrity';
import { BillNoteForm, type BillNoteFormValues } from '../components/forms/BillNoteForm';
import { BillNotesTable } from '../components/billing/BillNotesTable';
import { useBillIssueGate } from '../hooks/useBillIssueGate';
import { formatDate, formatMoney } from '../utils/format';
import { canChangeStatus, isIssued } from '../utils/billStatus';
import { balanceDue, effectiveAmount, signedMoney } from '../utils/billMoney';
import { getApiError } from '../utils/apiError';
import { creditClosedMessage } from '../utils/financialYear';
import { agreementSite } from '../utils/sites';
import type {
  Bill,
  BillItem,
  BillNoteType,
  CreatePaymentInput,
  DamageBillItem,
  Payment,
  TransportationBreakupItem,
} from '../types';
import { useAssistantPageContext } from '../components/assistant/pageContext';

/** Bill statuses a bill can be moved to from the header menu (filtered by canChangeStatus) */
const BILL_STATUSES: { value: Bill['status']; label: string }[] = [
  { value: 'sent', label: 'Sent' },
  { value: 'paid', label: 'Paid' },
  { value: 'partial', label: 'Partial' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'cancelled', label: 'Cancelled' },
];

const METHOD_LABEL: Record<Payment['method'], string> = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  upi: 'UPI',
  cheque: 'Cheque',
  other: 'Other',
};

/** Rows carry their list position so repeated items keep distinct keys. */
type ItemRow = BillItem & { idx: number };
type DamageRow = DamageBillItem & { idx: number };
type TransportRow = TransportationBreakupItem & { idx: number };

const notAdded = <NotAdded />;

/**
 * BillDetailPage displays the full details of a single bill/invoice.
 * Route: /bills/:billId
 */
export function BillDetailPage() {
  const billId = useRecordParam('billId');
  const { currentBusinessId, currentBusiness } = useCurrentBusiness();

  const {
    data: loaded,
    isLoading,
    error,
    refetch,
  } = useGetBillQuery(
    { businessId: currentBusinessId!, billId: billId! },
    { skip: !currentBusinessId || !billId }
  );
  const bill = useListedRecord(loaded, billId, ['getBillsPage', 'getBillsByParty', 'getBills']);

  const { data: parties } = useGetPartiesQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  const { data: payments, isLoading: paymentsLoading } = useGetPaymentsByBillQuery(
    { businessId: currentBusinessId!, billId: billId! },
    { skip: !currentBusinessId || !billId }
  );

  const [updateBillStatus] = useUpdateBillStatusMutation();
  const [downloadPdf, { isLoading: isDownloading }] = useLazyDownloadBillPdfQuery();
  const [sendBillEmail, { isLoading: isSending }] = useSendBillEmailMutation();
  const gate = useBillIssueGate(currentBusinessId);
  const [activeTab, setActiveTab] = useState('overview');
  const toast = useToast();
  const [recording, setRecording] = useState(false);
  const [recordDirty, setRecordDirty] = useState(false);
  const [recordError, setRecordError] = useState<string>();
  const [createPayment, { isLoading: isRecording }] = useCreatePaymentMutation();
  useAssistantPageContext(
    bill ? { tab: activeTab, record: { type: 'bill', id: bill._id, label: bill.billNumber } } : null
  );
  const navigate = useNavigate();

  // Notes exist only on issued bills (the server refuses a note on a draft or cancelled bill)
  const issued = bill ? isIssued(bill) : false;
  const { data: notes, isLoading: notesLoading } = useGetAllBillNotesQuery(
    { businessId: currentBusinessId!, billId: billId! },
    { skip: !currentBusinessId || !billId || !issued }
  );
  const noteList = notes ?? [];
  const draftAutoNote = noteList.find(n => n.source === 'auto' && n.status === 'draft') ?? null;
  const [createNote, { isLoading: isCreatingNote }] = useCreateBillNoteMutation();
  const [newNoteType, setNewNoteType] = useState<BillNoteType | null>(null);
  const [newNoteError, setNewNoteError] = useState<string | null>(null);

  // GST: no credit note for the bill's FY (of its period end) after the business's deadline
  const creditClosedLine =
    issued && bill
      ? creditClosedMessage(
          bill.billingPeriod.end,
          currentBusiness?.settings?.creditNoteDeadline,
          new Date()
        )
      : null;
  const creditClosed = creditClosedLine !== null;

  const party = parties?.find(p => p._id === bill?.partyId);
  const partyName = party?.name || bill?.partyId || '';
  /** The billed site: address when the party has one, else the site code */
  const site = agreementSite(party, bill?.agreementId);
  const siteText = site?.address ?? site?.code;
  const outstanding = bill ? balanceDue(bill) : 0;
  const notesTotal = bill?.notesTotal ?? 0;
  const rentalSubtotal = bill
    ? bill.subtotal - (bill.transportationCharges || 0) - (bill.damageCharges || 0)
    : 0;

  const paymentList = [...(payments ?? [])].sort(
    (x, y) => new Date(y.date).getTime() - new Date(x.date).getTime()
  );

  const tabs = bill
    ? [
        { id: 'overview', label: 'Overview' },
        { id: 'payments', label: 'Payments', count: payments?.length },
        ...(issued ? [{ id: 'notes', label: 'Notes', count: notes?.length }] : []),
        { id: 'history', label: 'History' },
      ]
    : undefined;

  const openNewNote = (type: BillNoteType) => {
    setNewNoteError(null);
    setNewNoteType(type);
  };

  const handleCreateNote = async (values: BillNoteFormValues) => {
    if (!bill || !currentBusinessId || !newNoteType) return;
    setNewNoteError(null);
    try {
      const note = await createNote({
        businessId: currentBusinessId,
        data: { billId: bill._id, type: newNoteType, ...values },
      }).unwrap();
      setNewNoteType(null);
      navigate(`/bill-notes/${note._id}`);
    } catch (err) {
      setNewNoteError(getApiError(err).message ?? getErrorMessage(err));
    }
  };

  /** Move the bill to another status (same mutation the inline status edit used) */
  const handleStatusChange = useCallback(
    async (status: Bill['status']) => {
      if (!bill) return;
      const run = (acknowledgeNegative?: boolean) =>
        updateBillStatus({
          businessId: currentBusinessId!,
          billId: billId!,
          status,
          acknowledgeNegative,
        }).unwrap();
      // Moving a draft to anything but cancelled issues it
      await gate.attempt(bill, run, bill.status === 'draft' && status !== 'cancelled');
    },
    [bill, currentBusinessId, billId, updateBillStatus, gate]
  );

  const handleSendEmail = useCallback(async () => {
    if (!bill || !currentBusinessId) return;
    await gate.attempt(bill, acknowledgeNegative =>
      sendBillEmail({
        businessId: currentBusinessId,
        billId: bill._id,
        acknowledgeNegative,
      }).unwrap()
    );
  }, [bill, currentBusinessId, sendBillEmail, gate]);

  const handleDownloadPdf = useCallback(async () => {
    if (!bill || !currentBusinessId) return;
    try {
      await downloadPdf({
        businessId: currentBusinessId,
        billId: bill._id,
        fileName: `invoice-${bill.billNumber}.pdf`,
      }).unwrap();
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  }, [bill, currentBusinessId, downloadPdf, toast]);

  // ─── Line items ───────────────────────────────────────────────────

  const itemColumns: Column<ItemRow>[] = [
    { key: 'itemName', header: 'Item' },
    { key: 'quantity', header: 'Qty', mono: true, align: 'right', nowrap: true },
    {
      key: 'rate',
      header: 'Rate/day',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => formatMoney(r.ratePerDay),
    },
    {
      key: 'days',
      header: 'Days',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => r.totalDays,
    },
    {
      key: 'amount',
      header: 'Amount',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => formatMoney(r.amount),
    },
  ];
  const itemRows: ItemRow[] = (bill?.items ?? []).map((item, idx) => ({ ...item, idx }));

  const damageColumns: Column<DamageRow>[] = [
    {
      key: 'challan',
      header: 'Challan',
      nowrap: true,
      render: d => (d.challanNumber ? <span className="mono">{d.challanNumber}</span> : notAdded),
    },
    { key: 'itemName', header: 'Item' },
    { key: 'quantity', header: 'Qty', mono: true, align: 'right', nowrap: true },
    {
      key: 'rate',
      header: 'Rate',
      mono: true,
      align: 'right',
      nowrap: true,
      render: d => formatMoney(d.damageRate),
    },
    {
      key: 'amount',
      header: 'Amount',
      mono: true,
      align: 'right',
      nowrap: true,
      render: d => formatMoney(d.amount),
    },
    { key: 'note', header: 'Note', hideOnMobile: true, render: d => d.note || notAdded },
  ];
  const damageRows: DamageRow[] = (bill?.damageItems ?? []).map((d, idx) => ({ ...d, idx }));

  const money = (
    key: string,
    header: string,
    pick: (t: TransportRow) => number
  ): Column<TransportRow> => ({
    key,
    header,
    mono: true,
    align: 'right',
    nowrap: true,
    render: t => formatMoney(pick(t)),
  });
  const transportColumns: Column<TransportRow>[] = [
    { key: 'challanNumber', header: 'Challan', mono: true, nowrap: true },
    {
      key: 'type',
      header: 'Type',
      nowrap: true,
      render: t => (t.challanType === 'delivery' ? 'Delivery' : 'Return'),
    },
    money('cartage', 'Cartage', t => t.cartageCharge),
    money('loading', 'Loading', t => t.loadingCharge),
    money('unloading', 'Unloading', t => t.unloadingCharge),
    money('total', 'Total', t => t.totalCharge),
  ];
  const transportRows: TransportRow[] = (bill?.transportationBreakup ?? []).map((t, idx) => ({
    ...t,
    idx,
  }));
  // A challan's other charge gets its own column (with the note) only when some line has one
  if (transportRows.some(t => t.otherCharge)) {
    transportColumns.splice(transportColumns.length - 1, 0, {
      key: 'other',
      header: 'Other',
      align: 'right',
      render: t =>
        t.otherCharge ? (
          <span className={styles.otherCharge}>
            <span className="mono">{formatMoney(t.otherCharge)}</span>
            {t.otherChargeNote && <span className={styles.otherNote}>{t.otherChargeNote}</span>}
          </span>
        ) : (
          <span className="mono">{formatMoney(0)}</span>
        ),
    });
  }

  // ─── Payments ─────────────────────────────────────────────────────

  const handleRecordPayment = async (data: CreatePaymentInput) => {
    if (!currentBusinessId) return;
    setRecordError(undefined);
    try {
      await createPayment({ businessId: currentBusinessId, data }).unwrap();
      setRecording(false);
      toast.show('Payment recorded');
    } catch (err) {
      setRecordError(getErrorMessage(err));
    }
  };

  const paymentDate = (p: Payment) => (
    <TextLink to={`/transactions/${p._id}`}>{formatDate(p.date)}</TextLink>
  );
  /** What a payment put on this bill (an older bill payment: all of it) */
  const shareOf = (p: Payment): number =>
    p.allocations?.length
      ? p.allocations.filter(a => a.billId === billId).reduce((sum, a) => sum + a.amount, 0)
      : p.amount;
  const paymentColumns: Column<Payment>[] = [
    { key: 'date', header: 'Date', nowrap: true, render: paymentDate },
    {
      key: 'share',
      header: 'For this bill',
      mono: true,
      align: 'right',
      nowrap: true,
      render: p => formatMoney(shareOf(p)),
    },
    {
      key: 'amount',
      header: 'Payment',
      mono: true,
      align: 'right',
      nowrap: true,
      hideOnMobile: true,
      render: p => formatMoney(p.amount),
    },
    { key: 'method', header: 'Method', nowrap: true, render: p => METHOD_LABEL[p.method] },
    {
      key: 'status',
      header: 'Status',
      nowrap: true,
      render: p => <StatusChip status={p.status} />,
    },
    {
      key: 'reference',
      header: 'Reference',
      hideOnMobile: true,
      render: p => (p.reference ? <span className="mono">{p.reference}</span> : notAdded),
    },
  ];

  // ─── Shell ────────────────────────────────────────────────────────

  const recordInfo = bill ? (
    <DetailSection title="Record info">
      <DetailField label="Bill number" value={bill.billNumber} mono />
      <DetailField
        label="Party"
        value={<TextLink to={`/parties/${bill.partyId}`}>{partyName}</TextLink>}
      />
      <DetailField label="Site" value={siteText} />
      <DetailField
        label="Agreement"
        value={<DocNumber wrap value={bill.agreementId} to={`/agreements/${bill.agreementId}`} />}
      />
      <DetailField label="Due date" value={formatDate(bill.dueDate ?? '')} />
      <DetailField label="Currency" value={bill.currency} />
      <DetailField label="SAC" value={bill.sacCode} mono />
      <DetailField label="Created" value={formatDate(bill.createdAt ?? '')} />
      <DetailField label="Updated" value={formatDate(bill.updatedAt ?? '')} />
    </DetailSection>
  ) : null;

  const summaryRow = (
    label: string,
    amount: string,
    strong = false,
    pct?: number,
    tone?: ValueTone
  ) => {
    const value = <span className="mono">{amount}</span>;
    return (
      <Tr key={label}>
        <Td>{strong ? <strong>{label}</strong> : label}</Td>
        <Td align="right" nowrap tone={tone}>
          {strong ? <strong>{value}</strong> : value}
          {pct !== undefined && <span> ({pct}%)</span>}
        </Td>
      </Tr>
    );
  };

  const canChange = useAccess().can('update', 'bill');
  const status = bill?.status;
  const canEmail = canChange && status !== undefined && status !== 'cancelled' && status !== 'paid';
  const statusOptions =
    bill && canChange ? BILL_STATUSES.filter(o => canChangeStatus(bill.status, o.value)) : [];
  const primary: 'send' | 'pay' | 'download' = !canChange
    ? 'download'
    : status === 'draft'
      ? 'send'
      : status === 'sent' || status === 'partial' || status === 'overdue'
        ? 'pay'
        : 'download';
  const menuEmail = canEmail && primary !== 'send';
  const primaryAction =
    primary === 'send'
      ? { label: 'Send email', onClick: handleSendEmail, loading: isSending }
      : primary === 'pay'
        ? {
            label: 'Record payment',
            onClick: () => {
              setRecordError(undefined);
              setRecordDirty(false);
              setRecording(true);
            },
          }
        : { label: 'Download invoice', onClick: handleDownloadPdf, loading: isDownloading };
  const moreActions: ActionItem[] = [
    ...(primary !== 'download'
      ? [
          {
            id: 'download',
            label: 'Download invoice',
            icon: 'download' as const,
            short: 'Download',
            onSelect: handleDownloadPdf,
          },
        ]
      : []),
    ...(menuEmail
      ? [
          {
            id: 'email',
            label: 'Send email',
            icon: 'send' as const,
            short: 'Email',
            onSelect: handleSendEmail,
          },
        ]
      : []),
    ...(issued && canChange
      ? [
          {
            id: 'credit',
            label: 'New credit note',
            icon: 'notes' as const,
            short: 'Credit note',
            onSelect: () => openNewNote('credit'),
            disabled: creditClosed,
            disabledReason: creditClosedLine ?? undefined,
          },
          {
            id: 'debit',
            label: 'New debit note',
            icon: 'notes' as const,
            short: 'Debit note',
            onSelect: () => openNewNote('debit'),
          },
        ]
      : []),
    ...statusOptions.map(o => ({
      id: `status-${o.value}`,
      label: `Mark as ${o.label.toLowerCase()}`,
      icon: o.value === 'cancelled' ? ('ban' as const) : ('check' as const),
      short: o.value === 'cancelled' ? 'Cancel' : `Mark ${o.label.toLowerCase()}`,
      onSelect: () => handleStatusChange(o.value),
      tone: o.value === 'cancelled' ? ('danger' as const) : undefined,
    })),
  ];

  const summary: SummaryItem[] | undefined = bill
    ? [
        {
          label: 'Party',
          value: partyName,
          to: `/parties/${bill.partyId}`,
          hint: siteText,
        },
        { label: 'Total', value: formatMoney(effectiveAmount(bill)), mono: true, lead: true },
        {
          label: 'Balance due',
          value: formatMoney(outstanding),
          mono: true,
          tone: outstanding > 0 ? 'negative' : 'positive',
        },
        { label: 'Due date', value: formatDate(bill.dueDate ?? '') },
        {
          label: 'Period',
          value: `${formatDate(bill.billingPeriod.start)} – ${formatDate(bill.billingPeriod.end)}`,
        },
      ]
    : undefined;

  return (
    <DetailPageShell
      recordNoun="bill"
      title={bill?.billNumber || 'Bill'}
      status={status}
      backTo="/bills"
      backLabel="Bills"
      isLoading={isLoading && !bill}
      loadingLabel="Loading bill…"
      error={error}
      onRetry={refetch}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      idPrefix="bill"
      summary={summary}
      locked={issued ? 'Issued bills change only through credit/debit notes' : undefined}
      actions={
        bill && currentBusinessId ? { primary: primaryAction, more: moreActions } : undefined
      }
    >
      {bill && (
        <>
          <BillIntegrityNotices
            bill={bill}
            onRefresh={canChange ? () => gate.refresh(bill) : undefined}
            refreshing={gate.refreshing}
            refreshError={gate.refreshError}
            draftNote={draftAutoNote}
          />
          {creditClosed && <Notice tone="info">{creditClosedLine}</Notice>}

          {activeTab === 'overview' && (
            <>
              <DetailSection title="Billing period">
                <DetailField label="Period start" value={formatDate(bill.billingPeriod.start)} />
                <DetailField label="Period end" value={formatDate(bill.billingPeriod.end)} />
                <DetailField
                  label="Bill date"
                  value={formatDate(bill.billDate || bill.billingPeriod?.end || bill.createdAt)}
                />
              </DetailSection>

              <Card title="Summary" padded={false}>
                <Table aria-label="Summary" detail>
                  <TBody>
                    {summaryRow('Rental subtotal', formatMoney(rentalSubtotal))}
                    {summaryRow('Transportation', formatMoney(bill.transportationCharges || 0))}
                    {summaryRow('Damage charges', formatMoney(bill.damageCharges || 0))}
                    {summaryRow('Subtotal', formatMoney(bill.subtotal))}
                    {bill.taxMode === 'intra' ? (
                      <>
                        {summaryRow(
                          'SGST',
                          formatMoney(bill.sgstAmount || 0),
                          false,
                          bill.sgstRate || 0
                        )}
                        {summaryRow(
                          'CGST',
                          formatMoney(bill.cgstAmount || 0),
                          false,
                          bill.cgstRate || 0
                        )}
                      </>
                    ) : bill.taxMode === 'inter' ? (
                      summaryRow(
                        'IGST',
                        formatMoney(bill.igstAmount || 0),
                        false,
                        bill.igstRate || 0
                      )
                    ) : (
                      summaryRow('Tax', formatMoney(bill.taxAmount), false, bill.taxRate || 0)
                    )}
                    {(bill.taxMode === 'intra' || bill.taxMode === 'inter') &&
                      summaryRow('Total tax', formatMoney(bill.taxAmount))}
                    {summaryRow(
                      'Discount',
                      formatMoney(bill.discountAmount),
                      false,
                      bill.discountRate
                    )}
                    {summaryRow('Total', formatMoney(bill.totalAmount), true)}
                    {notesTotal !== 0 && (
                      <>
                        {summaryRow('Credit/debit notes', signedMoney(notesTotal))}
                        {summaryRow('Effective', formatMoney(effectiveAmount(bill)), true)}
                      </>
                    )}
                    {summaryRow('Paid', formatMoney(bill.amountPaid))}
                    {summaryRow(
                      'Balance due',
                      formatMoney(outstanding),
                      true,
                      undefined,
                      outstanding > 0 ? 'negative' : 'positive'
                    )}
                  </TBody>
                </Table>
              </Card>

              <Card title="Line items" count={bill.items.length} padded={false}>
                <DataTable
                  aria-label="Line items"
                  columns={itemColumns}
                  rows={itemRows}
                  rowKey={r => `${r.itemId}-${r.idx}`}
                  empty={<EmptyState title="No line items" />}
                  mobile={{
                    title: r => r.itemName,
                    badge: r => <span className="mono">{formatMoney(r.amount)}</span>,
                    meta: r => [
                      <span key="qty" className="mono">
                        {r.quantity} × {formatMoney(r.ratePerDay)} × {r.totalDays}d
                      </span>,
                    ],
                  }}
                />
              </Card>

              {damageRows.length > 0 && (
                <Card title="Damage items" count={damageRows.length} padded={false}>
                  <DataTable
                    aria-label="Damage items"
                    columns={damageColumns}
                    rows={damageRows}
                    rowKey={r => `${r.itemId}-${r.idx}`}
                    mobile={{
                      title: r => r.itemName,
                      badge: r => <span className="mono">{formatMoney(r.amount)}</span>,
                      subtitle: r => r.challanNumber,
                      meta: r => [
                        <span key="qty" className="mono">
                          {r.quantity} × {formatMoney(r.damageRate)}
                        </span>,
                        r.note,
                      ],
                    }}
                  />
                </Card>
              )}

              {transportRows.length > 0 && (
                <Card title="Transportation breakup" padded={false}>
                  <DataTable
                    aria-label="Transportation breakup"
                    columns={transportColumns}
                    rows={transportRows}
                    rowKey={r => `${r.challanNumber}-${r.idx}`}
                    mobile={{
                      title: r => <DocNumber value={r.challanNumber} />,
                      badge: r => <span className="mono">{formatMoney(r.totalCharge)}</span>,
                      subtitle: r => (r.challanType === 'delivery' ? 'Delivery' : 'Return'),
                      meta: r => [
                        <span key="c">
                          Cartage <span className="mono">{formatMoney(r.cartageCharge)}</span>
                        </span>,
                        <span key="l">
                          Loading <span className="mono">{formatMoney(r.loadingCharge)}</span>
                        </span>,
                        <span key="u">
                          Unloading <span className="mono">{formatMoney(r.unloadingCharge)}</span>
                        </span>,
                        r.otherCharge ? (
                          <span key="o">
                            {r.otherChargeNote || 'Other'}{' '}
                            <span className="mono">{formatMoney(r.otherCharge)}</span>
                          </span>
                        ) : null,
                      ],
                    }}
                  />
                  <p className={styles.total}>
                    <strong>Total</strong>
                    <strong className="mono">{formatMoney(bill.transportationCharges || 0)}</strong>
                  </p>
                </Card>
              )}

              <DetailSection title="Notes">
                <DetailField label="" value={bill.notes || undefined} />
              </DetailSection>

              {recordInfo}
            </>
          )}

          {activeTab === 'payments' && (
            <Card title="Payments" count={payments?.length} padded={false}>
              <DataTable
                aria-label="Payments"
                loading={paymentsLoading && 'Loading payments…'}
                columns={paymentColumns}
                rows={paymentList}
                rowKey={p => p._id}
                rowLink={p => `/transactions/${p._id}`}
                empty={<EmptyState title="No payments recorded for this bill" />}
                mobile={{
                  title: paymentDate,
                  badge: p => <StatusChip status={p.status} />,
                  meta: p => [
                    <span key="a" className="mono">
                      {formatMoney(shareOf(p))}
                    </span>,
                    METHOD_LABEL[p.method],
                    p.reference,
                  ],
                }}
              />
            </Card>
          )}

          {activeTab === 'notes' && issued && (
            <Card title="Notes" count={notes?.length} padded={false}>
              <BillNotesTable
                aria-label="Bill notes"
                loading={notesLoading && 'Loading notes…'}
                notes={noteList}
                showBill={false}
                empty={<EmptyState title="No notes on this bill" />}
              />
            </Card>
          )}

          {activeTab === 'history' && (
            <ChangeHistoryTable documentType="bill" documentId={billId!} />
          )}

          <Modal
            isOpen={newNoteType !== null}
            onClose={() => {
              // Closing mid-save would still navigate to the new note when it lands
              if (!isCreatingNote) setNewNoteType(null);
            }}
            title={newNoteType === 'debit' ? 'New debit note' : 'New credit note'}
            size="form"
          >
            {newNoteType && (
              <BillNoteForm
                key={newNoteType}
                mode="create"
                source="manual"
                type={newNoteType}
                bill={bill}
                fullValueAmount={effectiveAmount(bill)}
                onSubmit={handleCreateNote}
                onCancel={() => setNewNoteType(null)}
                isLoading={isCreatingNote}
                error={newNoteError}
              />
            )}
          </Modal>

          <FormDialog
            isOpen={recording}
            onClose={() => setRecording(false)}
            title="Record payment"
            formId="bill-payment-form"
            submitLabel="Record payment"
            isSaving={isRecording}
            isDirty={recordDirty}
            error={recordError}
          >
            <PaymentForm
              formId="bill-payment-form"
              parties={party ? [party] : []}
              bills={[bill]}
              defaultPartyId={bill.partyId}
              defaultBillId={bill._id}
              defaultType="receivable"
              onSubmit={handleRecordPayment}
              onDirtyChange={setRecordDirty}
              isLoading={isRecording}
            />
          </FormDialog>
        </>
      )}
      {gate.dialog}
    </DetailPageShell>
  );
}
