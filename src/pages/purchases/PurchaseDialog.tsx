/**
 * The add / edit purchase dialog, shared by the Purchases list, a purchase's page and a
 * supplier's page. Loads what the form needs and saves.
 */
import { useState } from 'react';
import { useCreatePurchaseMutation, useUpdatePurchaseMutation } from '../../api/purchaseApi';
import { useGetInventoryQuery } from '../../api/inventoryApi';
import { useGetPartiesQuery } from '../../api/partyApi';
import { getErrorMessage } from '../../api/baseApi';
import { PurchaseForm } from '../../components/forms/PurchaseForm';
import { FormDialog, Spinner, useToast } from '../../components/ui';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import type { CreatePurchaseInput, Purchase } from '../../types';

const FORM_ID = 'purchase-form';

export function PurchaseDialog({
  isOpen,
  onClose,
  purchase,
  defaultSupplierId,
}: {
  isOpen: boolean;
  onClose: () => void;
  /** The purchase to edit; leave out to add one */
  purchase?: Purchase;
  defaultSupplierId?: string;
}) {
  const { currentBusiness, currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const skip = { skip: !businessId || !isOpen };
  const { data: parties } = useGetPartiesQuery(businessId, skip);
  const { data: items } = useGetInventoryQuery(businessId, skip);
  const [create, { isLoading: isCreating }] = useCreatePurchaseMutation();
  const [update, { isLoading: isUpdating }] = useUpdatePurchaseMutation();
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string>();
  const toast = useToast();
  const isSaving = isCreating || isUpdating;

  const close = () => {
    setError(undefined);
    setIsDirty(false);
    onClose();
  };

  const save = async (data: CreatePurchaseInput) => {
    setError(undefined);
    try {
      if (purchase) {
        await update({ businessId, purchaseId: purchase._id, data }).unwrap();
      } else {
        await create({ businessId, data }).unwrap();
      }
      toast.show('Purchase saved');
      close();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      isOpen={isOpen}
      onClose={close}
      title={purchase ? 'Edit purchase' : 'Add purchase'}
      formId={FORM_ID}
      submitLabel="Save purchase"
      isSaving={isSaving}
      isDirty={isDirty}
      error={error}
    >
      {parties && items && currentBusiness ? (
        <PurchaseForm
          formId={FORM_ID}
          parties={parties}
          items={items}
          business={currentBusiness}
          initial={purchase}
          defaultSupplierId={defaultSupplierId}
          onSubmit={save}
          onDirtyChange={setIsDirty}
          isLoading={isSaving}
        />
      ) : (
        <Spinner message="Loading items…" />
      )}
    </FormDialog>
  );
}
