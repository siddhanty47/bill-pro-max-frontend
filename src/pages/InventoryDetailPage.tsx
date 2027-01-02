/**
 * @fileoverview Inventory item detail view page
 * @description Detail page showing all information for a single inventory item,
 * fetched by ID from the URL parameter. Detail-page model (docs/features/detail-pages-ui.md):
 * summary of stock, primary "Adjust stock" (purchase / scraped / sold, a dialog), Edit opens
 * InventoryForm in a FormDialog, Delete under More. Total quantity changes only by adjustments.
 */
import { useAccess } from '../access/AccessContext';
import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useRecordParam } from '../components/recordCard';
import { useBack } from '../navigation/navHistory';
import { useReportLinks } from '../reports/useReportLinks';
import { todayIso } from '../reports/params';
import styles from './InventoryDetailPage.module.css';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useListedRecord } from '../hooks/useListedRecord';
import { DEFAULT_HSN } from '../utils/gstCodes';
import {
  useGetInventoryItemQuery,
  useUpdateInventoryMutation,
  useAdjustQuantityMutation,
  useDeleteInventoryMutation,
} from '../api/inventoryApi';
import { DetailPageShell, DetailSection, DetailField } from '../components/DetailPageShell';
import { InventoryForm } from '../components/forms/InventoryForm';
import { useConfirm } from '../components/bulk';
import {
  DateInput,
  Field,
  FormDialog,
  Input,
  Meter,
  Notice,
  Select,
  Skeleton,
  StatusChip,
  useToast,
} from '../components/ui';
import type { AdjustQuantityInput, CreateInventoryInput, Inventory } from '../types';
import { getErrorMessage } from '../api/baseApi';
import { useStockLevels } from '../hooks/useStockLevels';
import { formatDate, formatMoney } from '../utils/format';
import { NEGATIVE_YARD_NOTE, stockTone } from '../utils/stock';
import ChangeHistoryTable from '../components/ChangeHistoryTable';
import { StockTimeline } from './inventory/StockTimeline';
import { useAssistantPageContext } from '../components/assistant/pageContext';
import { todayKey } from '../utils/istDay';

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

/** A count in mono with its unit in the text font. */
const withUnit = (n: number, unit: string): ReactNode => (
  <>
    <span className="mono">{n}</span> {unit}
  </>
);

const EDITABLE_FIELDS = [
  'code',
  'name',
  'category',
  'unit',
  'description',
  'defaultRatePerDay',
  'damageRate',
  'costPrice',
  'hsnCode',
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
  const itemId = useRecordParam('itemId');
  // After a delete: back to where the user came from (the list, a party…), else the list
  const { back: leaveDeleted } = useBack('/inventory');
  const { currentBusinessId, currentBusiness } = useCurrentBusiness();
  const access = useAccess();
  const { seesMoney } = access;
  const canChange = access.can('update', 'inventory');
  const toast = useToast();
  const { ask, dialog: confirmDialog } = useConfirm();
  const reportLinks = useReportLinks([
    {
      type: 'material-on-rent',
      label: 'Material on rent report',
      short: 'On rent',
      params: { asOf: todayIso(), groupBy: 'item', itemId: itemId ?? '' },
    },
  ]);

  const {
    data: loaded,
    isLoading,
    error,
    refetch,
  } = useGetInventoryItemQuery(
    { businessId: currentBusinessId!, itemId: itemId! },
    { skip: !currentBusinessId || !itemId }
  );
  const item = useListedRecord(loaded, itemId, ['getInventory']);

  const [updateInventory, { isLoading: isSaving }] = useUpdateInventoryMutation();
  const [adjustQuantity, { isLoading: isAdjusting }] = useAdjustQuantityMutation();
  const [deleteInventory] = useDeleteInventoryMutation();
  const stock = useStockLevels(currentBusinessId);

  const [activeTab, setActiveTab] = useState('overview');
  useAssistantPageContext(
    item ? { tab: activeTab, record: { type: 'item', id: item._id, label: item.name } } : null
  );
  const [editing, setEditing] = useState(false);
  const [editDirty, setEditDirty] = useState(false);
  const [editError, setEditError] = useState<string>();

  /** Adjust stock dialog state */
  const [adjusting, setAdjusting] = useState(false);
  const [adjType, setAdjType] = useState<AdjustQuantityInput['type']>('purchase');
  const [adjQuantity, setAdjQuantity] = useState('');
  const [adjDate, setAdjDate] = useState(todayKey);
  const [adjNote, setAdjNote] = useState('');
  const [adjError, setAdjError] = useState<string>();
  const adjDirty =
    adjType !== 'purchase' || adjQuantity !== '' || adjNote !== '' || adjDate !== todayKey();

  const openAdjust = () => {
    setAdjType('purchase');
    setAdjQuantity('');
    setAdjNote('');
    setAdjDate(todayKey());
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
          leaveDeleted();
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

  // Same numbers as the Inventory list (useStockLevels): available + rented = total
  const rented = item ? stock.rentedOf(item) : 0;
  const available = item ? stock.availableOf(item) : 0;
  /** Never a count that is not known yet */
  const ifKnown = (count: ReactNode) => {
    if (stock.known) return count;
    return stock.loading ? <Skeleton shape="text" className={styles.count} /> : '—';
  };

  const money = (amount: number | undefined) => (amount != null ? formatMoney(amount) : undefined);

  return (
    <DetailPageShell
      recordNoun="inventory item"
      title={item?.name || 'Item'}
      status={item ? (item.isActive ? 'active' : 'inactive') : undefined}
      backTo="/inventory"
      backLabel="Inventory"
      isLoading={isLoading && !item}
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
              {
                label: 'Available',
                value: ifKnown(withUnit(available, item.unit)),
                tone: stock.known ? stockTone(available) : undefined,
              },
              { label: 'Rented out', value: ifKnown(withUnit(rented, item.unit)) },
              { label: 'Total', value: withUnit(item.totalQuantity, item.unit) },
              ...(seesMoney
                ? [{ label: 'Daily rate', value: money(item.defaultRatePerDay), mono: true }]
                : []),
            ]
          : undefined
      }
      actions={
        item && !canChange
          ? { more: reportLinks }
          : item
            ? {
                primary: { label: 'Adjust stock', onClick: openAdjust },
                edit: {
                  onClick: () => {
                    setEditError(undefined);
                    setEditDirty(false);
                    setEditing(true);
                  },
                },
                more: [
                  ...reportLinks,
                  {
                    id: 'delete',
                    label: 'Delete',
                    icon: 'trash' as const,
                    tone: 'danger',
                    onSelect: handleDelete,
                  },
                ],
              }
            : undefined
      }
    >
      {item && (
        <>
          {activeTab === 'overview' && (
            <>
              <DetailSection title="Stock">
                {stock.known && available < 0 && (
                  <Notice tone="warning" title="Below zero in the yard">
                    {NEGATIVE_YARD_NOTE}
                  </Notice>
                )}
                <div className={styles.meter}>
                  {ifKnown(
                    <>
                      <div className={styles.meterBar}>
                        <Meter
                          segments={[
                            { value: available, tone: 'accent', label: 'Available' },
                            { value: rented, tone: 'info', label: 'Rented out' },
                          ]}
                        />
                      </div>
                      <span className={styles.meterPct}>
                        <span className="mono">{stock.rentedPctOf(item)}%</span> rented
                      </span>
                    </>
                  )}
                </div>
              </DetailSection>

              <DetailSection title="Details">
                <DetailField label="Code" value={item.code} mono />
                <DetailField label="Category" value={item.category} />
                <DetailField
                  label="Unit"
                  value={UNIT_OPTIONS.find(o => o.value === item.unit)?.label ?? item.unit}
                />
                {seesMoney && (
                  <>
                    <DetailField label="Daily rate" value={money(item.defaultRatePerDay)} mono />
                    <DetailField label="Damage charge" value={money(item.damageRate)} mono />
                    <DetailField label="Cost price" value={money(item.costPrice)} mono />
                    <DetailField
                      label="HSN code"
                      value={
                        item.hsnCode ||
                        `${currentBusiness?.settings?.defaultHsnCode ?? DEFAULT_HSN} (default)`
                      }
                      mono
                    />
                  </>
                )}
              </DetailSection>

              {seesMoney && item.purchaseInfo && (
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

          {activeTab === 'quantity-timeline' && currentBusinessId && (
            <StockTimeline businessId={currentBusinessId} itemId={item._id} unit={item.unit} />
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
                <Field label="Quantity" required>
                  <Input
                    type="number"
                    grouped
                    suffix={item.unit}
                    inputMode="numeric"
                    mono
                    min={1}
                    value={adjQuantity}
                    onChange={e => setAdjQuantity(e.target.value)}
                    placeholder="0"
                  />
                </Field>
                <Field label="Date" required>
                  <DateInput value={adjDate} onChange={setAdjDate} max={todayKey()} clearable />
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
