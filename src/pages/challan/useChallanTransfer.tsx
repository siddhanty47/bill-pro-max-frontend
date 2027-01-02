/**
 * @fileoverview The challan page's actions when the challan is half of a site-to-site transfer
 * (docs/features/site-transfer-ui.md)
 * @description Confirm, Edit, Cancel and Delete run on the transfer, so on both halves, and their
 * dialogs name both. Until the other half has loaded no change is offered. A transfer that stopped
 * midway offers only what finishes it.
 */
import { useAccess } from '../../access/AccessContext';
import { useState, type ReactNode } from 'react';
import { useBack } from '../../navigation/navHistory';
import {
  useCancelTransferMutation,
  useConfirmTransferMutation,
  useDeleteTransferMutation,
  useGetTransferQuery,
  useUpdateTransferMutation,
} from '../../api/transferApi';
import { getErrorMessage } from '../../api/baseApi';
import { hasApiErrorCode } from '../../utils/apiError';
import type { ConfirmRequest } from '../../components/bulk';
import type { GatedCall } from '../../hooks/useChangeGate';
import type { DetailActions } from '../../components/DetailPageShell';
import { TransferForm } from '../../components/forms/TransferForm';
import { FormDialog, Notice, TextLink, useToast, type ActionItem } from '../../components/ui';
import { agreementSite } from '../../utils/sites';
import type { Challan, Inventory, Party, UpdateTransferInput } from '../../types';

interface Options {
  businessId: string;
  challan: Challan | undefined;
  parties: Party[];
  inventory: Inventory[];
  confirmedBy: string;
  /** Why this site's year blocks changes, if it does */
  yearLocked?: string;
  downloadItem: ActionItem;
  ask: (request: ConfirmRequest) => void;
  runGated: (call: GatedCall, opts?: { subject?: ReactNode }) => Promise<boolean>;
}

export interface TransferView {
  actions: DetailActions;
  locked?: string;
  /** The other half: "Transfer to" / "Transfer from" and a link */
  other?: { label: string; link: ReactNode };
  notice: ReactNode;
  dialog: ReactNode;
}

/** What the page shows instead of its own actions; null for a challan that is not linked. */
export function useChallanTransfer({
  businessId,
  challan,
  parties,
  inventory,
  confirmedBy,
  yearLocked,
  downloadItem,
  ask,
  runGated,
}: Options): TransferView | null {
  const link = challan?.transfer;
  // After a delete: back to where the user came from (the list, a party…), else the list
  const { back: leaveDeleted } = useBack('/challans');
  const toast = useToast();
  const { data: transfer, error } = useGetTransferQuery(
    { businessId, transferId: link?.id ?? '' },
    { skip: !businessId || !link }
  );
  const [confirmTransfer, { isLoading: confirming }] = useConfirmTransferMutation();
  const [updateTransfer, { isLoading: saving }] = useUpdateTransferMutation();
  const [cancelTransfer] = useCancelTransferMutation();
  const [deleteTransfer] = useDeleteTransferMutation();
  const access = useAccess();
  const [editing, setEditing] = useState(false);
  const [editDirty, setEditDirty] = useState(false);
  const [editError, setEditError] = useState<string>();

  if (!challan || !link) return null;

  const one = { businessId, transferId: link.id };
  const placeOf = (c: Challan) => {
    const party = parties.find(p => p._id === c.partyId);
    return `${party?.name ?? 'Unknown'} · ${agreementSite(party, c.agreementId)?.code ?? '—'}`;
  };
  const both = transfer
    ? `${transfer.from.challanNumber} (${placeOf(transfer.from)}) and ${transfer.to.challanNumber} (${placeOf(transfer.to)})`
    : challan.challanNumber;

  /** Not awaited by the confirm dialog: it closes first, then the change dialog may open. */
  const gatedRun = (call: GatedCall, done: string, subject?: string) => {
    runGated(call, { subject })
      .then(saved => saved && toast.show(done))
      .catch(err => toast.show(getErrorMessage(err), 'danger'));
  };

  const confirm = () =>
    ask({
      title: 'Confirm transfer?',
      body: `${both} are confirmed together. Stock moves between the sites and counts towards both sites' bills.`,
      confirmLabel: 'Confirm transfer',
      onConfirm: () =>
        gatedRun(
          gate => confirmTransfer({ ...one, confirmedBy, ...gate }).unwrap(),
          'Transfer confirmed'
        ),
    });

  const cancel = () =>
    ask({
      title: 'Cancel transfer?',
      body: `${both} are cancelled together. Their stock moves are undone, they keep their numbers, and both sites' bills are re-checked.`,
      confirmLabel: 'Cancel transfer',
      cancelLabel: 'Keep transfer',
      danger: true,
      onConfirm: () =>
        gatedRun(
          gate => cancelTransfer({ ...one, ...gate }).unwrap(),
          'Transfer cancelled',
          'Cancelling the transfer'
        ),
    });

  const remove = () =>
    ask({
      title: 'Delete draft transfer?',
      body: `${both} ${transfer ? 'are' : 'is'} removed for good. No stock moved, so nothing else changes.`,
      confirmLabel: 'Delete draft',
      danger: true,
      onConfirm: async () => {
        try {
          await deleteTransfer(one).unwrap();
          leaveDeleted();
        } catch (err) {
          toast.show(getErrorMessage(err), 'danger');
        }
      },
    });

  const save = async (data: UpdateTransferInput) => {
    setEditError(undefined);
    try {
      const saved = await runGated(gate => updateTransfer({ ...one, data, ...gate }).unwrap());
      if (!saved) return;
      setEditing(false);
      toast.show('Transfer saved');
    } catch (err) {
      setEditError(getErrorMessage(err));
    }
  };

  const download = { label: downloadItem.label, onClick: () => downloadItem.onSelect?.() };
  const blocked = { disabled: !!yearLocked, disabledReason: yearLocked };
  const deleteItem: ActionItem = {
    id: 'delete',
    label: 'Delete draft',
    icon: 'trash' as const,
    short: 'Delete',
    tone: 'danger',
    onSelect: remove,
  };
  const cancelItem: ActionItem = {
    id: 'cancel',
    label: 'Cancel transfer',
    icon: 'ban' as const,
    short: 'Cancel',
    tone: 'danger',
    onSelect: cancel,
    ...blocked,
  };

  if (!transfer) {
    const lone = hasApiErrorCode(error, 'TRANSFER_INCOMPLETE');
    return {
      actions: {
        primary: download,
        more:
          lone && access.can('delete', 'challan') && challan.status === 'draft' ? [deleteItem] : [],
      },
      notice: lone ? (
        <Notice tone="warning">
          Only one half of this transfer was saved. Delete it and enter the transfer again.
        </Notice>
      ) : error ? (
        <Notice tone="danger">{getErrorMessage(error)}</Notice>
      ) : null,
      dialog: null,
    };
  }

  const { status } = transfer;
  const halfCancelled = status === 'incomplete' && [transfer.from, transfer.to].some(isCancelled);
  const edit = {
    onClick: () => {
      setEditError(undefined);
      setEditDirty(false);
      setEditing(true);
    },
  };
  // Confirming is for everyone who makes challans; undoing one is for owner and manager
  const undo = (item: ActionItem) => (access.can('delete', 'challan') ? [item] : []);
  const actions: DetailActions = !access.can('update', 'challan')
    ? { primary: download }
    : status === 'draft'
      ? {
          primary: { label: 'Confirm', onClick: confirm, loading: confirming, ...blocked },
          edit,
          more: [downloadItem, ...undo(deleteItem)],
        }
      : status === 'confirmed'
        ? { primary: download, edit, more: undo(cancelItem) }
        : status === 'cancelled'
          ? { primary: download }
          : halfCancelled
            ? {
                ...(access.can('delete', 'challan')
                  ? {
                      primary: { label: 'Finish cancelling', onClick: cancel, ...blocked },
                      more: [downloadItem],
                    }
                  : { primary: download }),
              }
            : {
                primary: {
                  label: 'Finish transfer',
                  onClick: confirm,
                  loading: confirming,
                  ...blocked,
                },
                more: [downloadItem, ...undo(cancelItem)],
              };

  const isFrom = challan._id === transfer.from._id;
  const other = isFrom ? transfer.to : transfer.from;

  return {
    actions,
    locked: status === 'cancelled' ? "Cancelled challans can't change" : yearLocked,
    other: {
      label: isFrom ? 'Transfer to' : 'Transfer from',
      link: <TextLink to={`/challans/${other._id}`}>{placeOf(other)}</TextLink>,
    },
    notice:
      status === 'incomplete' ? (
        <Notice tone="warning">
          {halfCancelled
            ? 'Only one half is cancelled. Finish cancelling so the two sites agree.'
            : 'Only one half is confirmed. Finish the transfer so the two sites agree.'}
        </Notice>
      ) : null,
    dialog: (
      <FormDialog
        isOpen={editing}
        onClose={() => setEditing(false)}
        title={`Edit transfer ${transfer.from.challanNumber} and ${transfer.to.challanNumber}`}
        formId="transfer-edit-form"
        submitLabel="Save transfer"
        isSaving={saving}
        isDirty={editDirty}
        error={editError}
      >
        <TransferForm
          formId="transfer-edit-form"
          businessId={businessId}
          parties={parties}
          inventoryItems={inventory}
          initial={transfer}
          onSubmit={save}
          onDirtyChange={setEditDirty}
          isLoading={saving}
        />
      </FormDialog>
    ),
  };
}

const isCancelled = (c: Challan) => c.status === 'cancelled';
