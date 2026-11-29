/**
 * @fileoverview Inventory item detail view page
 * @description Detail page showing all information for a single inventory item,
 * fetched by ID from the URL parameter. Detail-page model (docs/features/detail-pages-ui.md):
 * summary of stock, primary "Adjust stock" (purchase / scraped / sold, a dialog), Edit opens
 * InventoryForm in a FormDialog, Delete under More. Total quantity changes only by adjustments.
 */
import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import styles from './InventoryDetailPage.module.css';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import {
  useGetInventoryItemQuery,
  useUpdateInventoryMutation,
  useAdjustQuantityMutation,
  useGetOpeningBalancesQuery,
  useDeleteInventoryMutation,
} from '../api/inventoryApi';
import { DetailPageShell, DetailSection, DetailField } from '../components/DetailPageShell';
import { InventoryForm } from '../components/forms/InventoryForm';
import { useConfirm } from '../components/bulk';
import {
  Card,
  DataTable,
  EmptyState,
  Field,
  FormDialog,
  Input,
  Meter,
  NotAdded,
  Select,
  StatusChip,
  useToast,
  type Column,
} from '../components/ui';
import type { Tone } from '../components/ui/status';
import type {
  AdjustQuantityInput,
  CreateInventoryInput,
  Inventory,
  QuantityTransaction,
} from '../types';
import { getErrorMessage } from '../api/baseApi';
import { computeRentedFromHistory, computeAvailable } from '../utils/inventoryUtils';
import { formatDate, formatMoney } from '../utils/format';
import ChangeHistoryTable from '../components/ChangeHistoryTable';

/** Unit options — must stay in sync with InventoryForm */
const UNIT_OPTIONS = [
  { value: 'pcs', label: 'Pieces' },
  { value: 'meters', label: 'Meters' },
  { value: 'kg', label: 'Kilograms' },
  { value: 'tons', label: 'Tons' },
  { value: 'sets', label: 'Sets' },
];

/** Transaction type options for the adjustment form */
const TRANSACTION_TYPE_OPTIONS: { value: AdjustQuantityInput['type']; label: string }[] = [
  { value: 'purchase', label: 'Purchase' },
  { value: 'scraped', label: 'Scraped / broken' },
  { value: 'sold', label: 'Sold' },
];

/** Returns today as YYYY-MM-DD for the date input max attribute */
function getTodayISO(): string {
  return new Date().toISOString().split('T')[0];
}

/** Chip tone for transaction types. */
function transactionTypeTone(type: QuantityTransaction['type']): Tone {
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

/** Display label for transaction types (sentence case). */
function transactionTypeLabel(type: QuantityTransaction['type']): string {
  switch (type) {
    case 'challan_delivery':
      return 'Delivery (reserved)';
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

/**
 * Signed quantity for a transaction: + for add/return, - for reduce/reserve.
 * challan_delivery, challan_return_reversed: Rented (items went to rented)
 * challan_return, challan_delivery_reversed: Returned (items came back)
 */
function transactionQuantity(tx: QuantityTransaction): { text: string; suffix?: string } {
  const prefix =
    tx.type === 'purchase' ||
    (tx.type === 'challan_loss_edit' && tx.note?.includes('reversed')) ||
    tx.type === 'challan_return' ||
    tx.type === 'challan_delivery_reversed'
      ? '+'
      : '-';
  const suffix =
    tx.type === 'challan_delivery' || tx.type === 'challan_return_reversed'
      ? '(rented)'
      : tx.type === 'challan_return' || tx.type === 'challan_delivery_reversed'
        ? '(returned)'
        : undefined;
  return { text: `${prefix}${tx.quantity}`, suffix };
}

/** A count in mono with its unit in the text font. */
const withUnit = (n: number, unit: string): ReactNode => (
  <>
    <span className="mono">{n}</span> {unit}
  </>
);

const notAdded = <NotAdded />;

const EDITABLE_FIELDS = [
  'code',
  'name',
  'category',
  'unit',
  'description',
  'defaultRatePerDay',
  'damageRate',
  'costPrice',
] as const;

/** Only the fields the edit changed (total quantity changes only through adjustments). */
function changedFields(item: Inventory, data: CreateInventoryInput): Partial<CreateInventoryInput> {
  const out: Partial<CreateInventoryInput> = {};
  for (const f of EDITABLE_FIELDS) {
    const next = data[f];
    const prev = item[f as keyof Inventory];
    if ((next ?? '') !== (prev ?? '')) (out as Record<string, unknown>)[f] = next;
  }
  return out;
}

/**
 * InventoryDetailPage displays the full details of a single inventory item.
 * Route: /inventory/:itemId
 */
export function InventoryDetailPage() {
  const { itemId } = useParams<{ itemId: string }>();
  const navigate = useNavigate();
  const { currentBusinessId } = useCurrentBusiness();
  const toast = useToast();
  const { ask, dialog: confirmDialog } = useConfirm();

  const {
    data: item,
    isLoading,
    error,
    refetch,
  } = useGetInventoryItemQuery(
    { businessId: currentBusinessId!, itemId: itemId! },
    { skip: !currentBusinessId || !itemId }
  );

  const [updateInventory, { isLoading: isSaving }] = useUpdateInventoryMutation();
  const [adjustQuantity, { isLoading: isAdjusting }] = useAdjustQuantityMutation();
  const [deleteInventory] = useDeleteInventoryMutation();
  const { data: openingBalances } = useGetOpeningBalancesQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });
  const itemOpeningBalance: number =
    itemId && openingBalances?.[itemId] ? Number(openingBalances[itemId]) : 0;

  const [activeTab, setActiveTab] = useState('overview');
  const [editing, setEditing] = useState(false);
  const [editDirty, setEditDirty] = useState(false);
  const [editError, setEditError] = useState<string>();

  /** Adjust stock dialog state */
  const [adjusting, setAdjusting] = useState(false);
  const [adjType, setAdjType] = useState<AdjustQuantityInput['type']>('purchase');
  const [adjQuantity, setAdjQuantity] = useState('');
  const [adjDate, setAdjDate] = useState(getTodayISO);
  const [adjNote, setAdjNote] = useState('');
  const [adjError, setAdjError] = useState<string>();
  const adjDirty =
    adjType !== 'purchase' || adjQuantity !== '' || adjNote !== '' || adjDate !== getTodayISO();

  const openAdjust = () => {
    setAdjType('purchase');
    setAdjQuantity('');
    setAdjNote('');
    setAdjDate(getTodayISO());
    setAdjError(undefined);
    setAdjusting(true);
  };

  /** Submit a stock adjustment transaction */
  const handleAdjustQuantity = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      setAdjError(undefined);
      const qty = parseInt(adjQuantity, 10);
      if (!qty || qty < 1) {
        setAdjError('Quantity must be at least 1');
        return;
      }
      if (!adjDate) {
        setAdjError('Date is required');
        return;
      }
      try {
        await adjustQuantity({
          businessId: currentBusinessId!,
          itemId: itemId!,
          data: { type: adjType, quantity: qty, date: adjDate, note: adjNote || undefined },
        }).unwrap();
        setAdjusting(false);
        toast.show('Stock updated');
      } catch (err) {
        setAdjError(getErrorMessage(err));
      }
    },
    [adjType, adjQuantity, adjDate, adjNote, adjustQuantity, currentBusinessId, itemId, toast]
  );

  const handleEdit = async (data: CreateInventoryInput) => {
    if (!item) return;
    setEditError(undefined);
    const changes = changedFields(item, data);
    if (Object.keys(changes).length === 0) {
      setEditing(false);
      return;
    }
    try {
      await updateInventory({
        businessId: currentBusinessId!,
        itemId: itemId!,
        data: changes,
      }).unwrap();
      setEditing(false);
      toast.show('Item saved');
    } catch (err) {
      setEditError(getErrorMessage(err));
    }
  };

  const handleDelete = () =>
    ask({
      title: 'Delete item?',
      body: `${item?.name} will be removed from inventory.`,
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: async () => {
        try {
          await deleteInventory({ businessId: currentBusinessId!, itemId: itemId! }).unwrap();
          toast.show('Item deleted');
          navigate('/inventory');
        } catch (err) {
          toast.show(getErrorMessage(err), 'danger');
        }
      },
    });

  /** History: latest entry at top (reverse of insertion order) */
  const quantityHistory = item?.quantityHistory;
  const sortedHistory = useMemo(() => {
    if (!quantityHistory?.length) return [];
    return [...quantityHistory].reverse();
  }, [quantityHistory]);

  const tabs = item
    ? [
        { id: 'overview', label: 'Overview' },
        { id: 'quantity-timeline', label: 'Quantity timeline', count: sortedHistory.length },
        { id: 'history', label: 'History' },
      ]
    : undefined;

  // Same numbers as the Inventory list: available ignores the opening balance, rented includes it.
  const rented = computeRentedFromHistory(item?.quantityHistory) + itemOpeningBalance;
  const available = item
    ? computeAvailable(item.totalQuantity, computeRentedFromHistory(item.quantityHistory))
    : 0;

  const money = (amount: number | undefined) => (amount != null ? formatMoney(amount) : undefined);

  const transactionColumns: Column<QuantityTransaction>[] = [
    { key: 'date', header: 'Date', nowrap: true, render: tx => formatDate(tx.date) },
    {
      key: 'type',
      header: 'Type',
      nowrap: true,
      render: tx => (
        <StatusChip status={tx.type} tone={transactionTypeTone(tx.type)}>
          {transactionTypeLabel(tx.type)}
        </StatusChip>
      ),
    },
    {
      key: 'quantity',
      header: 'Quantity',
      align: 'right',
      nowrap: true,
      render: tx => {
        const q = transactionQuantity(tx);
        return (
          <>
            <span className="mono">{q.text}</span>
            {q.suffix && ` ${q.suffix}`}
          </>
        );
      },
    },
    { key: 'note', header: 'Note', render: tx => tx.note || notAdded },
  ];

  return (
    <DetailPageShell
      recordNoun="inventory item"
      title={item?.name || 'Item'}
      status={item ? (item.isActive ? 'active' : 'inactive') : undefined}
      backTo="/inventory"
      backLabel="Inventory"
      isLoading={isLoading}
      loadingLabel="Loading item…"
      error={error}
      onRetry={refetch}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      idPrefix="inventory"
      summary={
        item
          ? [
              { label: 'Available', value: withUnit(available, item.unit) },
              { label: 'Rented out', value: withUnit(rented, item.unit) },
              { label: 'Total', value: withUnit(item.totalQuantity, item.unit) },
              { label: 'Daily rate', value: money(item.defaultRatePerDay), mono: true },
            ]
          : undefined
      }
      actions={
        item
          ? {
              primary: { label: 'Adjust stock', onClick: openAdjust },
              edit: {
                onClick: () => {
                  setEditError(undefined);
                  setEditDirty(false);
                  setEditing(true);
                },
              },
              more: [{ id: 'delete', label: 'Delete', tone: 'danger', onSelect: handleDelete }],
            }
          : undefined
      }
    >
      {item && (
        <>
          {activeTab === 'overview' && (
            <>
              <DetailSection title="Stock">
                <div className={styles.meter}>
                  <Meter
                    segments={[
                      { value: available, tone: 'accent', label: 'Available' },
                      { value: rented, tone: 'info', label: 'Rented out' },
                    ]}
                  />
                </div>
              </DetailSection>

              <DetailSection title="Details">
                <DetailField label="Code" value={item.code} mono />
                <DetailField label="Category" value={item.category} />
                <DetailField
                  label="Unit"
                  value={UNIT_OPTIONS.find(o => o.value === item.unit)?.label ?? item.unit}
                />
                <DetailField label="Daily rate" value={money(item.defaultRatePerDay)} mono />
                <DetailField label="Damage charge" value={money(item.damageRate)} mono />
                <DetailField label="Cost price" value={money(item.costPrice)} mono />
              </DetailSection>

              {item.purchaseInfo && (
                <DetailSection title="Purchase information">
                  <DetailField label="Supplier" value={item.purchaseInfo.supplierName} />
                  <DetailField
                    label="Cost per unit"
                    value={formatMoney(item.purchaseInfo.costPerUnit)}
                    mono
                  />
                  <DetailField label="Purchase date" value={formatDate(item.purchaseInfo.date)} />
                  <DetailField
                    label="Payment status"
                    value={<StatusChip status={item.purchaseInfo.paymentStatus} />}
                  />
                </DetailSection>
              )}

              <DetailSection title="Description">
                <DetailField label="" value={item.description || undefined} />
              </DetailSection>

              <DetailSection title="Record info">
                <DetailField label="Created" value={formatDate(item.createdAt)} />
                <DetailField label="Updated" value={formatDate(item.updatedAt)} />
              </DetailSection>
            </>
          )}

          {activeTab === 'quantity-timeline' && (
            <Card title="Quantity timeline" count={sortedHistory.length} padded={false}>
              <DataTable
                aria-label="Quantity timeline"
                columns={transactionColumns}
                rows={sortedHistory}
                rowKey={tx => tx._id}
                empty={<EmptyState title="No quantity adjustments yet" />}
                mobile={{
                  title: tx => {
                    const q = transactionQuantity(tx);
                    return (
                      <>
                        <span className="mono">{q.text}</span>
                        {q.suffix && ` ${q.suffix}`}
                      </>
                    );
                  },
                  badge: tx => (
                    <StatusChip status={tx.type} tone={transactionTypeTone(tx.type)}>
                      {transactionTypeLabel(tx.type)}
                    </StatusChip>
                  ),
                  subtitle: tx => formatDate(tx.date),
                  meta: tx => [tx.note],
                }}
              />
            </Card>
          )}

          {activeTab === 'history' && (
            <ChangeHistoryTable documentType="inventory" documentId={itemId!} />
          )}

          <FormDialog
            isOpen={editing}
            onClose={() => setEditing(false)}
            title="Edit item"
            formId="inventory-edit-form"
            submitLabel="Save item"
            isSaving={isSaving}
            isDirty={editDirty}
            error={editError}
          >
            <InventoryForm
              formId="inventory-edit-form"
              initialData={item}
              onSubmit={handleEdit}
              onDirtyChange={setEditDirty}
              isLoading={isSaving}
            />
          </FormDialog>

          <FormDialog
            isOpen={adjusting}
            onClose={() => setAdjusting(false)}
            title="Adjust stock"
            formId="adjust-stock-form"
            submitLabel="Update stock"
            isSaving={isAdjusting}
            isDirty={adjDirty}
            error={adjError}
          >
            <form
              id="adjust-stock-form"
              aria-label="Adjust stock"
              onSubmit={handleAdjustQuantity}
              noValidate
              className={styles.adjustForm}
            >
              <Field label="Type">
                <Select
                  value={adjType}
                  onChange={e => setAdjType(e.target.value as AdjustQuantityInput['type'])}
                >
                  {TRANSACTION_TYPE_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className={styles.adjustRow}>
                <Field label={`Quantity (${item.unit})`} required>
                  <Input
                    type="number"
                    inputMode="numeric"
                    mono
                    min={1}
                    value={adjQuantity}
                    onChange={e => setAdjQuantity(e.target.value)}
                    placeholder="0"
                  />
                </Field>
                <Field label="Date" required>
                  <Input
                    type="date"
                    value={adjDate}
                    max={getTodayISO()}
                    onChange={e => setAdjDate(e.target.value)}
                  />
                </Field>
              </div>
              <Field label="Note">
                <Input
                  type="text"
                  value={adjNote}
                  onChange={e => setAdjNote(e.target.value)}
                  placeholder="e.g. batch #12"
                  maxLength={500}
                />
              </Field>
            </form>
          </FormDialog>
        </>
      )}
      {confirmDialog}
    </DetailPageShell>
  );
}
