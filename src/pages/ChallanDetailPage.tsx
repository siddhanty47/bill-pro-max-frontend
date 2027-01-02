/**
 * @fileoverview Challan detail view page
 * @description One challan (delivery or return) on the detail-page model
 * (docs/features/detail-pages-ui.md): summary (type, date, party, agreement, pieces), primary
 * Confirm on a draft or Download PDF once confirmed, Edit opens ChallanEditForm (date, items,
 * loss lines, transport, notes) saved in one gated PUT, and Download / Cancel / Delete under
 * More. Tabs: Overview (items, loss items, transport, notes, record info) and History. A
 * challan dated in a closed financial year of its site, or cancelled, is read only. Half of a
 * site-to-site transfer acts on both halves instead (`useChallanTransfer`).
 */
import { useAccess } from '../access/AccessContext';
import { useState, useCallback } from 'react';
import { useRecordParam } from '../components/recordCard';
import { useBack } from '../navigation/navHistory';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useListedRecord } from '../hooks/useListedRecord';
import { useAuth } from '../hooks/useAuth';
import {
  useGetChallanQuery,
  useConfirmChallanMutation,
  useDeleteChallanMutation,
  useCancelChallanMutation,
  useUpdateChallanMutation,
  useLazyDownloadChallanPdfQuery,
} from '../api/challanApi';
import { useGetPartiesQuery } from '../api/partyApi';
import { useGetInventoryQuery } from '../api/inventoryApi';
import { DetailPageShell, DetailSection, DetailField } from '../components/DetailPageShell';
import {
  Card,
  DataTable,
  DocNumber,
  EmptyState,
  FormDialog,
  NotAdded,
  Notice,
  Skeleton,
  StatusChip,
  TextLink,
  useToast,
  type ActionItem,
  type Column,
  type SummaryItem,
} from '../components/ui';
import { QuantityTotal } from '../components/forms/QuantityTotal';
import { sumQuantities } from '../utils/inventoryUtils';
import { useChangeGate } from '../hooks/useChangeGate';
import { useConfirm } from '../components/bulk';
import { useSiteLock } from '../hooks/useSiteLock';
import type { ChallanItem, DamagedItem, UpdateChallanInput } from '../types';
import { getErrorMessage } from '../api/baseApi';
import ChangeHistoryTable from '../components/ChangeHistoryTable';
import { formatDate, formatMoney } from '../utils/format';
import { rentDayText } from '../utils/transferRent';
import { ChallanEditForm } from './challan/ChallanEditForm';
import { useChallanTransfer } from './challan/useChallanTransfer';
import { useAssistantPageContext } from '../components/assistant/pageContext';
import styles from './ChallanDetailPage.module.css';

type LossType = NonNullable<DamagedItem['lossType']>;

const LOSS_LABEL: Record<LossType, string> = {
  damage: 'Damaged',
  short: 'Short',
  need_repair: 'Need repair',
  written_off: 'Written off',
};

/** Row types carry their list position so repeated items keep distinct keys. */
type ItemRow = ChallanItem & { idx: number };
type LossRow = DamagedItem & { idx: number };

/** `10 Nov 2026, 08:30`; missing/invalid → '' (DetailField shows "Not added"). */
function formatDateTime(dateStr: string | undefined): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${formatDate(d)}, ${time}`;
}

const itemColumns: Column<ItemRow>[] = [
  { key: 'itemName', header: 'Item' },
  { key: 'quantity', header: 'Quantity', mono: true, align: 'right', nowrap: true },
];

const lossAmount = (d: DamagedItem) => formatMoney(d.quantity * d.damageRate);
const lossType = (d: DamagedItem) => LOSS_LABEL[d.lossType ?? 'damage'];

const lossColumns: Column<LossRow>[] = [
  { key: 'itemName', header: 'Item' },
  { key: 'type', header: 'Type', nowrap: true, render: lossType },
  { key: 'quantity', header: 'Qty', mono: true, align: 'right', nowrap: true },
  {
    key: 'rate',
    header: 'Rate',
    mono: true,
    align: 'right',
    nowrap: true,
    render: d => formatMoney(d.damageRate),
  },
  { key: 'amount', header: 'Amount', mono: true, align: 'right', nowrap: true, render: lossAmount },
  {
    key: 'note',
    header: 'Note',
    hideOnMobile: true,
    render: d => (d.note ? d.note : <NotAdded />),
  },
];

/** Columns of the loss table that only roles that see money get */
const LOSS_MONEY = new Set<string>(['rate', 'amount']);

/**
 * ChallanDetailPage displays the full details of a single delivery/return challan.
 * Route: /challans/:challanId
 */
export function ChallanDetailPage() {
  const challanId = useRecordParam('challanId');
  const { currentBusinessId } = useCurrentBusiness();
  const { user } = useAuth();
  const access = useAccess();
  const canChange = access.can('update', 'challan');
  const { seesMoney } = access;
  // After a delete: back to where the user came from (the list, a party…), else the list
  const { back: leaveDeleted } = useBack('/challans');
  const toast = useToast();

  const {
    data: loaded,
    isLoading,
    error,
    refetch,
  } = useGetChallanQuery(
    { businessId: currentBusinessId!, challanId: challanId! },
    { skip: !currentBusinessId || !challanId }
  );
  const challan = useListedRecord(loaded, challanId, [
    'getChallansPage',
    'getChallansByParty',
    'getChallans',
  ]);
  const { data: parties } = useGetPartiesQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });
  const { data: inventoryItems } = useGetInventoryQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  const [confirmChallan, { isLoading: isConfirming }] = useConfirmChallanMutation();
  const [deleteChallan] = useDeleteChallanMutation();
  const [cancelChallan] = useCancelChallanMutation();
  const [updateChallan, { isLoading: isSaving }] = useUpdateChallanMutation();
  const [downloadPdf, { isLoading: isDownloading }] = useLazyDownloadChallanPdfQuery();
  const { ask, dialog: confirmDialog } = useConfirm();
  const { run: runGated, dialog: changeDialog } = useChangeGate();
  const siteLock = useSiteLock(currentBusinessId, challan?.partyId, challan?.agreementId);
  /** Dated in a closed financial year: nothing on it can change */
  const yearLocked = siteLock.isLocked(challan?.date);

  const [activeTab, setActiveTab] = useState('overview');
  useAssistantPageContext(
    challan
      ? {
          tab: activeTab,
          record: { type: 'challan', id: challan._id, label: challan.challanNumber },
        }
      : null
  );
  const [editing, setEditing] = useState(false);
  const [editDirty, setEditDirty] = useState(false);
  const [editError, setEditError] = useState<string>();

  const party = parties?.find(p => p._id === challan?.partyId);
  const partyName = party?.name || challan?.partyId || '';
  const siteCode = party?.agreements?.find(a => a.agreementId === challan?.agreementId)?.siteCode;

  const handleDownloadPdf = useCallback(async () => {
    if (!challan || !currentBusinessId) return;
    try {
      await downloadPdf({
        businessId: currentBusinessId,
        challanId: challan._id,
        fileName: `challan-${challan.challanNumber}.pdf`,
      }).unwrap();
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  }, [challan, currentBusinessId, downloadPdf, toast]);

  const handleConfirm = useCallback(() => {
    if (!challan || !currentBusinessId) return;
    ask({
      title: `Confirm challan ${challan.challanNumber}?`,
      body: 'Its items move stock and count towards bills for this site.',
      confirmLabel: 'Confirm challan',
      // Not awaited: this dialog closes first, then the change dialog may open on its own.
      onConfirm: () => {
        runGated(gate =>
          confirmChallan({
            businessId: currentBusinessId,
            challanId: challan._id,
            confirmedBy: user?.name || user?.email || 'Unknown',
            ...gate,
          }).unwrap()
        )
          .then(saved => saved && toast.show('Challan confirmed'))
          .catch(err => toast.show(getErrorMessage(err), 'danger'));
      },
    });
  }, [ask, challan, currentBusinessId, confirmChallan, user, runGated, toast]);

  const handleDelete = useCallback(() => {
    if (!challan || !currentBusinessId) return;
    ask({
      title: `Delete draft ${challan.challanNumber}?`,
      body: 'The draft is removed for good. It never moved any stock, so nothing else changes.',
      confirmLabel: 'Delete draft',
      danger: true,
      onConfirm: async () => {
        try {
          await deleteChallan({ businessId: currentBusinessId, challanId: challan._id }).unwrap();
          leaveDeleted();
        } catch (err) {
          toast.show(getErrorMessage(err), 'danger');
        }
      },
    });
  }, [ask, challan, currentBusinessId, deleteChallan, leaveDeleted, toast]);

  const handleCancel = useCallback(() => {
    if (!challan || !currentBusinessId) return;
    ask({
      title: `Cancel challan ${challan.challanNumber}?`,
      body: 'Its stock moves are undone and the challan stays in the list as Cancelled, keeping its number. Bills for this site are re-checked.',
      confirmLabel: 'Cancel challan',
      cancelLabel: 'Keep challan',
      danger: true,
      // Not awaited: this dialog closes first, then the change dialog may open on its own.
      onConfirm: () => {
        runGated(
          gate =>
            cancelChallan({
              businessId: currentBusinessId,
              challanId: challan._id,
              ...gate,
            }).unwrap(),
          { subject: `Cancelling challan ${challan.challanNumber}` }
        )
          .then(saved => saved && toast.show('Challan cancelled'))
          .catch(err => toast.show(getErrorMessage(err), 'danger'));
      },
    });
  }, [ask, challan, currentBusinessId, cancelChallan, runGated, toast]);

  /** Save the edit form in one gated PUT; the dialog stays open on a refusal or error. */
  const handleEdit = async (data: UpdateChallanInput) => {
    if (!currentBusinessId || !challanId) return;
    setEditError(undefined);
    try {
      const saved = await runGated(gate =>
        updateChallan({ businessId: currentBusinessId, challanId, data, ...gate }).unwrap()
      );
      if (!saved) return;
      setEditing(false);
      toast.show('Challan saved');
    } catch (err) {
      setEditError(getErrorMessage(err));
    }
  };

  // ─── Actions ──────────────────────────────────────────────────────

  const isDraft = canChange && challan?.status === 'draft';
  const canDelete = access.can('delete', 'challan');
  const cancelled = challan?.status === 'cancelled';
  const lockedReason = 'The year is closed for this site';
  const closureLocked = !!challan?.siteClosureId;
  const locked = cancelled
    ? "Cancelled challans can't change"
    : closureLocked
      ? 'Made by closing the site: reopen the site to change it'
      : yearLocked
        ? lockedReason
        : undefined;

  const downloadItem: ActionItem = {
    id: 'download',
    label: 'Download PDF',
    icon: 'download' as const,
    short: 'Download',
    onSelect: handleDownloadPdf,
  };
  const moreActions: ActionItem[] = closureLocked
    ? []
    : isDraft
      ? [
          downloadItem,
          ...(canDelete
            ? [
                {
                  id: 'delete',
                  label: 'Delete draft',
                  icon: 'trash' as const,
                  short: 'Delete',
                  tone: 'danger' as const,
                  onSelect: handleDelete,
                },
              ]
            : []),
        ]
      : canDelete && challan?.status === 'confirmed'
        ? [
            {
              id: 'cancel',
              label: 'Cancel challan',
              icon: 'ban' as const,
              short: 'Cancel',
              tone: 'danger',
              onSelect: handleCancel,
              disabled: yearLocked,
              disabledReason: yearLocked ? lockedReason : undefined,
            },
          ]
        : [];

  const transfer = useChallanTransfer({
    businessId: currentBusinessId ?? '',
    challan,
    parties: parties ?? [],
    inventory: inventoryItems ?? [],
    confirmedBy: user?.name || user?.email || 'Unknown',
    yearLocked: yearLocked ? lockedReason : undefined,
    downloadItem,
    ask,
    runGated,
  });

  const actions =
    challan && currentBusinessId
      ? {
          primary: isDraft
            ? {
                label: 'Confirm',
                onClick: handleConfirm,
                loading: isConfirming,
                disabled: yearLocked,
                disabledReason: yearLocked ? lockedReason : undefined,
              }
            : { label: 'Download PDF', onClick: handleDownloadPdf, loading: isDownloading },
          edit: canChange
            ? {
                onClick: () => {
                  setEditError(undefined);
                  setEditDirty(false);
                  setEditing(true);
                },
              }
            : undefined,
          more: moreActions,
        }
      : undefined;

  const totalPieces = (challan?.items ?? []).reduce((n, i) => n + i.quantity, 0);
  const summary: SummaryItem[] | undefined = challan
    ? [
        { label: 'Type', value: <StatusChip status={challan.type} /> },
        { label: 'Date', value: formatDate(challan.date) },
        {
          label: 'Party',
          value: parties ? (
            <TextLink to={`/parties/${challan.partyId}`}>{partyName}</TextLink>
          ) : (
            <Skeleton />
          ),
          lead: true,
        },
        // The yard goes by the site; the agreement is about rates
        seesMoney
          ? {
              label: 'Agreement',
              value: (
                <DocNumber
                  wrap
                  value={challan.agreementId}
                  to={`/agreements/${challan.agreementId}`}
                />
              ),
            }
          : { label: 'Site', value: siteCode },
        { label: 'Pieces', value: `${totalPieces}`, mono: true },
      ]
    : undefined;

  const tabs = challan
    ? [
        { id: 'overview', label: 'Overview' },
        { id: 'history', label: 'History' },
      ]
    : undefined;

  const itemRows: ItemRow[] = (challan?.items ?? []).map((item, idx) => ({ ...item, idx }));
  const lossRows: LossRow[] = (challan?.damagedItems ?? []).map((d, idx) => ({ ...d, idx }));

  const money = (v?: number) => (v != null ? formatMoney(v) : undefined);

  const recordInfo = challan ? (
    <DetailSection title="Record info">
      <DetailField label="Challan number" value={challan.challanNumber} mono />
      <DetailField label="Confirmed by" value={challan.confirmedBy} />
      <DetailField label="Confirmed at" value={formatDateTime(challan.confirmedAt)} />
      <DetailField label="Created" value={formatDateTime(challan.createdAt)} />
    </DetailSection>
  ) : null;

  return (
    <DetailPageShell
      recordNoun="challan"
      title={challan?.challanNumber || 'Challan'}
      status={challan?.status}
      backTo="/challans"
      backLabel="Challans"
      isLoading={isLoading && !challan}
      loadingLabel="Loading challan…"
      error={error}
      onRetry={refetch}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      idPrefix="challan"
      summary={summary}
      actions={transfer ? transfer.actions : actions}
      locked={transfer ? transfer.locked : locked}
    >
      {challan && (
        <>
          {yearLocked && <Notice tone="warning">{siteLock.message}</Notice>}
          {transfer?.notice}
          {activeTab === 'overview' && (
            <>
              {challan.transfer && (
                <DetailSection title="Site transfer">
                  {transfer?.other && (
                    <DetailField label={transfer.other.label} value={transfer.other.link} />
                  )}
                  <DetailField
                    label="Transfer day rent"
                    value={rentDayText(challan.date, challan.transfer.rentDay)}
                  />
                </DetailSection>
              )}

              <div className={styles.tables}>
                <Card
                  title="Items"
                  count={challan.items.length}
                  padded={false}
                  actions={<QuantityTotal quantity={totalPieces} />}
                >
                  <DataTable
                    aria-label="Items"
                    columns={itemColumns}
                    rows={itemRows}
                    rowKey={r => `${r.itemId}-${r.idx}`}
                    empty={<EmptyState title="No items in this challan" />}
                    mobile={{
                      title: r => r.itemName,
                      meta: r => [
                        <span key="qty" className="mono">
                          Qty {r.quantity}
                        </span>,
                      ],
                    }}
                  />
                </Card>

                {challan.type === 'return' && (
                  <Card
                    title="Loss items"
                    count={lossRows.length}
                    padded={false}
                    actions={
                      lossRows.length > 0 && (
                        <QuantityTotal
                          quantity={sumQuantities(lossRows)}
                          amount={
                            seesMoney
                              ? lossRows.reduce((n, d) => n + d.quantity * d.damageRate, 0)
                              : undefined
                          }
                        />
                      )
                    }
                  >
                    <DataTable
                      aria-label="Loss items"
                      columns={
                        seesMoney ? lossColumns : lossColumns.filter(c => !LOSS_MONEY.has(c.key))
                      }
                      rows={lossRows}
                      rowKey={r => `${r.itemId}-${r.idx}`}
                      empty={<EmptyState title="No loss items recorded" />}
                      mobile={{
                        title: r => r.itemName,
                        badge: r => lossType(r),
                        meta: r =>
                          seesMoney
                            ? [
                                <span key="qty" className="mono">
                                  {r.quantity} × {formatMoney(r.damageRate)}
                                </span>,
                                <span key="amount" className="mono">
                                  {lossAmount(r)}
                                </span>,
                                r.note,
                              ]
                            : [
                                <span key="qty" className="mono">
                                  Qty {r.quantity}
                                </span>,
                                r.note,
                              ],
                      }}
                    />
                  </Card>
                )}
              </div>

              <DetailSection title="Transport">
                <DetailField label="Transporter" value={challan.transporterName} />
                <DetailField label="Vehicle number" value={challan.vehicleNumber} mono />
                {seesMoney && (
                  <>
                    <DetailField label="Cartage charge" value={money(challan.cartageCharge)} mono />
                    <DetailField label="Loading charge" value={money(challan.loadingCharge)} mono />
                    <DetailField
                      label="Unloading charge"
                      value={money(challan.unloadingCharge)}
                      mono
                    />
                    {challan.otherCharge ? (
                      <DetailField
                        label="Other charges"
                        value={`${formatMoney(challan.otherCharge)} · ${challan.otherChargeNote || '-'}`}
                        mono
                      />
                    ) : null}
                  </>
                )}
              </DetailSection>

              <DetailSection title="Notes">
                <DetailField label="" value={challan.notes || undefined} />
              </DetailSection>

              {challan.signature && (
                <DetailSection title="Signature">
                  <DetailField label="" value={challan.signature} />
                </DetailSection>
              )}

              {recordInfo}
            </>
          )}

          {activeTab === 'history' && (
            <ChangeHistoryTable documentType="challan" documentId={challanId!} />
          )}

          {canChange && !locked && !transfer && (
            <FormDialog
              isOpen={editing}
              onClose={() => setEditing(false)}
              title={`Edit challan ${challan.challanNumber}`}
              formId="challan-edit-form"
              submitLabel="Save challan"
              isSaving={isSaving}
              isDirty={editDirty}
              error={editError}
            >
              <ChallanEditForm
                formId="challan-edit-form"
                challan={challan}
                inventory={inventoryItems ?? []}
                onSubmit={handleEdit}
                onDirtyChange={setEditDirty}
                isSaving={isSaving}
              />
            </FormDialog>
          )}
        </>
      )}
      {transfer?.dialog}
      {changeDialog}
      {confirmDialog}
    </DetailPageShell>
  );
}
