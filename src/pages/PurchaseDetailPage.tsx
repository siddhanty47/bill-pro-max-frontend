/**
 * @fileoverview One purchase: summary (total, supplier, bill date), its items with the GST split,
 * notes and history. Edit opens the purchase dialog; Delete sits under More and takes the pieces
 * out of stock. Payments to the supplier are separate and never touched here.
 */
import { useAccess } from '../access/AccessContext';
import { useState } from 'react';
import { useRecordParam } from '../components/recordCard';
import { useBack } from '../navigation/navHistory';
import { useDeletePurchaseMutation, useGetPurchaseQuery } from '../api/purchaseApi';
import { getErrorMessage } from '../api/baseApi';
import ChangeHistoryTable from '../components/ChangeHistoryTable';
import { DetailField, DetailPageShell, DetailSection } from '../components/DetailPageShell';
import { useConfirm } from '../components/bulk';
import {
  Card,
  Table,
  TBody,
  Td,
  TextLink,
  Th,
  THead,
  Tr,
  useToast,
  type SummaryItem,
} from '../components/ui';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useListedRecord } from '../hooks/useListedRecord';
import { formatDate, formatMoney } from '../utils/format';
import { PurchaseDialog } from './purchases/PurchaseDialog';
import type { Purchase } from '../types';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'history', label: 'History' },
];

/** The lines between the items and the total; zero lines are left out */
const extraLines = (p: Purchase): Array<[string, number]> =>
  (
    [
      ['Other charges', p.otherCharges],
      [`CGST ${p.gstRate / 2}%`, p.cgst],
      [`SGST ${p.gstRate / 2}%`, p.sgst],
      [`IGST ${p.gstRate}%`, p.igst],
      ['Round off', p.roundOff],
    ] as Array<[string, number]>
  ).filter(([, amount]) => amount);

export function PurchaseDetailPage() {
  const purchaseId = useRecordParam('purchaseId') ?? '';
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  // After a delete: back to where the user came from (the list, a party…), else the list
  const { back: leaveDeleted } = useBack('/purchases');
  const toast = useToast();
  const canEdit = useAccess().can('update', 'payment');
  const {
    data: loaded,
    isLoading,
    error,
    refetch,
  } = useGetPurchaseQuery({ businessId, purchaseId }, { skip: !businessId || !purchaseId });
  const purchase = useListedRecord(loaded, purchaseId, ['getPurchasesPage']);
  const [deletePurchase] = useDeletePurchaseMutation();
  const { ask, dialog: confirmDialog } = useConfirm();
  const [activeTab, setActiveTab] = useState('overview');
  const [editing, setEditing] = useState(false);

  const handleDelete = () =>
    ask({
      title: 'Delete this purchase?',
      body: purchase?.addToStock
        ? 'The pieces are taken out of stock. Payments to this supplier stay.'
        : 'Stock does not change. Payments to this supplier stay.',
      confirmLabel: 'Delete purchase',
      danger: true,
      onConfirm: async () => {
        try {
          await deletePurchase({ businessId, purchaseId }).unwrap();
          toast.show('Purchase deleted');
          leaveDeleted();
        } catch (err) {
          toast.show(getErrorMessage(err), 'danger');
        }
      },
    });

  const summary: SummaryItem[] | undefined = purchase && [
    { label: 'Total', value: formatMoney(purchase.totalCost), mono: true },
    {
      label: 'Supplier',
      value: (
        <TextLink to={`/parties/${purchase.supplierPartyId}`}>{purchase.supplierName}</TextLink>
      ),
    },
    { label: 'Bill date', value: formatDate(purchase.date) },
    { label: 'Stock', value: purchase.addToStock ? 'Added to stock' : 'Not added to stock' },
  ];

  return (
    <DetailPageShell
      recordNoun="purchase"
      title={purchase?.invoiceNumber ? `Purchase ${purchase.invoiceNumber}` : 'Purchase'}
      backTo="/purchases"
      backLabel="Purchases"
      isLoading={isLoading && !purchase}
      loadingLabel="Loading purchase…"
      error={error}
      onRetry={refetch}
      tabs={purchase ? TABS : undefined}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      idPrefix="purchase"
      summary={summary}
      actions={
        purchase && canEdit
          ? {
              edit: { onClick: () => setEditing(true) },
              more: [
                {
                  id: 'delete',
                  label: 'Delete purchase',
                  icon: 'trash' as const,
                  short: 'Delete',
                  tone: 'danger',
                  onSelect: handleDelete,
                },
              ],
            }
          : undefined
      }
    >
      {purchase && activeTab === 'overview' && (
        <>
          <Card title="Items" count={purchase.items.length} padded={false}>
            <Table aria-label="Items">
              <THead>
                <Tr>
                  <Th>Item</Th>
                  <Th align="right">Quantity</Th>
                  <Th align="right">Rate</Th>
                  <Th align="right">Amount</Th>
                </Tr>
              </THead>
              <TBody>
                {purchase.items.map((item, i) => (
                  <Tr key={i}>
                    <Td>
                      <TextLink to={`/inventory/${item.itemId}`}>{item.itemName}</TextLink>
                    </Td>
                    <Td align="right" mono nowrap>
                      {item.quantity.toLocaleString('en-IN')}
                    </Td>
                    <Td align="right" mono nowrap>
                      {formatMoney(item.costPerUnit)}
                    </Td>
                    <Td align="right" mono nowrap>
                      {formatMoney(item.totalCost)}
                    </Td>
                  </Tr>
                ))}
                {extraLines(purchase).map(([label, amount]) => (
                  <Tr key={label}>
                    <Td colSpan={3}>{label}</Td>
                    <Td align="right" mono nowrap>
                      {formatMoney(amount)}
                    </Td>
                  </Tr>
                ))}
                <Tr variant="total">
                  <Td colSpan={3}>Total</Td>
                  <Td align="right" mono nowrap>
                    {formatMoney(purchase.totalCost)}
                  </Td>
                </Tr>
              </TBody>
            </Table>
          </Card>
          <DetailSection title="Notes">
            <DetailField label="" value={purchase.notes} />
          </DetailSection>
          <DetailSection title="Record info">
            <DetailField label="Created" value={formatDate(purchase.createdAt)} />
            <DetailField label="Updated" value={formatDate(purchase.updatedAt)} />
          </DetailSection>
        </>
      )}
      {purchase && activeTab === 'history' && (
        <ChangeHistoryTable documentType="purchase" documentId={purchaseId} />
      )}
      {purchase && (
        <PurchaseDialog isOpen={editing} onClose={() => setEditing(false)} purchase={purchase} />
      )}
      {confirmDialog}
    </DetailPageShell>
  );
}
